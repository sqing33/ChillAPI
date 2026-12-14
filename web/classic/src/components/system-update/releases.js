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

export const RELEASES_API_URL =
  'https://api.github.com/repos/QuantumNous/new-api/releases?per_page=100';

export const UPDATE_ERROR_CODES = ['network', 'rate-limit', 'timeout', 'payload'];

export class UpdateCheckError extends Error {
  constructor(code) {
    super(code);
    this.name = 'UpdateCheckError';
    this.code = code;
  }
}

const releaseStages = {
  alpha: 0,
  beta: 1,
  rc: 2,
  stable: 3,
  patch: 4,
};

export function parseSystemVersion(value) {
  if (typeof value !== 'string') return null;
  const match = value
    .trim()
    .match(
      /^v?(\d+(?:\.\d+){2,})(?:-(alpha|beta|rc|patch)(?:\.(\d+))?(?:-i18nfix\.(\d+))?)?(?:\+[\da-zA-Z.-]+)?$/,
    );
  if (!match || (match[4] && match[2] !== 'rc')) return null;
  const core = match[1].split('.').map((part) => Number(part));
  if (!core.every((part) => Number.isFinite(part)) || core.every((part) => part === 0)) {
    return null;
  }
  return {
    core,
    stage: releaseStages[match[2] ?? 'stable'],
    sequence: Number(match[3] ?? '0'),
    revision: Number(match[4] ?? '0'),
  };
}

export function compareSystemVersions(left, right) {
  const a = parseSystemVersion(left);
  const b = parseSystemVersion(right);
  if (!a || !b) return null;
  const length = Math.max(a.core.length, b.core.length);
  for (let index = 0; index < length; index += 1) {
    const leftPart = a.core[index] ?? 0;
    const rightPart = b.core[index] ?? 0;
    if (leftPart !== rightPart) return leftPart < rightPart ? -1 : 1;
  }
  if (a.stage !== b.stage) return a.stage < b.stage ? -1 : 1;
  if (a.sequence !== b.sequence) return a.sequence < b.sequence ? -1 : 1;
  if (a.revision !== b.revision) return a.revision < b.revision ? -1 : 1;
  return 0;
}

export function normalizeSystemRelease(item) {
  if (!item || typeof item !== 'object') return null;
  const tagName = typeof item.tag_name === 'string' ? item.tag_name.trim() : '';
  if (!tagName) return null;
  if (typeof item.draft !== 'boolean' || typeof item.prerelease !== 'boolean') {
    return null;
  }
  const optionalString = (value) => {
    if (value === undefined || value === null) return null;
    return typeof value === 'string' ? value : undefined;
  };
  const name = optionalString(item.name);
  const body = optionalString(item.body);
  const publishedAt = optionalString(item.published_at);
  if (name === undefined || body === undefined || publishedAt === undefined) {
    return null;
  }
  return {
    tag_name: tagName,
    name,
    body,
    published_at: publishedAt,
    prerelease: item.prerelease,
    draft: item.draft,
  };
}

export function toSystemRelease(parsed) {
  return {
    tag_name: parsed.tag_name,
    name: parsed.name,
    body: parsed.body,
    published_at: parsed.published_at,
    prerelease: parsed.prerelease,
  };
}

export function selectLatestRelease(payload) {
  if (!Array.isArray(payload)) throw new Error('Unexpected release payload');
  let latest = null;
  let validPayload = payload.length === 0;
  for (const item of payload) {
    const release = normalizeSystemRelease(item);
    if (!release) continue;
    validPayload = true;
    if (release.draft || !parseSystemVersion(release.tag_name)) continue;
    if (
      !latest ||
      compareSystemVersions(release.tag_name, latest.tag_name) === 1
    ) {
      latest = toSystemRelease(release);
    }
  }
  if (!validPayload) throw new Error('Unexpected release payload');
  return latest;
}

export function getSystemReleaseUrl(release) {
  return `https://github.com/QuantumNous/new-api/releases/tag/${encodeURIComponent(release.tag_name)}`;
}

export async function fetchLatestSystemRelease() {
  const controller = new AbortController();
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, 10000);

  try {
    const response = await fetch(RELEASES_API_URL, {
      credentials: 'omit',
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
    });
    if (response.status === 403 || response.status === 429) {
      throw new UpdateCheckError('rate-limit');
    }
    if (!response.ok) throw new UpdateCheckError('network');
    let payload;
    try {
      payload = await response.json();
    } catch (error) {
      if (timedOut) throw new UpdateCheckError('timeout');
      throw new UpdateCheckError('payload');
    }
    try {
      return selectLatestRelease(payload);
    } catch (error) {
      throw new UpdateCheckError('payload');
    }
  } catch (error) {
    if (error instanceof UpdateCheckError) throw error;
    if (timedOut) throw new UpdateCheckError('timeout');
    throw new UpdateCheckError('network');
  } finally {
    clearTimeout(timeout);
  }
}
