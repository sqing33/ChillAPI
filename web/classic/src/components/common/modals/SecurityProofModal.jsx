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

import React from 'react';
import {
  Button,
  Input,
  Modal,
  Radio,
  RadioGroup,
  Typography,
} from '@douyinfe/semi-ui';

const METHOD_LABELS = {
  password: '账号密码',
  '2fa': '两步验证码',
  passkey: 'Passkey',
  oauth: '第三方账号',
};

const METHOD_HINTS = {
  password: '输入账号密码以确认是本人操作',
  '2fa': '输入验证器 App 中的 6 位验证码或备用码',
  passkey: '点击确认后按提示完成 Passkey 验证',
  oauth: '在弹出的窗口中完成已绑定第三方账号的授权',
};

const SecurityProofModal = ({
  proofState,
  submitProof,
  cancelProof,
  selectProofMethod,
  setProofCode,
  setProofPassword,
  setProofProvider,
  t,
}) => {
  if (!proofState?.visible) return null;
  const {
    requirements,
    method,
    provider,
    code,
    password,
    error,
    loading,
    submitting,
  } = proofState;
  const oauthProviders = requirements?.oauth_providers || [];
  const availableMethods = (requirements?.methods || []).filter(
    (m) => m.available && (m.method !== 'oauth' || oauthProviders.length > 0),
  );

  const submitDisabled =
    loading ||
    !method ||
    (method === '2fa' && !code.trim()) ||
    (method === 'password' && !password) ||
    (method === 'oauth' && !provider);

  return (
    <Modal
      title={proofState.title || t('安全验证')}
      visible={proofState.visible}
      onCancel={cancelProof}
      closeOnEsc={false}
      maskClosable={false}
      footer={
        <div className='flex justify-end gap-2'>
          <Button onClick={cancelProof}>{t('取消')}</Button>
          <Button
            theme='solid'
            loading={submitting}
            disabled={submitDisabled}
            onClick={submitProof}
          >
            {t('确认')}
          </Button>
        </div>
      }
    >
      {loading ? (
        <div className='py-6 text-center text-sm text-gray-500'>
          {t('正在加载验证方式...')}
        </div>
      ) : (
        <div className='flex flex-col gap-3 py-1'>
          {availableMethods.length > 1 && (
            <RadioGroup
              type='button'
              value={method}
              onChange={(e) => selectProofMethod(e.target.value)}
            >
              {availableMethods.map((m) => (
                <Radio key={m.method} value={m.method}>
                  {t(METHOD_LABELS[m.method] || m.method)}
                </Radio>
              ))}
            </RadioGroup>
          )}
          <Typography.Text type='tertiary' size='small'>
            {t(METHOD_HINTS[method] || '请选择一种验证方式')}
          </Typography.Text>
          {method === 'password' && (
            <Input
              mode='password'
              placeholder={t('请输入账号密码')}
              value={password}
              onChange={setProofPassword}
              onKeyDown={(e) => {
                if (e.key === 'Enter') submitProof();
              }}
            />
          )}
          {method === '2fa' && (
            <Input
              placeholder={t('请输入 6 位验证码或备用码')}
              value={code}
              onChange={setProofCode}
              onKeyDown={(e) => {
                if (e.key === 'Enter') submitProof();
              }}
            />
          )}
          {method === 'oauth' && oauthProviders.length > 1 && (
            <RadioGroup
              value={provider}
              onChange={(e) => setProofProvider?.(e.target.value)}
            >
              {oauthProviders.map((item) => (
                <Radio key={item.slug} value={item.slug}>
                  {item.name || item.slug}
                </Radio>
              ))}
            </RadioGroup>
          )}
          {error && <Typography.Text type='danger'>{error}</Typography.Text>}
        </div>
      )}
    </Modal>
  );
};

export default SecurityProofModal;
