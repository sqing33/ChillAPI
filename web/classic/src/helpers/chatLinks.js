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

const HTTP_REGEX = /^https?:\/\//i;

function toBase64(value) {
  try {
    return window.btoa(value);
  } catch {
    return '';
  }
}

export function detectChatLinkType(url) {
  if (HTTP_REGEX.test(url)) return 'web';
  if (url.toLowerCase().startsWith('fluent')) return 'fluent';
  return 'custom-protocol';
}

export function chatLinkRequiresApiKey(url) {
  return (
    url.includes('{key}') ||
    url.includes('{cherryConfig}') ||
    url.includes('{aionuiConfig}') ||
    url.includes('{deepchatConfig}') ||
    url.includes('{aqbotConfig}')
  );
}

export function parseChatConfig(raw) {
  let parsed = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  return parsed
    .map((entry, index) => {
      if (
        !entry ||
        typeof entry !== 'object' ||
        Array.isArray(entry) ||
        Object.keys(entry).length !== 1
      ) {
        return null;
      }
      const [name, value] = Object.entries(entry)[0];
      if (typeof name !== 'string' || typeof value !== 'string') return null;
      const url = value.trim();
      if (!url) return null;
      return {
        id: String(index),
        name,
        url,
        type: detectChatLinkType(url),
      };
    })
    .filter(Boolean);
}

function replaceToken(source, token, value) {
  return source.split(token).join(value);
}

function normalizeApiKey(apiKey) {
  const trimmed = (apiKey || '').trim();
  if (!trimmed) return '';
  return trimmed.startsWith('sk-') ? trimmed : 'sk-' + trimmed;
}

export function resolveChatUrl({ template, apiKey, serverAddress }) {
  let url = template || '';
  const safeServerAddress = serverAddress || '';
  const safeApiKey = normalizeApiKey(apiKey);

  if (url.includes('{cherryConfig}')) {
    const payload = {
      id: 'new-api',
      baseUrl: safeServerAddress,
      apiKey: safeApiKey,
    };
    const encoded = encodeURIComponent(toBase64(JSON.stringify(payload)));
    return replaceToken(url, '{cherryConfig}', encoded);
  }
  if (url.includes('{aionuiConfig}')) {
    const payload = {
      platform: 'new-api',
      baseUrl: safeServerAddress,
      apiKey: safeApiKey,
    };
    const encoded = encodeURIComponent(toBase64(JSON.stringify(payload)));
    return replaceToken(url, '{aionuiConfig}', encoded);
  }
  if (url.includes('{deepchatConfig}')) {
    const payload = {
      id: 'new-api',
      baseUrl: safeServerAddress,
      apiKey: safeApiKey,
    };
    const encoded = encodeURIComponent(toBase64(JSON.stringify(payload)));
    return replaceToken(url, '{deepchatConfig}', encoded);
  }
  if (url.includes('{aqbotConfig}')) {
    const query = [
      'name=' + encodeURIComponent('New API'),
      'baseurl=' + encodeURIComponent(safeServerAddress),
      'apikey=' + encodeURIComponent(safeApiKey),
      'type=openai',
    ].join('&');
    return replaceToken(url, '{aqbotConfig}', query);
  }

  if (safeServerAddress) {
    url = replaceToken(url, '{address}', encodeURIComponent(safeServerAddress));
  }
  if (safeApiKey) {
    url = replaceToken(url, '{key}', safeApiKey);
  }
  return url;
}
