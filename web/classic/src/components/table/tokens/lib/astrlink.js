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

// 与 AstrLink 的 astrlink://v1/providers/import 链接解析器保持一致的限制
const ASTRLINK_IMPORT_BASE = 'astrlink://v1/providers/import';
const ASTRLINK_KIND_NEWAPI = 'newapi';
const MAX_LINK_BYTES = 32 * 1024;
const MAX_BASE_URL_BYTES = 2048;
const MAX_NAME_CHARS = 128;
const MAX_MODELS = 2000;
const MAX_MODEL_CHARS = 256;
const MAX_SECRET_BYTES = 16384;

const DISALLOWED_TEXT_RE = /[\p{Cc}\uFFFD]/u;
const DISALLOWED_TEXT_GLOBAL_RE = /[\p{Cc}\uFFFD]+/gu;
const utf8Encoder = new TextEncoder();

const utf8ByteLength = (value) => utf8Encoder.encode(value).length;

const normalizeBaseUrl = (raw) => {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes('?') || trimmed.includes('#')) {
    return null;
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch (_) {
    return null;
  }

  if (
    (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') ||
    !parsed.hostname ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash
  ) {
    return null;
  }

  const pathname = parsed.pathname.replace(/\/+$/, '');
  const normalized = `${parsed.origin}${pathname}`;
  if (utf8ByteLength(normalized) > MAX_BASE_URL_BYTES) {
    return null;
  }
  return normalized;
};

const sanitizePlainName = (raw) => {
  if (!raw) return '';
  return raw
    .replace(DISALLOWED_TEXT_GLOBAL_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const buildProviderName = (systemName, tokenName) => {
  const cleanSystem = sanitizePlainName(systemName);
  const cleanToken = sanitizePlainName(tokenName);

  let combined = '';
  if (cleanSystem && cleanToken && cleanSystem !== cleanToken) {
    combined = `${cleanSystem} - ${cleanToken}`;
  } else {
    combined = cleanToken || cleanSystem;
  }

  if (!combined) return '';
  const chars = [...combined];
  if (chars.length <= MAX_NAME_CHARS) return combined;
  return chars.slice(0, MAX_NAME_CHARS).join('').trim();
};

const normalizeApiKey = (raw) => {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  const key = trimmed.startsWith('sk-') ? trimmed : `sk-${trimmed}`;
  if (DISALLOWED_TEXT_RE.test(key) || utf8ByteLength(key) > MAX_SECRET_BYTES) {
    return null;
  }
  return key;
};

const normalizeModels = (items) => {
  if (!items || items.length === 0) return [];

  const seen = new Set();
  const models = [];
  for (const part of items) {
    const model = part.trim();
    if (!model || seen.has(model)) continue;
    if (
      model.includes(',') ||
      DISALLOWED_TEXT_RE.test(model) ||
      [...model].length > MAX_MODEL_CHARS
    ) {
      continue;
    }
    seen.add(model);
    models.push(model);
    if (models.length > MAX_MODELS) {
      return [];
    }
  }
  return models;
};

const resolveImportModels = (params) => {
  if (params.modelLimitsEnabled && params.modelLimits) {
    const limited = normalizeModels(params.modelLimits.split(','));
    if (limited.length > 0) {
      return limited;
    }
  }
  return normalizeModels(params.models);
};

/**
 * 解析 /api/user/models 的分组查询目标：未显式限制模型时按令牌分组拉取可用模型。
 * 没有已知分组时返回 null。
 */
export const getAstrLinkModelGroups = ({
  tokenGroup,
  autoGroups,
  userGroup,
}) => {
  const group = (tokenGroup || '').trim();
  if (group === 'auto') {
    const customGroups = (autoGroups || [])
      .map((item) => (typeof item === 'string' ? item.trim() : ''))
      .filter(Boolean);
    if (customGroups.length > 0) {
      return [...new Set(customGroups)];
    }
    return ['auto'];
  }
  if (group) {
    return [group];
  }
  const user = (userGroup || '').trim();
  return user ? [user] : null;
};

/**
 * 生成 AstrLink 的 astrlink://v1/providers/import 深链（newapi 预设）。
 * 无法构造合法链接时返回 null。
 */
export const buildAstrLinkImportUrl = (params) => {
  const baseUrl =
    normalizeBaseUrl(params.serverAddress) ??
    normalizeBaseUrl(params.fallbackOrigin);
  if (!baseUrl) return null;

  const apiKey = normalizeApiKey(params.apiKey);
  if (!apiKey) return null;

  const search = new URLSearchParams();
  search.set('kind', ASTRLINK_KIND_NEWAPI);

  const name = buildProviderName(params.systemName, params.tokenName);
  if (name) {
    search.set('name', name);
  }

  search.set('base_url', baseUrl);
  search.set('api_key', apiKey);

  const models = resolveImportModels(params);
  if (models.length > 0) {
    const withModels = new URLSearchParams(search);
    withModels.set('models', models.join(','));
    const urlWithModels = `${ASTRLINK_IMPORT_BASE}?${withModels.toString()}`;
    if (utf8ByteLength(urlWithModels) <= MAX_LINK_BYTES) {
      return urlWithModels;
    }
  }

  const url = `${ASTRLINK_IMPORT_BASE}?${search.toString()}`;
  if (utf8ByteLength(url) > MAX_LINK_BYTES) {
    return null;
  }
  return url;
};
