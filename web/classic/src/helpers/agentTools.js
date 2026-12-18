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
 * Agent tool contract for the playground.
 *
 * The browser owns the harness loop: it asks a text model which tool to run,
 * validates the arguments locally, then performs the very same /pg image call
 * a manual request would, with the signed-in user's own session. Nothing here
 * carries an identity of its own, which is what keeps multi-user isolation
 * structural instead of a permission check.
 */

import { API } from './api';
import { API_ENDPOINTS } from '../constants/playground.constants';
import { dataUrlToFile, getAgentImage } from './agentImageStore';
import { FIXED_RATIOS, getImageSize } from './imageSizes';

export const AGENT_TOOL_LIMITS = {
  maxPromptChars: 4000,
  maxCountPerCall: 4,
  maxRefsPerCall: 4,
  maxStepsPerTurn: 6,
  maxImagesPerTurn: 8,
};

export const AGENT_SYSTEM_PROMPT = [
  '你是清荫工作台的图像创作助手，可以用工具直接生成或编辑图片。',
  '规则：',
  '1. 用户表示想画/想要一张图时，直接调用 generate_image，不要只描述你会画什么。',
  '2. 用户要求修改、换风格、基于已有图继续改时，调用 edit_image，并用工具返回里最近一次的图片 id 作为参考。',
  '3. 一次只调用一个工具；需要多张就先把这一张画出来，再问用户要不要更多。',
  '4. 参数只从用户这句话里取；没提到的比例用默认比例，没提到的张数用 1。',
  '5. 不要编造还没生成过的图片 id，也不要声称已经完成一次没有真正调用工具的生成。',
  '6. 工具返回失败时，用一句话说明原因并给出替代方案，不要反复重试同一个参数。',
  '7. 用中文回答，语气简洁；图片生成成功后简短说明你画了什么，最多三句。',
].join('\n');

export const AGENT_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'generate_image',
      description:
        'Generate a new image from a text prompt. Use it whenever the user asks for a picture.',
      parameters: {
        type: 'object',
        properties: {
          prompt: {
            type: 'string',
            description:
              'Detailed image prompt in the language the user used. Describe subject, style, composition and lighting.',
          },
          aspect_ratio: {
            type: 'string',
            enum: FIXED_RATIOS,
            description: 'Aspect ratio of the picture.',
          },
          count: {
            type: 'integer',
            minimum: 1,
            maximum: AGENT_TOOL_LIMITS.maxCountPerCall,
            description: 'How many images to generate, usually 1.',
          },
        },
        required: ['prompt'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'edit_image',
      description:
        'Edit or restyle an image that was already generated in this conversation.',
      parameters: {
        type: 'object',
        properties: {
          prompt: {
            type: 'string',
            description: 'What to change about the reference image.',
          },
          reference_ids: {
            type: 'array',
            items: { type: 'string' },
            description:
              'Image ids returned by earlier tool calls. Defaults to the most recent image.',
          },
          aspect_ratio: {
            type: 'string',
            enum: FIXED_RATIOS,
            description: 'Aspect ratio of the result.',
          },
        },
        required: ['prompt'],
      },
    },
  },
];

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

// Error bodies arrive in three shapes: axios errors, plain Error objects, and
// the raw JSON text of an SSE error event. All three are reduced to one line.
export const describeAgentError = (error, fallback = '请求失败') => {
  if (typeof error === 'string') {
    return readErrorText(error) || fallback;
  }
  return (
    error?.response?.data?.error?.message ||
    error?.response?.data?.message ||
    error?.response?.statusText ||
    readErrorText(error?.message) ||
    fallback
  );
};

const readErrorText = (raw) => {
  const text = String(raw || '').trim();
  if (!text) return '';
  if (!text.startsWith('{')) return text;
  try {
    const parsed = JSON.parse(text);
    return (
      parsed?.error?.message || parsed?.message || parsed?.error?.code || text
    );
  } catch {
    return text;
  }
};

/**
 * Validates and normalizes a tool call produced by the model.
 * Throws with a user-readable reason when the call cannot be executed.
 */
export const normalizeToolCall = (name, rawArgs, context = {}) => {
  const {
    defaultRatio = '1:1',
    maxCount = 1,
    fallbackReferenceIds = [],
  } = context;

  const raw = rawArgs && typeof rawArgs === 'object' ? rawArgs : {};
  const prompt = String(raw.prompt || '').trim();
  if (!prompt) {
    throw new Error('提示词为空，请重新描述你想要的画面');
  }
  if (prompt.length > AGENT_TOOL_LIMITS.maxPromptChars) {
    console.warn(
      `[agent] prompt truncated to ${AGENT_TOOL_LIMITS.maxPromptChars} chars`,
    );
  }

  const requestedRatio = String(raw.aspect_ratio || '').trim();
  const fallbackRatio = FIXED_RATIOS.includes(defaultRatio)
    ? defaultRatio
    : FIXED_RATIOS[0];
  const aspectRatio = FIXED_RATIOS.includes(requestedRatio)
    ? requestedRatio
    : fallbackRatio;

  const promptText = prompt.slice(0, AGENT_TOOL_LIMITS.maxPromptChars);

  if (name === 'generate_image') {
    const wanted = Number(raw.count) || 1;
    const countCap = Math.max(
      1,
      Math.min(Number(maxCount) || 1, AGENT_TOOL_LIMITS.maxCountPerCall),
    );
    const count = clamp(Math.round(wanted), 1, countCap);
    if (count !== wanted) {
      console.warn(`[agent] count clamped from ${wanted} to ${count}`);
    }
    return {
      name,
      args: { prompt: promptText, aspect_ratio: aspectRatio, count },
    };
  }

  if (name === 'edit_image') {
    const requested = Array.isArray(raw.reference_ids)
      ? raw.reference_ids.map((id) => String(id || '').trim()).filter(Boolean)
      : [];
    const referenceIds = (
      requested.length > 0 ? requested : fallbackReferenceIds
    ).slice(0, AGENT_TOOL_LIMITS.maxRefsPerCall);
    if (referenceIds.length === 0) {
      throw new Error('参考图不存在，请先生成一张图片再修改');
    }
    return {
      name,
      args: {
        prompt: promptText,
        aspect_ratio: aspectRatio,
        reference_ids: referenceIds,
      },
    };
  }

  throw new Error(`不支持的工具：${name}`);
};

// Upstreams disagree on the encoding they return: jimeng and ali hand back
// JPEG or a plain URL while gemini/zhipu hand back base64. Sniffing the magic
// bytes keeps the stored mime honest, which matters because the reference image
// is later re-uploaded as multipart and a wrong Content-Type can be rejected.
const BASE64_MIME_SIGNATURES = [
  ['/9j/', 'image/jpeg'],
  ['iVBORw0KGgo', 'image/png'],
  ['UklGR', 'image/webp'],
  ['R0lGOD', 'image/gif'],
];

export const sniffBase64Mime = (base64, fallback = 'image/png') => {
  const head = String(base64 || '').slice(0, 16);
  for (const [signature, mime] of BASE64_MIME_SIGNATURES) {
    if (head.startsWith(signature)) return mime;
  }
  return fallback;
};

const mimeFromUrl = (url) => {
  const match = /\.(jpe?g|png|webp|gif)(?:[?#]|$)/i.exec(String(url || ''));
  if (!match) return '';
  return match[1].toLowerCase() === 'jpg' || match[1].toLowerCase() === 'jpeg'
    ? 'image/jpeg'
    : `image/${match[1].toLowerCase()}`;
};

const firstImagePayload = (data, fallbackMime = 'image/png') => {
  const item = Array.isArray(data) ? data[0] : null;
  if (!item) return null;
  if (item.b64_json) {
    const mime = sniffBase64Mime(item.b64_json, fallbackMime);
    return { dataUrl: `data:${mime};base64,${item.b64_json}`, mime };
  }
  if (item.url) {
    // A bare URL carries no content type; leave it to the browser to sniff and
    // only record a mime when the extension makes it unambiguous.
    return { dataUrl: item.url, mime: mimeFromUrl(item.url) || fallbackMime };
  }
  return null;
};

const requestSingleImage = async ({
  endpoint,
  model,
  group,
  prompt,
  size,
  files,
}) => {
  if (files && files.length > 0) {
    const formData = new FormData();
    formData.append('model', model);
    if (group) formData.append('group', group);
    formData.append('prompt', prompt);
    formData.append('n', '1');
    formData.append('response_format', 'b64_json');
    if (size) formData.append('size', size);
    files.forEach((file) => formData.append('image', file));
    const res = await API.post(endpoint, formData, { skipErrorHandler: true });
    return firstImagePayload(res.data?.data);
  }

  const payload = {
    model,
    prompt,
    n: 1,
    response_format: 'b64_json',
  };
  if (group) payload.group = group;
  if (size) payload.size = size;
  const res = await API.post(endpoint, payload, { skipErrorHandler: true });
  return firstImagePayload(res.data?.data);
};

const requestImages = async ({
  endpoint,
  model,
  group,
  prompt,
  size,
  files,
  count,
}) => {
  const images = [];
  for (let i = 0; i < count; i += 1) {
    const image = await requestSingleImage({
      endpoint,
      model,
      group,
      prompt,
      size,
      files,
    });
    if (!image) {
      throw new Error('接口未返回图片');
    }
    images.push(image);
  }
  return images;
};

/** Text-to-image through the existing playground image endpoint. */
export const executeGenerateImage = async ({
  args,
  model,
  group,
  resolution,
}) => {
  const size = getImageSize(args.aspect_ratio, resolution);
  const images = await requestImages({
    endpoint: API_ENDPOINTS.IMAGE_GENERATIONS,
    model,
    group,
    prompt: args.prompt,
    size,
    count: args.count,
  });
  return {
    images,
    size,
    aspectRatio: args.aspect_ratio,
  };
};

/** Image-to-image using images that already live in the local agent store. */
export const executeEditImage = async ({ args, model, group, resolution }) => {
  const size = getImageSize(args.aspect_ratio, resolution);
  const files = [];
  for (const id of args.reference_ids) {
    const record = await getAgentImage(id);
    if (!record?.dataUrl) {
      throw new Error('参考图不存在，请先生成一张图片再修改');
    }
    const file = dataUrlToFile(record.dataUrl, `agent-reference-${id}`);
    if (!file) {
      throw new Error('参考图格式不受支持，请重新生成');
    }
    files.push(file);
  }

  const images = await requestImages({
    endpoint: API_ENDPOINTS.IMAGE_EDITS,
    model,
    group,
    prompt: args.prompt,
    size,
    files,
    count: 1,
  });
  return {
    images,
    size,
    aspectRatio: args.aspect_ratio,
  };
};
