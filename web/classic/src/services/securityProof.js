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

import { API, getOAuthState } from '../helpers';
import {
  prepareCredentialRequestOptions,
  buildAssertionResult,
  isPasskeySupported,
} from '../helpers/passkey';
import { buildPasswordFields } from '../helpers/passwordEncryption';

/**
 * 安全操作证明（security proof）服务。
 *
 * 新版契约：POST /api/verify 返回一次性 proof_token，
 * 业务请求通过 X-Security-Proof 请求头携带该令牌。
 * 受保护操作大多把被操作对象绑进 proof（context），
 * 因此这里每个方法都支持传入 context。
 */

export const secureProofHeaders = (proofToken) =>
  proofToken ? { 'X-Security-Proof': proofToken } : {};

const buildOperationFields = (scope, context) => ({
  scope,
  ...(context ? { context } : {}),
});

export const SecurityProofService = {
  /**
   * 获取某个操作范围内可用的验证方式
   * @returns {Promise<{scope, methods: [{method, available, reason}], oauth_providers, password_encryption_enabled}>}
   */
  async fetchRequirements(scope) {
    const res = await API.get('/api/verify/methods', { params: { scope } });
    if (!res.data?.success) {
      throw new Error(res.data?.message || '获取验证方式失败');
    }
    return res.data.data;
  },

  /**
   * 通过密码换取证明令牌
   */
  async verifyWithPassword(scope, password, context) {
    const passwordFields = await buildPasswordFields(API, password);
    const res = await API.post('/api/verify', {
      method: 'password',
      ...buildOperationFields(scope, context),
      ...passwordFields,
    });
    if (!res.data?.success) {
      throw new Error(res.data?.message || '验证失败');
    }
    return res.data.data?.proof_token;
  },

  /**
   * 通过两步验证码换取证明令牌
   */
  async verifyWith2FA(scope, code, context) {
    if (!code?.trim()) {
      throw new Error('请输入验证码或备用码');
    }
    const res = await API.post('/api/verify', {
      method: '2fa',
      ...buildOperationFields(scope, context),
      code: code.trim(),
    });
    if (!res.data?.success) {
      throw new Error(res.data?.message || '验证失败');
    }
    return res.data.data?.proof_token;
  },

  /**
   * 通过 Passkey 仪式换取证明令牌
   */
  async verifyWithPasskey(scope, context) {
    const beginResponse = await API.post('/api/user/passkey/verify/begin', {
      ...buildOperationFields(scope, context),
    });
    if (!beginResponse.data?.success) {
      throw new Error(beginResponse.data?.message || '开始验证失败');
    }
    const beginData = beginResponse.data.data || {};
    const publicKey = prepareCredentialRequestOptions(
      beginData.options || beginData,
    );
    const credential = await navigator.credentials.get({ publicKey });
    if (!credential) {
      throw new Error('Passkey 验证被取消');
    }
    const finishResponse = await API.post('/api/user/passkey/verify/finish', {
      flow_token: beginData.flow_token,
      credential: buildAssertionResult(credential),
    });
    if (!finishResponse.data?.success) {
      throw new Error(finishResponse.data?.message || '验证失败');
    }
    if (finishResponse.data.data?.proof_token) {
      return finishResponse.data.data.proof_token;
    }
    const verifyResponse = await API.post('/api/verify', {
      method: 'passkey',
      ...buildOperationFields(scope, context),
    });
    if (!verifyResponse.data?.success) {
      throw new Error(verifyResponse.data?.message || '验证失败');
    }
    return verifyResponse.data.data?.proof_token;
  },

  /**
   * 通过已绑定的第三方 OAuth 账号换取证明令牌。
   * 服务端在 intent=verify 的授权流里签发 proof，回调页通过 postMessage 回传。
   */
  async verifyWithOAuth(scope, context, provider) {
    const authorization = await getOAuthState(provider, { intent: 'verify' });
    if (!authorization) {
      throw new Error('无法发起第三方账号验证');
    }
    const state = authorization.state;
    const status = await API.get('/api/status').then((res) => res.data?.data);
    const authorizationUrl = buildProviderUrl(
      provider,
      state,
      status || {},
      authorization.authorizationUrl,
    );
    if (!authorizationUrl) {
      throw new Error('该第三方账号缺少可用的授权地址');
    }

    return new Promise((resolve, reject) => {
      const popup = window.open(
        authorizationUrl,
        'newapi-oauth-verify',
        'width=520,height=680',
      );
      if (!popup) {
        reject(new Error('弹窗被浏览器拦截，请允许弹窗后重试'));
        return;
      }
      let settled = false;
      const finish = (handler, payload) => {
        if (settled) return;
        settled = true;
        window.removeEventListener('message', onMessage);
        clearInterval(timer);
        handler(payload);
      };
      const onMessage = (event) => {
        if (event.origin !== window.location.origin) return;
        const payload = event.data;
        if (!payload || payload.type !== 'new-api-security-proof') return;
        if (!payload.ok) {
          finish(reject, new Error(payload.message || '第三方账号验证失败'));
          return;
        }
        if (!payload.proof?.proof_token) {
          finish(reject, new Error('验证未返回有效凭证'));
          return;
        }
        finish(resolve, payload.proof.proof_token);
      };
      window.addEventListener('message', onMessage);
      // 用户手动关闭弹窗时结束等待
      const timer = setInterval(() => {
        if (popup.closed) {
          finish(reject, new Error('已取消第三方账号验证'));
        }
      }, 500);
    });
  },

  async isPasskeyAvailable() {
    try {
      return await isPasskeySupported();
    } catch (e) {
      return false;
    }
  },
};

function buildProviderUrl(provider, state, status, fallbackUrl) {
  const origin = window.location.origin;
  switch (provider) {
    case 'github':
      return status.github_client_id
        ? `https://github.com/login/oauth/authorize?client_id=${status.github_client_id}&state=${state}&scope=user:email`
        : '';
    case 'discord': {
      if (!status.discord_client_id) return '';
      const url = new URL('https://discord.com/oauth2/authorize');
      url.searchParams.set('client_id', status.discord_client_id);
      url.searchParams.set('redirect_uri', `${origin}/oauth/discord`);
      url.searchParams.set('response_type', 'code');
      url.searchParams.set('scope', 'identify+openid');
      url.searchParams.set('state', state);
      return url.toString();
    }
    case 'oidc': {
      if (!status.oidc_authorization_endpoint || !status.oidc_client_id)
        return '';
      const url = new URL(status.oidc_authorization_endpoint);
      url.searchParams.set('client_id', status.oidc_client_id);
      url.searchParams.set('redirect_uri', `${origin}/oauth/oidc`);
      url.searchParams.set('response_type', 'code');
      url.searchParams.set('scope', 'openid profile email');
      url.searchParams.set('state', state);
      return url.toString();
    }
    case 'linuxdo':
      return status.linuxdo_client_id
        ? `https://connect.linux.do/oauth2/authorize?response_type=code&client_id=${status.linuxdo_client_id}&state=${state}`
        : '';
    case 'telegram':
      return fallbackUrl || '';
    default: {
      const custom = (status.custom_oauth_providers || []).find(
        (item) => item.slug === provider,
      );
      if (!custom) return '';
      const url = new URL(custom.authorization_endpoint);
      url.searchParams.set('client_id', custom.client_id);
      url.searchParams.set('redirect_uri', `${origin}/oauth/${provider}`);
      url.searchParams.set('response_type', 'code');
      url.searchParams.set('state', state);
      if (custom.scopes) url.searchParams.set('scope', custom.scopes);
      return url.toString();
    }
  }
}
