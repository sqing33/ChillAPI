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
 * 载荷正文的容错 JSON 格式化。
 *
 * 后端截断策略是「保留开头 60% + 结尾 40%，中间换成 `...[truncated N bytes]...`」，
 * 所以被截断的正文永远不是合法 JSON，JSON.parse 一定失败；流式响应也是
 * 逐帧拼接的文本。这里不依赖 JSON.parse，而是直接扫描字符重新缩进：
 *   - 字符串外按括号/逗号换行缩进，字符串内保持原样；
 *   - 字符串里的 \n、\t、\"、\、\uXXXX 转义还原成真实字符，长文本才可读；
 *   - 截断标记前后各自独立处理，结尾部分的缩进深度由「整体应回到 0」反推。
 * 展示用文本不再是合法 JSON；复制时使用原始正文。永不抛错。
 */

const TRUNCATION_MARKER = /\n*\.\.\.\[truncated (\d+) bytes\]\.\.\.\n*/;

/**
 * 按截断标记把正文拆成开头、结尾与被丢弃的字节数。没有标记时 tail 为 null。
 */
export const splitTruncationMarker = (raw) => {
  const match = TRUNCATION_MARKER.exec(raw);
  if (!match) {
    return { head: raw, tail: null, dropped: 0 };
  }
  return {
    head: raw.slice(0, match.index),
    tail: raw.slice(match.index + match[0].length),
    dropped: Number(match[1]),
  };
};

const STRUCTURAL_AFTER_QUOTE = /^\s*[,}\]:]/;

/**
 * 结尾片段的起点落在未知位置。若第一个未转义的引号后紧跟结构字符，
 * 说明我们正处在一个字符串中间（被截断的多半是长文本）。
 */
const guessTailStartsInString = (tail) => {
  for (let i = 0; i < tail.length; i += 1) {
    if (tail[i] === '\\') {
      i += 1;
    } else if (tail[i] === '"') {
      return STRUCTURAL_AFTER_QUOTE.test(tail.slice(i + 1, i + 8));
    }
  }
  return false;
};

const SIMPLE_ESCAPES = { n: '\n', t: '\t', r: '', '"': '"', '\\': '\\', '/': '/', b: '', f: '' };

/**
 * 单遍扫描并重排 JSON 形文本。
 *
 * @param {string} text 以 { 或 [ 开头，或截断后的任意片段
 * @param {{startInString?: boolean, startDepth?: number, dryRun?: boolean}} opts
 *   dryRun 只统计括号净深度，不生成文本，用于反推结尾片段的起始深度。
 */
const reindent = (text, { startInString = false, startDepth = 0, dryRun = false } = {}) => {
  const out = [];
  let depth = startDepth;
  let net = 0;
  let inString = startInString;
  const newline = (extra = 0) => {
    if (!dryRun) {
      out.push('\n', '  '.repeat(Math.max(0, depth + extra)));
    }
  };

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inString) {
      if (ch === '\\') {
        const next = text[i + 1];
        i += 1;
        if (dryRun || next === undefined) {
          continue;
        }
        if (next === 'n') {
          newline(1);
        } else if (next === 'u' && /^[0-9a-fA-F]{4}$/.test(text.slice(i + 1, i + 5))) {
          out.push(String.fromCharCode(parseInt(text.slice(i + 1, i + 5), 16)));
          i += 4;
        } else if (next in SIMPLE_ESCAPES) {
          out.push(SIMPLE_ESCAPES[next]);
        } else {
          out.push('\\', next);
        }
      } else if (ch === '"') {
        inString = false;
        if (!dryRun) {
          out.push(ch);
        }
      } else if (!dryRun) {
        out.push(ch);
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
      if (!dryRun) {
        out.push(ch);
      }
    } else if (ch === '{' || ch === '[') {
      net += 1;
      // 空容器保持 {} / [] 一行，避免无意义的空行。
      const closer = ch === '{' ? '}' : ']';
      const rest = text.slice(i + 1, i + 40).trimStart();
      if (rest[0] === closer) {
        if (!dryRun) {
          out.push(ch);
        }
        continue;
      }
      if (!dryRun) {
        out.push(ch);
      }
      depth += 1;
      newline();
    } else if (ch === '}' || ch === ']') {
      net -= 1;
      const prev = out[out.length - 1];
      // 空容器没有执行过 depth += 1，闭合时也不能回退缩进。
      const wasEmpty = prev === '{' || prev === '[';
      if (!wasEmpty) {
        depth = Math.max(0, depth - 1);
        newline();
      }
      if (!dryRun) {
        out.push(ch);
      }
    } else if (ch === ',') {
      if (!dryRun) {
        out.push(ch);
      }
      newline();
    } else if (ch === ':') {
      if (!dryRun) {
        out.push(': ');
      }
    } else if (!/\s/.test(ch) && !dryRun) {
      out.push(ch);
    }
  }

  return dryRun ? net : out.join('');
};

const formatJSONLikeSegment = (segment, isTail) => {
  if (!isTail) {
    return reindent(segment);
  }
  const startInString = guessTailStartsInString(segment);
  const net = reindent(segment, { startInString, dryRun: true });
  // 完整 JSON 从结尾片段起点到末尾的净深度必为 -起始深度。
  return reindent(segment, { startInString, startDepth: Math.max(0, -net) });
};

/**
 * 把 SSE 帧序列整理成「帧序号 + 缩进后的帧内容」。
 * 非 data 行（event: xxx）对阅读正文没有帮助，忽略。
 */
const formatSSEFrames = (raw) => {
  const frames = [];
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('data:') || trimmed === 'data: [DONE]') {
      continue;
    }
    const payload = trimmed.slice(5).trim();
    if (payload) {
      frames.push(payload);
    }
  }
  if (frames.length === 0) {
    return null;
  }
  return frames
    .map((frame, index) => `── frame ${index + 1} ──\n${reindent(frame)}`)
    .join('\n\n');
};

/**
 * 格式化载荷正文。永不抛错。
 *
 * @param {string} raw 原始正文
 * @returns {string} 可读文本
 */
export const prettifyBody = (raw) => {
  if (!raw) {
    return '';
  }

  const { head, tail, dropped } = splitTruncationMarker(raw);
  const first = head.trimStart()[0];
  const looksLikeJSON = first === '{' || first === '[';

  if (looksLikeJSON) {
    const headText = formatJSONLikeSegment(head, false);
    if (tail === null) {
      return headText;
    }
    return `${headText}\n\n──── ...[truncated ${dropped} bytes]... ────\n\n${formatJSONLikeSegment(tail, true)}`;
  }

  // 流式帧序列（含被截断的）：按帧整理。
  const sse = raw.includes('data:') ? formatSSEFrames(raw) : null;
  if (sse) {
    return sse;
  }

  return raw;
};
