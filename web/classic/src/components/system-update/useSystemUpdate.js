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
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { useTranslation } from 'react-i18next';
import { StatusContext } from '../../context/Status';
import { UserContext } from '../../context/User';
import { showError } from '../../helpers';
import {
  compareSystemVersions,
  fetchLatestSystemRelease,
  UpdateCheckError,
} from './releases';
import {
  getIgnoredVersionsByUserId,
  getSystemUpdateSnapshot,
  isSystemVersionIgnored,
  setSystemUpdateSnapshot,
  setSystemVersionIgnored,
  subscribeSystemUpdatePreferences,
  subscribeSystemUpdateSnapshot,
} from './store';

export const SYSTEM_UPDATE_INTERVAL = 60 * 60 * 1000;

export const getUpdateErrorMessage = (code, t) => {
  switch (code) {
    case 'rate-limit':
      return t('GitHub 访问频率受限，请稍后再试');
    case 'timeout':
      return t('检查更新超时，请重试');
    case 'payload':
      return t('Release 数据格式异常');
    default:
      return t('检查更新失败');
  }
};

let inFlightCheck = null;

export const runSystemUpdateCheck = () => {
  if (inFlightCheck) return inFlightCheck;
  inFlightCheck = (async () => {
    const previous = getSystemUpdateSnapshot();
    let nextSnapshot;
    try {
      const release = await fetchLatestSystemRelease();
      const now = Date.now();
      nextSnapshot = {
        release,
        lastCheckedAt: now,
        lastAttemptAt: now,
        error: null,
      };
    } catch (error) {
      nextSnapshot = {
        release: previous?.release ?? null,
        lastCheckedAt: previous?.lastCheckedAt ?? 0,
        lastAttemptAt: Date.now(),
        error: error instanceof UpdateCheckError ? error.code : 'network',
      };
    }
    setSystemUpdateSnapshot(nextSnapshot);
    return nextSnapshot;
  })().finally(() => {
    inFlightCheck = null;
  });
  return inFlightCheck;
};

const getStoredUser = () => {
  try {
    const raw = localStorage.getItem('user');
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
};

export const useSystemUpdate = () => {
  const { t } = useTranslation();
  const [statusState] = useContext(StatusContext);
  const [userState] = useContext(UserContext);
  const user = userState?.user || getStoredUser();
  const isAdmin = Number(user?.role ?? 0) >= 10;

  const snapshot = useSyncExternalStore(
    subscribeSystemUpdateSnapshot,
    getSystemUpdateSnapshot,
  );
  const ignoredVersionsByUserId = useSyncExternalStore(
    subscribeSystemUpdatePreferences,
    getIgnoredVersionsByUserId,
  );

  const [checking, setChecking] = useState(false);
  const [online, setOnline] = useState(
    () => typeof navigator === 'undefined' || navigator.onLine !== false,
  );
  const [visible, setVisible] = useState(
    () =>
      typeof document === 'undefined' ||
      document.visibilityState === 'visible',
  );
  const checkingRef = useRef(false);

  useEffect(() => {
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    const handleVisibility = () =>
      setVisible(document.visibilityState === 'visible');
    const handleFocus = () => setVisible(true);
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  const version = statusState?.status?.version?.trim();
  const currentVersion =
    version === 'v0.0.0' || version === '0.0.0'
      ? undefined
      : version || undefined;
  const release = snapshot?.release ?? null;
  const comparison = useMemo(
    () => compareSystemVersions(currentVersion, release?.tag_name),
    [currentVersion, release?.tag_name],
  );
  const hasUpdate = comparison === -1;
  const isIgnored = Boolean(
    user &&
      release &&
      ignoredVersionsByUserId[String(user.id)]?.includes(release.tag_name),
  );
  const shouldNotify = isAdmin && hasUpdate && !isIgnored;

  const performCheck = useCallback(async () => {
    if (checkingRef.current) return getSystemUpdateSnapshot();
    checkingRef.current = true;
    setChecking(true);
    try {
      return await runSystemUpdateCheck();
    } finally {
      checkingRef.current = false;
      setChecking(false);
    }
  }, []);

  const checkNow = useCallback(async () => {
    if (!isAdmin || !online) return null;
    const result = await performCheck();
    if (result?.error) {
      showError(getUpdateErrorMessage(result.error, t));
    }
    return result;
  }, [isAdmin, online, performCheck, t]);

  useEffect(() => {
    if (!isAdmin || !online || !visible) return undefined;
    const maybeAutoCheck = () => {
      const current = getSystemUpdateSnapshot();
      const lastAttemptAt = current?.lastAttemptAt ?? 0;
      if (Date.now() - lastAttemptAt >= SYSTEM_UPDATE_INTERVAL) {
        performCheck();
      }
    };
    maybeAutoCheck();
    const timer = setInterval(maybeAutoCheck, 60 * 1000);
    return () => clearInterval(timer);
  }, [isAdmin, online, visible, performCheck]);

  const setIgnored = useCallback(
    (ignored) => {
      if (!isAdmin || !user?.id || !release) return;
      setSystemVersionIgnored(user.id, release.tag_name, ignored);
    },
    [isAdmin, release, user?.id],
  );

  return {
    isAdmin,
    currentVersion,
    release,
    comparison,
    hasUpdate,
    isIgnored,
    shouldNotify,
    setIgnored,
    checking,
    online,
    snapshot,
    checkNow,
    isVersionIgnored: isSystemVersionIgnored,
  };
};
