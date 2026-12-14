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

import {
  normalizeSystemRelease,
  toSystemRelease,
  UPDATE_ERROR_CODES,
} from './releases';

const SNAPSHOT_STORAGE_KEY = 'system-update:v1';
const PREFERENCES_STORAGE_KEY = 'system-update-preferences:v1';

const snapshotListeners = new Set();
const preferenceListeners = new Set();

const safeGetItem = (key) => {
  try {
    return localStorage.getItem(key);
  } catch (e) {
    return null;
  }
};

const safeSetItem = (key, value) => {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (e) {
    return false;
  }
};

const parseJson = (raw) => {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
};

const validateSnapshot = (value) => {
  if (!value || typeof value !== 'object') return null;
  const { release, lastCheckedAt, lastAttemptAt, error } = value;
  if (
    typeof lastCheckedAt !== 'number' ||
    !Number.isFinite(lastCheckedAt) ||
    lastCheckedAt < 0 ||
    typeof lastAttemptAt !== 'number' ||
    !Number.isFinite(lastAttemptAt) ||
    lastAttemptAt < 0 ||
    lastCheckedAt > lastAttemptAt ||
    lastAttemptAt > Date.now() + 60000
  ) {
    return null;
  }
  if (error !== null && !UPDATE_ERROR_CODES.includes(error)) return null;
  if (release !== null) {
    const normalized = normalizeSystemRelease(release);
    if (!normalized) return null;
    return {
      release: toSystemRelease(normalized),
      lastCheckedAt,
      lastAttemptAt,
      error,
    };
  }
  return { release: null, lastCheckedAt, lastAttemptAt, error };
};

const loadSnapshot = () => {
  const parsed = parseJson(safeGetItem(SNAPSHOT_STORAGE_KEY));
  return validateSnapshot(parsed?.snapshot);
};

const validatePreferences = (value) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const result = {};
  for (const [userId, tags] of Object.entries(value)) {
    if (!/^[1-9]\d*$/.test(userId) || !Array.isArray(tags)) continue;
    const validTags = tags.filter(
      (tag) => typeof tag === 'string' && tag.length > 0,
    );
    if (validTags.length > 0) result[userId] = validTags;
  }
  return result;
};

const loadPreferences = () => {
  const parsed = parseJson(safeGetItem(PREFERENCES_STORAGE_KEY));
  return validatePreferences(parsed?.ignoredVersionsByUserId);
};

let snapshot = loadSnapshot();
let ignoredVersionsByUserId = loadPreferences();

const notifySnapshot = () => {
  snapshotListeners.forEach((listener) => listener());
};

const notifyPreferences = () => {
  preferenceListeners.forEach((listener) => listener());
};

export const getSystemUpdateSnapshot = () => snapshot;

export const subscribeSystemUpdateSnapshot = (listener) => {
  snapshotListeners.add(listener);
  return () => snapshotListeners.delete(listener);
};

export const setSystemUpdateSnapshot = (nextSnapshot) => {
  snapshot = nextSnapshot;
  safeSetItem(SNAPSHOT_STORAGE_KEY, JSON.stringify({ snapshot }));
  notifySnapshot();
};

export const getIgnoredVersionsByUserId = () => ignoredVersionsByUserId;

export const subscribeSystemUpdatePreferences = (listener) => {
  preferenceListeners.add(listener);
  return () => preferenceListeners.delete(listener);
};

export const isSystemVersionIgnored = (userId, tagName) => {
  if (!userId || !tagName) return false;
  return Boolean(
    ignoredVersionsByUserId[String(userId)]?.includes(tagName),
  );
};

export const setSystemVersionIgnored = (userId, tagName, ignored) => {
  if (!userId || !tagName) return;
  const key = String(userId);
  const tags = ignoredVersionsByUserId[key] ?? [];
  if (tags.includes(tagName) === ignored) return;
  const nextTags = ignored
    ? [...tags, tagName]
    : tags.filter((value) => value !== tagName);
  const nextMap = { ...ignoredVersionsByUserId };
  if (nextTags.length > 0) {
    nextMap[key] = nextTags;
  } else {
    delete nextMap[key];
  }
  ignoredVersionsByUserId = nextMap;
  safeSetItem(
    PREFERENCES_STORAGE_KEY,
    JSON.stringify({ ignoredVersionsByUserId: nextMap }),
  );
  notifyPreferences();
};

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === SNAPSHOT_STORAGE_KEY || event.key === null) {
      snapshot = loadSnapshot();
      notifySnapshot();
    }
    if (event.key === PREFERENCES_STORAGE_KEY || event.key === null) {
      ignoredVersionsByUserId = loadPreferences();
      notifyPreferences();
    }
  });
}
