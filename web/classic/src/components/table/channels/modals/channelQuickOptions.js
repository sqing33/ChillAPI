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
 * Channel types whose upstream can carry the Responses WebSocket protocol.
 * Mirrors the backend FilterResponsesWebSocket allow list
 * (model/channel_constraint.go); the per-channel toggle still decides
 * whether a channel is actually used.
 */
export const RESPONSES_WEBSOCKET_CHANNEL_TYPES = new Set([
  1, // OpenAI
  3, // Azure OpenAI
  57, // Codex (OpenAI OAuth)
  58, // Advanced Custom
  59, // Sub2API
  60, // New API
]);

export function supportsResponsesWebSocket(channelType) {
  return RESPONSES_WEBSOCKET_CHANNEL_TYPES.has(Number(channelType));
}

/**
 * The header override rule key the relay treats as "forward every client
 * request header" (see processHeaderOverride in relay/channel/api_request.go).
 * The quick "Pass Through Request Headers" switch is a shortcut for this rule.
 */
export const HEADER_PASSTHROUGH_ALL_KEY = '*';

function parseHeaderOverrideObject(headerOverride) {
  const trimmed =
    typeof headerOverride === 'string' ? headerOverride.trim() : '';
  if (!trimmed) return {};
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed;
    }
  } catch {
    // Fall through: invalid JSON cannot be edited structurally.
  }
  return null;
}

function isPassthroughAllKey(key) {
  return key.trim() === HEADER_PASSTHROUGH_ALL_KEY;
}

/**
 * Reports whether the header override JSON contains the wildcard passthrough
 * rule. 'invalid' means the text is not a JSON object and cannot be toggled.
 */
export function getHeaderPassthroughState(headerOverride) {
  const parsed = parseHeaderOverrideObject(headerOverride);
  if (parsed === null) return 'invalid';
  return Object.keys(parsed).some(isPassthroughAllKey) ? 'enabled' : 'disabled';
}

/**
 * Adds or removes the wildcard passthrough rule while preserving every other
 * header override entry. Invalid JSON is returned unchanged; removing the last
 * entry yields an empty string so the field reads as unconfigured.
 */
export function setHeaderPassthrough(headerOverride, enabled) {
  const parsed = parseHeaderOverrideObject(headerOverride);
  if (parsed === null) {
    return typeof headerOverride === 'string' ? headerOverride : '';
  }
  const rest = {};
  Object.entries(parsed).forEach(([key, value]) => {
    if (!isPassthroughAllKey(key)) {
      rest[key] = value;
    }
  });
  if (!enabled) {
    return Object.keys(rest).length === 0 ? '' : JSON.stringify(rest, null, 2);
  }
  return JSON.stringify(
    { [HEADER_PASSTHROUGH_ALL_KEY]: true, ...rest },
    null,
    2,
  );
}
