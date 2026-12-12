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

/**
 * 把载荷正文整理成「对话视图」所需的结构：消息列表，每条消息由若干片段组成。
 *
 * 支持的形态（按 JSON 形状识别，不依赖 relay_format，因为转换后的上游请求、
 * 上游响应的格式可能与客户端协议不同）：
 *   请求：OpenAI messages、Claude system + messages、Responses instructions + input
 *   响应：OpenAI / Claude / Responses 的完整 JSON，以及三者的 SSE 流（拼成最终文本）
 *
 * 被截断的正文（开头 + 标记 + 结尾）：请求只能从开头部分抢救出前几条消息；
 * 流式响应则逐帧解析，开头与结尾的完整帧都会被拼进去，中间插入 gap 片段。
 * 无法识别时返回 null，调用方回退到格式化视图。永不抛错。
 *
 * 后端对大请求体有两种截断形态，这里都要识别：
 *   - 旧版：开头 + `...[truncated N bytes]...` + 结尾，不是合法 JSON；
 *   - 精简版：仍是合法 JSON，被省略的一段消息变成单个
 *     `{"_capture_omitted":{"count":N,"bytes":B}}` 元素，tools 只剩 name，
 *     长字符串以 `…[truncated N bytes]` 结尾。
 *
 * 片段 kind：text | reasoning | tool_call | tool_result | image | other | gap | omitted
 */

import { splitTruncationMarker } from './prettifyBody';

const MAX_OTHER_PART_CHARS = 2000;

// 精简版请求体里，被省略的一段消息/条目由该键标记。
export const OMITTED_KEY = '_capture_omitted';

const omittedInfo = (entry) => ({
  count: Number(entry[OMITTED_KEY]?.count) || 0,
  bytes: Number(entry[OMITTED_KEY]?.bytes) || 0,
});

const omittedItem = (entry) => ({
  role: 'gap',
  parts: [{ kind: 'omitted', ...omittedInfo(entry) }],
});

const tryParse = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

const prettyJSON = (value) => {
  if (typeof value === 'string') {
    const parsed = tryParse(value);
    return parsed !== undefined && typeof parsed === 'object'
      ? JSON.stringify(parsed, null, 2)
      : value;
  }
  return value === undefined ? '' : JSON.stringify(value, null, 2);
};

const closersFor = (text) => {
  const stack = [];
  let inString = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (ch === '\\') {
        i += 1;
      } else if (ch === '"') {
        inString = false;
      }
    } else if (ch === '"') {
      inString = true;
    } else if (ch === '{' || ch === '[') {
      stack.push(ch === '{' ? '}' : ']');
    } else if (ch === '}' || ch === ']') {
      stack.pop();
    }
  }
  return { closers: stack.reverse().join(''), inString };
};

/**
 * 修复被截断的 JSON 开头：保留半截字符串（而不是整段丢弃），
 * 补齐括号；仍然失败就逐个丢掉尾部的逗号分隔成员后重试。
 */
export const salvageTruncatedHead = (head) => {
  let candidate = head;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    let body = candidate;
    if (closersFor(body).inString) {
      // 去掉被截成一半的转义（奇数个结尾反斜杠、不完整的 \uXXXX），再补引号。
      body = body
        .replace(/\\u[0-9a-fA-F]{0,3}$/, '')
        .replace(/(?<!\\)((?:\\\\)*)\\$/, '$1');
      body += '"';
    }
    const parsed = tryParse(body + closersFor(body).closers);
    if (parsed !== undefined) {
      return parsed;
    }
    const cut = candidate.lastIndexOf(',');
    if (cut < 0) {
      return undefined;
    }
    candidate = candidate.slice(0, cut);
  }
  return undefined;
};

const textOf = (value) => {
  if (typeof value === 'string') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(textOf).filter(Boolean).join('\n');
  }
  if (value && typeof value === 'object') {
    if (typeof value.text === 'string') {
      return value.text;
    }
    return prettyJSON(value);
  }
  return value === undefined || value === null ? '' : String(value);
};

const TEXT_TYPES = new Set(['text', 'input_text', 'output_text']);
const IMAGE_TYPES = new Set(['image', 'image_url', 'input_image']);

/**
 * 把一个 content（字符串、块或块数组）规整成片段数组。
 */
const toParts = (content) => {
  if (content === undefined || content === null || content === '') {
    return [];
  }
  if (typeof content === 'string') {
    return [{ kind: 'text', text: content }];
  }
  if (!Array.isArray(content)) {
    return toParts([content]);
  }

  const parts = [];
  for (const block of content) {
    if (typeof block === 'string') {
      parts.push({ kind: 'text', text: block });
    } else if (!block || typeof block !== 'object') {
      continue;
    } else if (block[OMITTED_KEY]) {
      parts.push({ kind: 'omitted', ...omittedInfo(block) });
    } else if (typeof block.thinking === 'string' || block.type === 'reasoning') {
      const text =
        typeof block.thinking === 'string'
          ? block.thinking
          : textOf(block.summary ?? block.content);
      if (text) {
        parts.push({ kind: 'reasoning', text });
      }
    } else if (
      TEXT_TYPES.has(block.type) ||
      (!block.type && typeof block.text === 'string')
    ) {
      parts.push({ kind: 'text', text: block.text ?? '' });
    } else if (IMAGE_TYPES.has(block.type)) {
      const url = block.image_url?.url ?? block.image_url ?? block.source?.url ?? '';
      parts.push({ kind: 'image', text: typeof url === 'string' ? url : '' });
    } else if (block.type === 'tool_use' || block.type === 'function_call') {
      parts.push({
        kind: 'tool_call',
        name: block.name || '',
        text: prettyJSON(block.input ?? block.arguments),
      });
    } else if (block.type === 'tool_result' || block.type === 'function_call_output') {
      parts.push({ kind: 'tool_result', text: textOf(block.content ?? block.output) });
    } else {
      parts.push({
        kind: 'other',
        text: JSON.stringify(block).slice(0, MAX_OTHER_PART_CHARS),
      });
    }
  }
  return parts;
};

const messageToItem = (message) => {
  const parts = [];
  if (message.role === 'tool') {
    parts.push({ kind: 'tool_result', text: textOf(message.content) });
  } else {
    if (message.reasoning_content) {
      parts.push({ kind: 'reasoning', text: message.reasoning_content });
    }
    parts.push(...toParts(message.content));
  }
  for (const call of message.tool_calls ?? []) {
    parts.push({
      kind: 'tool_call',
      name: call.function?.name || call.name || '',
      text: prettyJSON(call.function?.arguments ?? call.arguments),
    });
  }
  // Gemini 的助手角色叫 model。
  const role = message.role === 'model' ? 'assistant' : message.role;
  return { role: role || 'unknown', parts };
};

const OPPOSITE_ROLE = { user: 'assistant', assistant: 'user', tool: 'assistant' };

/**
 * 截断后的消息可能丢掉 role（客户端 JSON 按键排序，content 在 role 之前）。
 * 缺 role 的消息按内容线索、前一条、后一条依次推断，并标记 inferred。
 */
const inferMissingRoles = (items) => {
  items.forEach((item, index) => {
    if (item.role !== 'unknown') {
      return;
    }
    const kinds = new Set(item.parts.map((part) => part.kind));
    const prev = items[index - 1];
    const next = items[index + 1];
    let role = null;
    if (kinds.has('tool_result')) {
      role = 'user';
    } else if (kinds.has('tool_call') || kinds.has('reasoning')) {
      role = 'assistant';
    } else if (prev && OPPOSITE_ROLE[prev.role]) {
      role = OPPOSITE_ROLE[prev.role];
    } else if (next && OPPOSITE_ROLE[next.role]) {
      role = OPPOSITE_ROLE[next.role];
    } else if (index === 0) {
      role = 'user';
    }
    if (role) {
      item.role = role;
      item.inferred = true;
    }
  });
};

const toolNames = (tools) =>
  Array.isArray(tools)
    ? tools.map((tool) => tool?.function?.name || tool?.name || tool?.type || '?')
    : [];

/**
 * 请求体 -> 消息列表。无法识别返回 null。
 */
const requestFromObject = (obj) => {
  const items = [];

  const systemParts = toParts(obj.system ?? obj.instructions);
  if (systemParts.length > 0) {
    items.push({ role: 'system', parts: systemParts });
  }

  const systemInstruction = obj.systemInstruction ?? obj.system_instruction;
  const geminiSystem = toParts(systemInstruction?.parts);
  if (geminiSystem.length > 0) {
    items.push({ role: 'system', parts: geminiSystem });
  }

  if (Array.isArray(obj.messages) || Array.isArray(obj.contents)) {
    for (const message of obj.messages ?? obj.contents) {
      if (message?.[OMITTED_KEY]) {
        items.push(omittedItem(message));
      } else if (message && typeof message === 'object') {
        items.push(messageToItem(message.parts ? { ...message, content: message.parts } : message));
      }
    }
  } else if (typeof obj.input === 'string') {
    items.push({ role: 'user', parts: toParts(obj.input) });
  } else if (Array.isArray(obj.input)) {
    for (const entry of obj.input) {
      if (!entry || typeof entry !== 'object') {
        continue;
      }
      if (entry[OMITTED_KEY]) {
        items.push(omittedItem(entry));
      } else if (entry.role) {
        items.push(messageToItem(entry));
      } else if (entry.type === 'function_call') {
        items.push({ role: 'assistant', parts: toParts([entry]) });
      } else if (entry.type === 'function_call_output') {
        items.push({ role: 'tool', parts: toParts([entry]) });
      } else {
        items.push({ role: 'other', parts: toParts([entry]) });
      }
    }
  } else {
    return null;
  }

  inferMissingRoles(items);
  return {
    direction: 'request',
    items,
    tools: toolNames(obj.tools),
    toolsOmittedBytes: Number(obj._capture_tools_omitted_bytes) || 0,
  };
};

const usageText = (usage) => {
  if (!usage || typeof usage !== 'object') {
    return '';
  }
  const input = usage.prompt_tokens ?? usage.input_tokens ?? usage.promptTokenCount;
  const output =
    usage.completion_tokens ?? usage.output_tokens ?? usage.candidatesTokenCount;
  if (input === undefined && output === undefined) {
    return '';
  }
  return `in ${input ?? '-'} / out ${output ?? '-'}`;
};

/**
 * 完整（非流式）响应 JSON -> 单条 assistant 消息。
 */
const responseFromObject = (obj) => {
  let item = null;
  let stop = '';

  if (Array.isArray(obj.choices) && obj.choices[0]?.message) {
    item = messageToItem(obj.choices[0].message);
    stop = obj.choices[0].finish_reason || '';
  } else if (Array.isArray(obj.content)) {
    item = { role: 'assistant', parts: toParts(obj.content) };
    stop = obj.stop_reason || '';
  } else if (Array.isArray(obj.candidates) && obj.candidates[0]?.content) {
    item = { role: 'assistant', parts: toParts(obj.candidates[0].content.parts) };
    stop = obj.candidates[0].finishReason || '';
  } else if (Array.isArray(obj.output)) {
    const parts = [];
    for (const entry of obj.output) {
      parts.push(...toParts(entry?.type === 'message' ? entry.content : [entry]));
    }
    item = { role: 'assistant', parts };
    stop = obj.status || '';
  }

  if (!item) {
    return null;
  }
  return {
    direction: 'response',
    items: [item],
    tools: [],
    footer: [stop, usageText(obj.usage ?? obj.usageMetadata)].filter(Boolean).join(' · '),
  };
};

/**
 * 把 SSE 帧里的增量拼成一条 assistant 消息。三种协议的增量事件按 key 归并到同一片段。
 */
const assembleStream = (head, tail, dropped) => {
  const parts = [];
  const byKey = new Map();
  let stop = '';
  let usage = '';
  let frameCount = 0;

  const part = (key, kind, name = '') => {
    let existing = byKey.get(key);
    if (!existing) {
      existing = { kind, text: '', name };
      byKey.set(key, existing);
      parts.push(existing);
    }
    if (name && !existing.name) {
      existing.name = name;
    }
    return existing;
  };

  const handle = (frame) => {
    frameCount += 1;
    // OpenAI chat chunk
    for (const choice of frame.choices ?? []) {
      const delta = choice.delta ?? choice.message ?? {};
      if (delta.reasoning_content) {
        part('oa:reasoning', 'reasoning').text += delta.reasoning_content;
      }
      if (typeof delta.content === 'string' && delta.content) {
        part('oa:text', 'text').text += delta.content;
      }
      for (const call of delta.tool_calls ?? []) {
        const target = part(`oa:tool:${call.index ?? 0}`, 'tool_call', call.function?.name);
        target.text += call.function?.arguments ?? '';
      }
      if (choice.finish_reason) {
        stop = choice.finish_reason;
      }
    }

    switch (frame.type) {
      // Claude
      case 'content_block_start': {
        const block = frame.content_block ?? {};
        let kind = 'text';
        if (block.type === 'tool_use') {
          kind = 'tool_call';
        } else if (block.type === 'thinking') {
          kind = 'reasoning';
        }
        part(`cl:${frame.index}`, kind, block.name).text += block.text ?? block.thinking ?? '';
        break;
      }
      case 'content_block_delta': {
        const delta = frame.delta ?? {};
        if (delta.type === 'input_json_delta') {
          part(`cl:${frame.index}`, 'tool_call').text += delta.partial_json ?? '';
        } else if (delta.type === 'thinking_delta') {
          part(`cl:${frame.index}`, 'reasoning').text += delta.thinking ?? '';
        } else if (delta.type === 'text_delta') {
          part(`cl:${frame.index}`, 'text').text += delta.text ?? '';
        }
        break;
      }
      case 'message_delta':
        stop = frame.delta?.stop_reason || stop;
        break;
      case 'message_start':
        usage = usageText(frame.message?.usage) || usage;
        break;
      // Responses
      case 'response.output_text.delta':
        part('rs:text', 'text').text += frame.delta ?? '';
        break;
      case 'response.reasoning_summary_text.delta':
      case 'response.reasoning_text.delta':
        part('rs:reasoning', 'reasoning').text += frame.delta ?? '';
        break;
      case 'response.output_item.added':
        if (frame.item?.type === 'function_call') {
          part(`rs:tool:${frame.item.id ?? frame.output_index}`, 'tool_call', frame.item.name);
        }
        break;
      case 'response.function_call_arguments.delta':
        part(`rs:tool:${frame.item_id ?? frame.output_index}`, 'tool_call').text +=
          frame.delta ?? '';
        break;
      case 'response.completed':
        stop = frame.response?.status || stop;
        usage = usageText(frame.response?.usage) || usage;
        break;
      default:
    }
    // message_delta / OpenAI 末帧的 usage 是累计值，后到的覆盖先到的。
    usage = usageText(frame.usage) || usage;
  };

  const consume = (segment) => {
    for (const line of segment.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:') || trimmed === 'data: [DONE]') {
        continue;
      }
      const frame = tryParse(trimmed.slice(5).trim());
      if (frame && typeof frame === 'object') {
        handle(frame);
      }
    }
  };

  consume(head);
  if (tail !== null) {
    // 中间的帧丢了：切断后续增量与之前片段的拼接，并留下一个 gap 片段。
    byKey.clear();
    parts.push({ kind: 'gap', bytes: dropped });
    consume(tail);
  }

  if (frameCount === 0) {
    return null;
  }
  for (const entry of parts) {
    if (entry.kind === 'tool_call') {
      entry.text = prettyJSON(entry.text);
    }
  }
  return {
    direction: 'response',
    items: [{ role: 'assistant', parts }],
    tools: [],
    footer: [stop, usage].filter(Boolean).join(' · '),
  };
};

/**
 * 构建对话视图数据。无法识别（或没有任何可展示内容）时返回 null。
 *
 * @param {string} raw 原始正文（内联图片已替换为占位符）
 * @returns {null | {direction: 'request'|'response', items: Array, tools: string[], footer?: string, truncated: boolean}}
 */
export const buildConversation = (raw) => {
  if (!raw) {
    return null;
  }
  const { head, tail, dropped } = splitTruncationMarker(raw);
  const truncated = tail !== null;
  const first = head.trimStart()[0];

  let result = null;
  if (first === '{' || first === '[') {
    const obj = truncated ? salvageTruncatedHead(head) : tryParse(head);
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
      result = responseFromObject(obj) ?? requestFromObject(obj);
    }
    if (result && truncated) {
      result.items.push({ role: 'gap', parts: [{ kind: 'gap', bytes: dropped }] });
    }
  } else if (raw.includes('data:')) {
    result = assembleStream(head, tail, dropped);
  }

  if (!result || result.items.every((item) => item.parts.every((part) => part.kind === 'gap'))) {
    return null;
  }
  return { ...result, truncated };
};
