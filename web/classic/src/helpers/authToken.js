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

import axios from 'axios';

/**
 * 新版后端的登录态是一个 auth bundle：
 *   { access_token, token_type, access_expires_at, session: { sid }, user }
 *
 * classic 原有的 cookie 会话仍被后端兼容，但安全验证（step-up proof）需要
 * 带 Authorization: Bearer <access_token> 的请求才能拿到会话身份，
 * 所以这里负责保存令牌、按需刷新，并给 axios 实例挂上请求/响应拦截器。
 */

const AUTH_STORAGE_KEY = 'auth_bundle';
const REFRESH_MARGIN_MS = 60 * 1000;

const parseStored = () => {
  const raw = localStorage.getItem(AUTH_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed?.access_token) return null;
    return parsed;
  } catch (error) {
    return null;
  }
};

export function getStoredAuth() {
  return parseStored();
}

export function getAccessToken() {
  return parseStored()?.access_token || '';
}

/**
 * 拿一个未过期的 access token：临近过期时先静默刷新。
 * 给不走 axios 拦截器的原生 fetch / SSE 调用用（操练场 /pg 接口）。
 */
export async function getFreshAccessToken() {
  const auth = parseStored();
  const token = auth?.access_token || '';
  if (auth?.access_expires_at && isExpiring(auth)) {
    try {
      const refreshed = await refreshAccessToken();
      if (refreshed?.access_token) return refreshed.access_token;
    } catch (error) {
      // 刷新失败时退回当前 token，由后端决定是否仍然有效
    }
  }
  return token;
}

export function saveAuthBundle(data) {
  if (!data?.access_token) return;
  const bundle = {
    access_token: data.access_token,
    token_type: data.token_type || 'Bearer',
    access_expires_at: data.access_expires_at || 0,
    sid: data.session?.sid || '',
  };
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(bundle));
}

export function saveAuthBundleFromResponse(data) {
  if (!data || typeof data !== 'object') return;
  if (data.access_token) saveAuthBundle(data);
  if (data.user) {
    localStorage.setItem('user', JSON.stringify(data.user));
  }
}

export function clearStoredAuth() {
  localStorage.removeItem(AUTH_STORAGE_KEY);
}

const isExpiring = (auth) => {
  if (!auth?.access_expires_at) return false;
  return auth.access_expires_at * 1000 - REFRESH_MARGIN_MS <= Date.now();
};

const buildClient = () =>
  axios.create({
    baseURL: import.meta.env.VITE_REACT_APP_SERVER_URL
      ? import.meta.env.VITE_REACT_APP_SERVER_URL
      : '',
    withCredentials: true,
  });

let refreshPromise = null;

/**
 * 用 httpOnly refresh cookie 换取新的 access token。
 * 并发调用共用一个 promise，避免 refresh token 轮换竞争。
 */
export function refreshAccessToken() {
  if (refreshPromise) return refreshPromise;
  const auth = parseStored();
  refreshPromise = buildClient()
    .post('/api/user/auth/refresh', null, {
      headers: {
        'Cache-Control': 'no-store',
        ...(auth?.sid ? { 'X-Auth-Session': auth.sid } : {}),
      },
    })
    .then((res) => {
      const data = res.data?.data;
      if (!res.data?.success || !data?.access_token) {
        throw new Error(res.data?.message || '会话已过期，请重新登录');
      }
      saveAuthBundleFromResponse(data);
      return getStoredAuth();
    })
    .catch((error) => {
      clearStoredAuth();
      throw error;
    })
    .finally(() => {
      refreshPromise = null;
    });
  return refreshPromise;
}

const applyAuthHeader = (config, token) => {
  config.headers = config.headers || {};
  config.headers.Authorization = `Bearer ${token}`;
  return config;
};

/**
 * 给 API 实例挂上令牌注入与 401 静默刷新。
 * request 拦截器要早于响应错误处理注册，才能先刷新再交给全局错误提示。
 */
export function patchAuthInterceptors(instance) {
  instance.interceptors.request.use(async (config) => {
    if (config.skipAuthHeader) return config;
    const auth = parseStored();
    if (!auth) return config;
    if (isExpiring(auth)) {
      try {
        const refreshed = await refreshAccessToken();
        if (refreshed?.access_token)
          return applyAuthHeader(config, refreshed.access_token);
        return config;
      } catch (error) {
        // refresh 失败时退回 cookie 会话，由后端决定是否仍然有效
        return config;
      }
    }
    return applyAuthHeader(config, auth.access_token);
  });

  instance.interceptors.response.use(
    (response) => {
      const url = response?.config?.url || '';
      if (
        url.includes('/api/user/logout') ||
        url.includes('/api/user/auth/logout')
      ) {
        clearStoredAuth();
      }
      return response;
    },
    async (error) => {
      const status = error?.response?.status;
      const config = error?.config;
      if (
        status === 401 &&
        config &&
        !config.__authRetried &&
        !config.skipAuthRefresh
      ) {
        try {
          const refreshed = await refreshAccessToken();
          if (refreshed?.access_token) {
            config.__authRetried = true;
            return instance.request(
              applyAuthHeader(config, refreshed.access_token),
            );
          }
        } catch (refreshError) {
          // 刷新失败：走原有 401 提示与跳转
        }
      }
      return Promise.reject(error);
    },
  );
}
