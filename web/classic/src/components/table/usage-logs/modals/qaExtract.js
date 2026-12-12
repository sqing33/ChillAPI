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
 * 「本次问答」的数据提取：
 *   用户发送 = 客户端请求里最近一条「人写的」用户输入（只取文本与图片）。
 *   模型回复 = 上游响应拼出的最终助手文本（复用 payloadConversation 的组装逻辑）。
 *
 * Claude 协议里 tool_result 也放在 role=user 的消息中，客户端还会往用户消息里
 * 塞 <system-reminder> 之类的注入文本，所以不能简单取「最后一条 user 消息」：
 * 只含 tool_result 的轮次要跳过，注入标签要剥离（保留下来供折叠查看）。
 */

import { extractInlineImages } from './inlineImages';
import {
  OMITTED_KEY,
  buildConversation,
  salvageTruncatedHead,
} from './payloadConversation';
import { splitTruncationMarker } from './prettifyBody';

// 客户端往用户消息里注入的标签。只剥离这份名单里的，避免误伤用户自己写的 <div> 等。
const INJECTED_TAGS = [
  'system-reminder',
  'available-deferred-tools',
  'user-prompt-submit-hook',
  'local-command-caveat',
  'local-command-stdout',
  'local-command-stderr',
  'command-name',
  'command-message',
  'command-args',
  'ide_opened_file',
  'ide_selection',
  'ide_diagnostics',
  'task-notification',
  'environment_context',
  'user_instructions',
  'skills_instructions',
  'collaboration_mode',
  'INSTRUCTIONS',
];

const TAG_ALTERNATION = INJECTED_TAGS.join('|');
const CLOSED_TAG = new RegExp(
  `<(${TAG_ALTERNATION})(?:\\s[^>]*)?>[\\s\\S]*?</\\1>`,
  'g',
);
// 截断可能把闭合标签吃掉，此时从开标签一直剥到文本末尾。
const UNCLOSED_TAG = new RegExp(`<(?:${TAG_ALTERNATION})(?:\\s[^>]*)?>[\\s\\S]*$`);

const TEXT_TRUNCATED = /…\[truncated (\d+) bytes\]\s*$/;

/**
 * 剥离注入标签。
 * @returns {{text: string, injected: string[]}} text 为剩余的可见文本，injected 为被剥离的片段
 */
export const stripInjectedTags = (raw) => {
  const injected = [];
  const collect = (match) => {
    injected.push(match.trim());
    return '';
  };
  const text = raw.replace(CLOSED_TAG, collect).replace(UNCLOSED_TAG, collect);
  return { text: text.trim(), injected };
};

const TEXT_BLOCK_TYPES = new Set(['text', 'input_text']);
const IMAGE_BLOCK_TYPES = new Set(['image', 'image_url', 'input_image']);
const BASE64_PATTERN = /^[A-Za-z0-9+/=_-]{64,}$/;

/**
 * 图片块 -> 缩略图或说明文字。内联 base64 交给 extractInlineImages 生成缩略图，
 * 被后端替换成占位符 / 远程 URL 的只留一行说明。
 */
const imageOf = (block) => {
  let url = '';
  if (block.inlineData) {
    const { mimeType = 'image/png', data = '' } = block.inlineData;
    url = BASE64_PATTERN.test(data) ? `data:${mimeType};base64,${data}` : data;
  } else if (block.fileData) {
    url = block.fileData.fileUri ?? '';
  } else if (block.source) {
    const { media_type: mime = 'image/png', data = '' } = block.source;
    url = block.source.url ?? (BASE64_PATTERN.test(data) ? `data:${mime};base64,${data}` : data);
  } else {
    url = block.image_url?.url ?? block.image_url ?? '';
  }
  if (typeof url !== 'string' || !url) {
    return null;
  }
  const { images } = extractInlineImages(url);
  if (images.length > 0) {
    return { image: images[0] };
  }
  return { note: url.length > 200 ? `${url.slice(0, 200)}…` : url };
};

/**
 * 一条用户消息的 content -> 人写的文本与图片。tool_result / function_call_output /
 * functionResponse 不是人写的，直接跳过。
 */
const humanContentOf = (content) => {
  const texts = [];
  const images = [];
  const imageNotes = [];
  const blocks = typeof content === 'string' ? [content] : (Array.isArray(content) ? content : []);

  for (const block of blocks) {
    if (typeof block === 'string') {
      texts.push(block);
    } else if (!block || typeof block !== 'object' || block[OMITTED_KEY]) {
      continue;
    } else if (typeof block.text === 'string' && (!block.type || TEXT_BLOCK_TYPES.has(block.type))) {
      texts.push(block.text);
    } else if (IMAGE_BLOCK_TYPES.has(block.type) || block.inlineData || block.fileData) {
      const found = imageOf(block);
      if (found?.image) {
        images.push(found.image);
      } else if (found?.note) {
        imageNotes.push(found.note);
      }
    }
  }
  return { text: texts.join('\n\n'), images, imageNotes };
};

/**
 * 按 JSON 形状找出候选用户轮次（时间正序）。
 * @returns {{list: any[], contentOf: (entry: any) => any} | null}
 */
const userTurnsOf = (obj) => {
  if (Array.isArray(obj.messages)) {
    return { list: obj.messages.filter((m) => m?.role === 'user'), omitted: obj.messages };
  }
  if (typeof obj.input === 'string') {
    return { list: [{ content: obj.input }], omitted: [] };
  }
  if (Array.isArray(obj.input)) {
    return { list: obj.input.filter((m) => m?.role === 'user'), omitted: obj.input };
  }
  if (Array.isArray(obj.contents)) {
    // Gemini 的用户轮次 role 是 user，单轮时也可能省略。
    return {
      list: obj.contents
        .filter((m) => m && !m[OMITTED_KEY] && (m.role === 'user' || m.role === undefined))
        .map((m) => ({ ...m, content: m.parts })),
      omitted: obj.contents,
    };
  }
  return null;
};

/**
 * 从客户端请求体里提取「用户发送」。
 *
 * @param {string} raw 客户端原始请求体（可含内联 base64 图片）
 * @returns {{status: 'ok', text: string, injected: string[], images: any[], imageNotes: string[], textTruncatedBytes: number}
 *   | {status: 'missing', reason: 'empty'|'unrecognized'|'legacy_truncated'|'omitted'|'no_human_input'}}
 */
export const extractUserInput = (raw) => {
  if (!raw) {
    return { status: 'missing', reason: 'empty' };
  }

  const { head, tail } = splitTruncationMarker(raw);
  let obj;
  if (tail === null) {
    try {
      obj = JSON.parse(raw);
    } catch {
      return { status: 'missing', reason: 'unrecognized' };
    }
  } else {
    // 旧版首尾截断：只有当消息数组完整落在开头部分（其后还出现了别的顶层键）才可信，
    // 否则开头只是最早的几条消息，不是「最近」的。
    obj = salvageTruncatedHead(head);
    const keys = obj && typeof obj === 'object' ? Object.keys(obj) : [];
    const arrayKey = ['messages', 'input', 'contents'].find((key) => keys.includes(key));
    if (!arrayKey || keys.indexOf(arrayKey) === keys.length - 1) {
      return { status: 'missing', reason: 'legacy_truncated' };
    }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { status: 'missing', reason: 'unrecognized' };
  }

  const turns = userTurnsOf(obj);
  if (!turns) {
    return { status: 'missing', reason: 'unrecognized' };
  }

  for (let i = turns.list.length - 1; i >= 0; i -= 1) {
    const content = humanContentOf(turns.list[i].content);
    const { text, injected } = stripInjectedTags(content.text);
    if (!text && content.images.length === 0 && content.imageNotes.length === 0) {
      continue;
    }
    const match = TEXT_TRUNCATED.exec(text);
    return {
      status: 'ok',
      text,
      injected,
      images: content.images,
      imageNotes: content.imageNotes,
      textTruncatedBytes: match ? Number(match[1]) : 0,
    };
  }

  const hasOmitted = turns.omitted.some((entry) => entry?.[OMITTED_KEY]);
  return { status: 'missing', reason: hasOmitted ? 'omitted' : 'no_human_input' };
};

/**
 * 从上游响应体里提取「模型回复」。
 *
 * @param {string} raw 上游响应体（内联图片已替换为占位符）
 * @returns {null | {text: string, extras: Array<{kind: string, name?: string, text: string}>, footer: string, hasGap: boolean}}
 *   无法识别时返回 null；调用方再用 errorMessageOf 看是不是上游报错。
 */
export const extractModelReply = (raw) => {
  const conversation = buildConversation(raw);
  const assistant = conversation?.items.find((item) => item.role === 'assistant');
  if (!assistant) {
    return null;
  }
  const textParts = assistant.parts.filter((part) => part.kind === 'text');
  return {
    text: textParts.map((part) => part.text).join('\n\n').trim(),
    extras: assistant.parts.filter((part) => part.kind !== 'text' && part.kind !== 'gap'),
    footer: conversation.footer ?? '',
    hasGap: assistant.parts.some((part) => part.kind === 'gap'),
  };
};

/**
 * 上游返回错误 JSON（没有助手内容）时，取出错误信息供展示。
 */
export const errorMessageOf = (raw) => {
  try {
    const obj = JSON.parse(raw);
    const error = obj?.error;
    if (typeof error === 'string') {
      return error;
    }
    return error?.message ?? '';
  } catch {
    return '';
  }
};
