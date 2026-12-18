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
import { AGENT_DEFAULT_CONFIG } from '../../constants/playground.constants';

const MESSAGES_KEY = 'agent_messages_v1';
const CONFIG_KEY = 'agent_config_v1';
const MAX_MESSAGES = 200;

const storageKey = (prefix, userId) => `${prefix}:${userId}`;

const readJson = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch (error) {
    console.error('加载代理数据失败:', error);
    return fallback;
  }
};

const writeJson = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.error('保存代理数据失败:', error);
  }
};

const trimMessages = (messages) =>
  Array.isArray(messages) ? messages.slice(-MAX_MESSAGES) : [];

const loadMessages = (userId) =>
  trimMessages(readJson(storageKey(MESSAGES_KEY, userId), []));

const loadConfig = (userId) => ({
  ...AGENT_DEFAULT_CONFIG,
  ...readJson(storageKey(CONFIG_KEY, userId), {}),
});

/**
 * Per-user persistence for the playground agent. Keys are suffixed with the
 * user id so two accounts sharing one browser never read each other's
 * transcripts, and anonymous sessions (no id) stay in memory only.
 */
export const useAgentStore = (userId) => {
  const uid = Number(userId) > 0 ? Number(userId) : 0;
  const [messages, setMessages] = useState(() =>
    uid ? loadMessages(uid) : [],
  );
  const [config, setConfig] = useState(() =>
    uid ? loadConfig(uid) : { ...AGENT_DEFAULT_CONFIG },
  );
  const uidRef = useRef(uid);
  // Always holds the newest config, updated synchronously. React runs a
  // `setState` updater lazily, so anything that has to survive an immediate
  // re-render (the uid hand-off below) must not depend on the updater having
  // run yet.
  const configRef = useRef(config);
  // Tracks whether the in-memory config holds edits that were never persisted,
  // which happens while the user id is still unknown.
  const dirtyRef = useRef(false);

  useEffect(() => {
    const previousUid = uidRef.current;
    uidRef.current = uid;

    if (uid && previousUid === 0 && dirtyRef.current) {
      // Carry the anonymous-session edits over instead of re-reading the disk
      // and dropping them, then persist so the next load agrees.
      writeJson(storageKey(CONFIG_KEY, uid), configRef.current);
      dirtyRef.current = false;
      setMessages(loadMessages(uid));
      return;
    }

    const next = uid ? loadConfig(uid) : { ...AGENT_DEFAULT_CONFIG };
    configRef.current = next;
    dirtyRef.current = false;
    setMessages(uid ? loadMessages(uid) : []);
    setConfig(next);
  }, [uid]);

  const saveMessages = useCallback((next) => {
    const currentUid = uidRef.current;
    setMessages(next);
    if (!currentUid) return;
    writeJson(storageKey(MESSAGES_KEY, currentUid), trimMessages(next));
  }, []);

  const updateConfig = useCallback((patch) => {
    const next = { ...configRef.current, ...patch };
    configRef.current = next;
    setConfig(next);
    if (uidRef.current) {
      writeJson(storageKey(CONFIG_KEY, uidRef.current), next);
    } else {
      dirtyRef.current = true;
    }
  }, []);

  return { messages, setMessages, saveMessages, config, updateConfig };
};
