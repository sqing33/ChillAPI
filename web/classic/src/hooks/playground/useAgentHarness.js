/*
Copyright (C) 2025 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SSE } from 'sse.js';
import {
  API_ENDPOINTS,
  MESSAGE_STATUS,
  MESSAGE_ROLES,
} from '../../constants/playground.constants';
import {
  AGENT_SYSTEM_PROMPT,
  AGENT_TOOLS,
  AGENT_TOOL_LIMITS,
  describeAgentError,
  executeEditImage,
  executeGenerateImage,
  normalizeToolCall,
} from '../../helpers/agentTools';
import { getFreshAccessToken } from '../../helpers';
import { getAgentImage, putAgentImage } from '../../helpers/agentImageStore';
import { parseSizeDimensions } from '../../helpers/imageSizes';

const createId = () => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
};

const recentImageIds = (messages, limit = 2) => {
  const ids = [];
  for (let i = messages.length - 1; i >= 0 && ids.length < limit; i -= 1) {
    const calls = messages[i]?.toolCalls || [];
    for (let j = calls.length - 1; j >= 0 && ids.length < limit; j -= 1) {
      for (const image of calls[j].images || []) {
        if (ids.length >= limit) break;
        if (image?.id) ids.push(image.id);
      }
    }
  }
  return ids;
};

/**
 * Every image id the transcript still points at. The local store protects these
 * from eviction so scrolling back never turns a picture into a broken tile.
 */
const referencedImageIds = (messages) => {
  const ids = new Set();
  for (const message of messages) {
    for (const call of message?.toolCalls || []) {
      for (const image of call.images || []) {
        if (image?.id) ids.add(image.id);
      }
    }
  }
  return ids;
};

/**
 * Converts the local transcript into an OpenAI-shaped message list. Tool
 * results are rebuilt from the stored tool calls so the transcript stays
 * compact in localStorage while the upstream still sees a valid loop.
 */
const serializeHistory = (messages, lastUserImageUrls = []) => {
  const out = [{ role: MESSAGE_ROLES.SYSTEM, content: AGENT_SYSTEM_PROMPT }];
  for (const message of messages) {
    if (message.role === MESSAGE_ROLES.USER) {
      if (!message.content) continue;
      // Only the message being sent now may carry pixels: older turns keep their
      // text so the request stays small.
      if (
        lastUserImageUrls.length > 0 &&
        message === messages[messages.length - 1]
      ) {
        out.push({
          role: 'user',
          content: [
            { type: 'text', text: message.content },
            ...lastUserImageUrls.map((url) => ({
              type: 'image_url',
              image_url: { url },
            })),
          ],
        });
        continue;
      }
      out.push({ role: 'user', content: message.content });
      continue;
    }
    if (message.role !== MESSAGE_ROLES.ASSISTANT) continue;

    const calls = message.toolCalls || [];
    if (calls.length === 0) {
      if (message.content) {
        out.push({ role: 'assistant', content: message.content });
      }
      continue;
    }

    out.push({
      role: 'assistant',
      content: message.content || '',
      tool_calls: calls.map((call) => ({
        id: call.id,
        type: 'function',
        function: {
          name: call.name,
          arguments: call.rawArguments || JSON.stringify(call.args || {}),
        },
      })),
    });
    for (const call of calls) {
      out.push({
        role: 'tool',
        tool_call_id: call.id,
        content:
          call.resultJson ||
          JSON.stringify({ ok: false, error: 'not_executed' }),
      });
    }
  }
  return out;
};

/**
 * Browser-side agent harness: one user turn may run several model calls, each
 * of which may request an image tool. Every request is sent with the caller's
 * own dashboard session, so identity and billing stay with the real user.
 */
export const useAgentHarness = ({
  userId,
  config,
  messages,
  setMessages,
  saveMessages,
}) => {
  const { t } = useTranslation();
  const [running, setRunning] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState(null);
  const [notice, setNotice] = useState('');
  const [focusedReference, setFocusedReference] = useState('');
  const [contextImageUrls, setContextImageUrls] = useState([]);

  const runningRef = useRef(false);
  const stopRef = useRef(false);
  const sseRef = useRef(null);
  const streamSettleRef = useRef(null);
  const historyRef = useRef(messages);
  const configRef = useRef(config);
  const confirmRef = useRef(null);
  const focusedRef = useRef('');

  useEffect(() => {
    historyRef.current = messages;
  }, [messages]);

  useEffect(() => {
    configRef.current = config;
  }, [config]);

  useEffect(() => {
    focusedRef.current = focusedReference;
  }, [focusedReference]);

  // Vision context is opt-in: only load the selected image's pixels when the
  // user turned the switch on, because most text models reject image parts.
  useEffect(() => {
    let cancelled = false;
    if (!focusedReference || !config?.sendImagesToText) {
      setContextImageUrls([]);
      return undefined;
    }
    getAgentImage(focusedReference)
      .then((record) => {
        if (cancelled) return;
        setContextImageUrls(record?.dataUrl ? [record.dataUrl] : []);
      })
      .catch(() => {
        if (!cancelled) setContextImageUrls([]);
      });
    return () => {
      cancelled = true;
    };
  }, [focusedReference, config?.sendImagesToText]);

  useEffect(
    () => () => {
      try {
        sseRef.current?.close();
      } catch {
        // The stream is already gone; nothing to release.
      }
      const pending = confirmRef.current;
      if (pending) {
        confirmRef.current = null;
        pending.resolve(false);
      }
      streamSettleRef.current?.();
    },
    [],
  );

  const resolveConfirm = useCallback((approved) => {
    const pending = confirmRef.current;
    if (!pending) return;
    confirmRef.current = null;
    setPendingConfirm(null);
    pending.resolve(approved);
  }, []);

  const stop = useCallback(() => {
    stopRef.current = true;
    resolveConfirm(false);
    try {
      sseRef.current?.close();
    } catch {
      // Closing an already-closed stream is harmless.
    }
    // Closing the connection alone can leave the awaiting turn unresolved.
    streamSettleRef.current?.();
  }, [resolveConfirm]);

  const confirmTool = useCallback(() => resolveConfirm(true), [resolveConfirm]);
  const cancelTool = useCallback(() => resolveConfirm(false), [resolveConfirm]);

  const runTurn = useCallback(
    async (rawText) => {
      const text = String(rawText || '').trim();
      if (!text || runningRef.current) return;

      const cfg = configRef.current || {};
      if (!cfg.model) {
        setNotice(t('请先在左侧选择文本模型'));
        return;
      }
      if (!cfg.imageModel) {
        setNotice(t('请先在左侧选择图片模型'));
        return;
      }

      runningRef.current = true;
      stopRef.current = false;
      setRunning(true);
      setNotice('');
      setPendingConfirm(null);

      let history = [
        ...historyRef.current,
        {
          id: createId(),
          role: MESSAGE_ROLES.USER,
          content: text,
          status: MESSAGE_STATUS.COMPLETE,
          createdAt: Date.now(),
        },
      ];
      setMessages(history);
      saveMessages(history);

      // `||` would silently replace an explicit 0 with the default, so only fall
      // back when the value is not a usable number.
      const requestedSteps = Number(cfg.maxSteps);
      const maxSteps = Math.min(
        Math.max(
          Number.isFinite(requestedSteps)
            ? requestedSteps
            : AGENT_TOOL_LIMITS.maxStepsPerTurn,
          1,
        ),
        12,
      );
      let steps = 0;
      let turnImages = 0;
      let finished = false;

      try {
        while (steps < maxSteps) {
          if (stopRef.current) break;
          steps += 1;

          const assistant = {
            id: createId(),
            role: MESSAGE_ROLES.ASSISTANT,
            content: '',
            status: MESSAGE_STATUS.LOADING,
            createdAt: Date.now(),
            toolCalls: [],
          };
          history = [...history, assistant];
          const assistantIndex = history.length - 1;
          setMessages(history);

          let contentBuffer = '';
          const toolAcc = [];

          const patchAssistant = (patch) => {
            history = history.map((message, index) =>
              index === assistantIndex ? { ...message, ...patch } : message,
            );
            setMessages(history);
          };

          const requestMessages = serializeHistory(
            history.slice(0, assistantIndex),
            cfg.sendImagesToText ? contextImageUrls : [],
          );

          const accessToken = await getFreshAccessToken();
          await new Promise((resolve, reject) => {
            const source = new SSE(API_ENDPOINTS.CHAT_COMPLETIONS, {
              headers: {
                'Content-Type': 'application/json',
                'New-Api-User': String(userId || 0),
                ...(accessToken
                  ? { Authorization: `Bearer ${accessToken}` }
                  : {}),
              },
              method: 'POST',
              payload: JSON.stringify({
                model: cfg.model,
                group: cfg.group || undefined,
                messages: requestMessages,
                stream: true,
                tools: AGENT_TOOLS,
                tool_choice: 'auto',
              }),
            });
            sseRef.current = source;

            let settled = false;
            const settle = (error) => {
              if (settled) return;
              settled = true;
              streamSettleRef.current = null;
              try {
                source.close();
              } catch {
                // Already closed.
              }
              sseRef.current = null;
              if (error) reject(error);
              else resolve();
            };
            // sse.js does not always emit an event on close(), so stop() needs
            // this handle to release the await instead of hanging the turn.
            streamSettleRef.current = () => settle();

            source.addEventListener('message', (event) => {
              if (event.data === '[DONE]') {
                settle();
                return;
              }
              let chunk;
              try {
                chunk = JSON.parse(event.data);
              } catch {
                return;
              }
              const delta = chunk.choices?.[0]?.delta || {};
              if (typeof delta.content === 'string' && delta.content) {
                contentBuffer += delta.content;
                patchAssistant({
                  content: contentBuffer,
                  status: MESSAGE_STATUS.INCOMPLETE,
                });
              }
              if (Array.isArray(delta.tool_calls)) {
                for (const item of delta.tool_calls) {
                  const index = Number.isInteger(item.index)
                    ? item.index
                    : toolAcc.length;
                  const acc = toolAcc[index] || {
                    id: '',
                    name: '',
                    arguments: '',
                  };
                  if (item.id) acc.id = item.id;
                  if (item.function?.name) acc.name += item.function.name;
                  if (item.function?.arguments) {
                    acc.arguments += item.function.arguments;
                  }
                  toolAcc[index] = acc;
                }
              }
            });

            source.addEventListener('error', (event) => {
              if (stopRef.current) {
                settle();
                return;
              }
              settle(
                new Error(
                  typeof event?.data === 'string' && event.data
                    ? event.data
                    : t('请求失败，请检查模型是否支持工具调用'),
                ),
              );
            });
          });

          const calls = toolAcc.filter(Boolean).map((acc) => {
            let args = null;
            try {
              args = acc.arguments ? JSON.parse(acc.arguments) : {};
            } catch {
              args = null;
            }
            return {
              id: acc.id || createId(),
              name: acc.name,
              rawArguments: acc.arguments || '{}',
              args,
              status: 'pending',
              images: [],
            };
          });

          if (stopRef.current) {
            patchAssistant({
              content: contentBuffer,
              status: MESSAGE_STATUS.INCOMPLETE,
              stopped: true,
            });
            break;
          }

          if (calls.length === 0) {
            patchAssistant({
              content: contentBuffer,
              status: MESSAGE_STATUS.COMPLETE,
            });
            saveMessages(history);
            finished = true;
            break;
          }

          history = history.map((message, index) =>
            index === assistantIndex
              ? {
                  ...message,
                  content: contentBuffer,
                  status: MESSAGE_STATUS.COMPLETE,
                  toolCalls: calls,
                }
              : message,
          );
          setMessages(history);

          const patchCall = (callIndex, patch) => {
            history = history.map((message, index) => {
              if (index !== assistantIndex) return message;
              const nextCalls = message.toolCalls.map((call, i) =>
                i === callIndex ? { ...call, ...patch } : call,
              );
              return { ...message, toolCalls: nextCalls };
            });
            setMessages(history);
          };

          let stopAll = false;
          for (let i = 0; i < calls.length; i += 1) {
            if (stopRef.current) {
              stopAll = true;
              break;
            }
            if (turnImages >= AGENT_TOOL_LIMITS.maxImagesPerTurn) {
              setNotice(t('本轮生成图片已达上限'));
              finished = true;
              stopAll = true;
              break;
            }

            const call = calls[i];
            let normalized;
            try {
              const fallbackRefs = focusedRef.current
                ? [focusedRef.current]
                : recentImageIds(history);
              normalized = normalizeToolCall(call.name, call.args, {
                defaultRatio: cfg.ratio,
                maxCount: cfg.count,
                fallbackReferenceIds: fallbackRefs,
              });
            } catch (error) {
              const reason = t(describeAgentError(error, '生图参数不合法'));
              patchCall(i, {
                status: 'error',
                error: reason,
                resultJson: JSON.stringify({ ok: false, error: reason }),
              });
              continue;
            }

            if (cfg.requireConfirm) {
              const approved = await new Promise((resolve) => {
                confirmRef.current = { id: call.id, resolve };
                setPendingConfirm({ ...call, args: normalized.args });
              });
              if (!approved) {
                patchCall(i, {
                  status: 'canceled',
                  args: normalized.args,
                  resultJson: JSON.stringify({
                    ok: false,
                    error: 'user_canceled',
                  }),
                });
                continue;
              }
            }

            patchCall(i, { status: 'running', args: normalized.args });

            try {
              const result =
                call.name === 'edit_image'
                  ? await executeEditImage({
                      args: normalized.args,
                      model: cfg.imageModel,
                      group: cfg.group,
                      resolution: cfg.resolution,
                    })
                  : await executeGenerateImage({
                      args: normalized.args,
                      model: cfg.imageModel,
                      group: cfg.group,
                      resolution: cfg.resolution,
                    });

              const dimensions = parseSizeDimensions(result.size) || {
                width: 0,
                height: 0,
              };
              const stored = [];
              for (const image of result.images) {
                const record = await putAgentImage({
                  userId,
                  dataUrl: image.dataUrl,
                  mime: image.mime,
                  width: dimensions.width,
                  height: dimensions.height,
                  prompt: normalized.args.prompt,
                  parentIds: normalized.args.reference_ids || [],
                  pinnedIds: referencedImageIds(history),
                });
                stored.push({
                  id: record.id,
                  aspect: normalized.args.aspect_ratio,
                });
                turnImages += 1;
              }

              patchCall(i, {
                status: 'done',
                images: stored,
                resultJson: JSON.stringify({
                  ok: true,
                  images: stored.map((image) => ({
                    id: image.id,
                    aspect: image.aspect,
                  })),
                }),
              });
            } catch (error) {
              // A full local store means the picture was generated and billed but
              // could not be kept: say so instead of blaming the generation.
              if (error?.name === 'AgentImageQuotaError') {
                const reason = t('本地图片库已满，请先下载并清空后再生成');
                setNotice(reason);
                patchCall(i, {
                  status: 'error',
                  error: reason,
                  resultJson: JSON.stringify({
                    ok: false,
                    error: 'storage_full',
                  }),
                });
                finished = true;
                stopAll = true;
                break;
              }
              const messageText = t(describeAgentError(error, '图片生成失败'));
              patchCall(i, {
                status: 'error',
                error: messageText,
                resultJson: JSON.stringify({ ok: false, error: messageText }),
              });
            }
          }

          saveMessages(history);
          if (stopAll) break;
        }

        if (!finished && !stopRef.current && steps >= maxSteps) {
          setNotice(t('已达到单轮最大步数'));
        }
      } catch (error) {
        const messageText = t(
          describeAgentError(error, '请求失败，请检查模型是否支持工具调用'),
        );
        setNotice(messageText);
        history = history.map((message) =>
          message.status === MESSAGE_STATUS.LOADING ||
          message.status === MESSAGE_STATUS.INCOMPLETE
            ? { ...message, status: MESSAGE_STATUS.ERROR, error: messageText }
            : message,
        );
        setMessages(history);
      } finally {
        runningRef.current = false;
        setRunning(false);
        setPendingConfirm(null);
        confirmRef.current = null;
        saveMessages(history);
      }
    },
    [contextImageUrls, saveMessages, setMessages, t, userId],
  );

  const focusReference = useCallback((imageId) => {
    setFocusedReference(String(imageId || ''));
  }, []);

  const reset = useCallback(() => {
    if (runningRef.current) return;
    setNotice('');
    setMessages([]);
    saveMessages([]);
  }, [saveMessages, setMessages]);

  return {
    running,
    pendingConfirm,
    notice,
    setNotice,
    runTurn,
    stop,
    confirmTool,
    cancelTool,
    focusReference,
    focusedReference,
    reset,
  };
};
