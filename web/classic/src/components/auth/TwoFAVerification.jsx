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
import { API, showError, showInfo, showSuccess } from '../../helpers';
import {
  prepareCredentialRequestOptions,
  buildAssertionResult,
} from '../../helpers/passkey';
import {
  Button,
  Card,
  Divider,
  Form,
  Input,
  Modal,
  Typography,
} from '@douyinfe/semi-ui';
import React, { useEffect, useMemo, useState } from 'react';

const { Title, Text, Paragraph } = Typography;

const METHOD_LABELS = {
  '2fa': '两步验证码',
  passkey: 'Passkey',
};

/**
 * 登录验证（新契约）。
 *
 * 登录主认证成功后后端返回 challenge：
 *   { require_verification, flow_token, expires_at, methods: [{ method, available }] }
 * 验证方式只有 2fa / passkey，验证时统一提交 /api/user/login/verify，
 * 并带上 flow_token；旧的 /api/user/login/2fa 不再使用。
 */
const TwoFAVerification = ({
  challenge,
  onSuccess,
  onBack,
  isModal = false,
}) => {
  const [loading, setLoading] = useState(false);
  const [useBackupCode, setUseBackupCode] = useState(false);
  const [verificationCode, setVerificationCode] = useState('');

  const availableMethods = useMemo(
    () => (challenge?.methods || []).filter((item) => item.available),
    [challenge],
  );

  const defaultMethod = useMemo(() => {
    if (availableMethods.some((item) => item.method === '2fa')) return '2fa';
    return availableMethods[0]?.method || '';
  }, [availableMethods]);

  const [method, setMethod] = useState(defaultMethod);

  useEffect(() => {
    setMethod(defaultMethod);
  }, [defaultMethod]);

  const isExpired = () => {
    if (!challenge?.expires_at) return false;
    return challenge.expires_at * 1000 <= Date.now();
  };

  const handleExpired = () => {
    Modal.warning({
      title: '验证已过期',
      content: '本次登录验证已过期，请返回重新登录。',
      centered: true,
      onOk: onBack,
    });
  };

  const submit2FA = async () => {
    if (!verificationCode) {
      showError('请输入验证码');
      return;
    }
    if (useBackupCode && verificationCode.length !== 8) {
      showError('备用码必须是8位');
      return;
    } else if (!useBackupCode && !/^\d{6}$/.test(verificationCode)) {
      showError('验证码必须是6位数字');
      return;
    }
    if (isExpired()) {
      handleExpired();
      return;
    }

    setLoading(true);
    try {
      const res = await API.post('/api/user/login/verify', {
        flow_token: challenge.flow_token,
        method: '2fa',
        code: verificationCode,
      });
      if (res.data.success) {
        onSuccess?.(res.data.data);
      } else {
        showError(res.data.message);
      }
    } catch (error) {
      showError('验证失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  const submitPasskey = async () => {
    if (isExpired()) {
      handleExpired();
      return;
    }
    if (!window.PublicKeyCredential) {
      showInfo('当前浏览器不支持 Passkey');
      return;
    }

    setLoading(true);
    try {
      const beginRes = await API.post('/api/user/login/passkey/begin', {
        flow_token: challenge.flow_token,
      });
      if (!beginRes.data.success) {
        showError(beginRes.data.message || '无法发起 Passkey 验证');
        return;
      }
      const beginData = beginRes.data.data || {};
      const publicKeyOptions = prepareCredentialRequestOptions(
        beginData.options || beginData.publicKey || beginData,
      );
      const assertion = await navigator.credentials.get({
        publicKey: publicKeyOptions,
      });
      const credential = buildAssertionResult(assertion);
      if (!credential) {
        showError('Passkey 验证失败，请重试');
        return;
      }
      const finishRes = await API.post('/api/user/login/passkey/finish', {
        flow_token: challenge.flow_token,
        passkey_flow_token: beginData.flow_token,
        credential,
      });
      if (finishRes.data.success) {
        onSuccess?.(finishRes.data.data);
      } else {
        showError(finishRes.data.message || 'Passkey 验证失败，请重试');
      }
    } catch (error) {
      if (error?.name === 'AbortError' || error?.name === 'NotAllowedError') {
        showInfo('已取消 Passkey 验证');
      } else {
        showError('Passkey 验证失败，请重试');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e?.preventDefault?.();
    if (method === 'passkey') {
      submitPasskey();
      return;
    }
    submit2FA();
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter') {
      submit2FA();
    }
  };

  const describeMethod = () => {
    if (method === 'passkey') {
      return '点击下方按钮后按系统提示完成 Passkey 验证';
    }
    return '请输入认证器应用显示的验证码完成登录';
  };

  const renderMethods = () => {
    if (availableMethods.length <= 1) return null;
    return (
      <div style={{ marginBottom: 16, display: 'flex', gap: 8 }}>
        {availableMethods.map((item) => (
          <Button
            key={item.method}
            theme={method === item.method ? 'solid' : 'borderless'}
            type={method === item.method ? 'primary' : 'tertiary'}
            onClick={() => {
              setMethod(item.method);
              setVerificationCode('');
            }}
          >
            {METHOD_LABELS[item.method] || item.method}
          </Button>
        ))}
      </div>
    );
  };

  const renderCodeForm = () => (
    <Form onSubmit={handleSubmit}>
      <Form.Input
        field='code'
        label={useBackupCode ? '备用码' : '验证码'}
        placeholder={useBackupCode ? '请输入8位备用码' : '请输入6位验证码'}
        value={verificationCode}
        onChange={setVerificationCode}
        onKeyPress={handleKeyPress}
        size='large'
        style={{ marginBottom: 16 }}
        autoFocus
      />

      <Button
        htmlType='submit'
        type='primary'
        loading={loading}
        block
        size='large'
        style={{ marginBottom: 16 }}
      >
        验证并登录
      </Button>
    </Form>
  );

  const renderPasskeyForm = () => (
    <div>
      <Button
        type='primary'
        loading={loading}
        block
        size='large'
        style={{ marginBottom: 16 }}
        onClick={submitPasskey}
      >
        使用 Passkey 验证
      </Button>
    </div>
  );

  const body = (
    <>
      <Paragraph className='text-gray-600 dark:text-gray-300'>
        {describeMethod()}
      </Paragraph>

      {renderMethods()}

      {method === 'passkey' ? renderPasskeyForm() : renderCodeForm()}

      <Divider />

      <div style={{ textAlign: 'center' }}>
        {method !== 'passkey' && (
          <Button
            theme='borderless'
            type='tertiary'
            onClick={() => {
              setUseBackupCode(!useBackupCode);
              setVerificationCode('');
            }}
            style={{ marginRight: 16, color: '#1890ff', padding: 0 }}
          >
            {useBackupCode ? '使用认证器验证码' : '使用备用码'}
          </Button>
        )}

        {onBack && (
          <Button
            theme='borderless'
            type='tertiary'
            onClick={onBack}
            style={{ color: '#1890ff', padding: 0 }}
          >
            返回登录
          </Button>
        )}
      </div>

      {method !== 'passkey' && (
        <div
          style={{
            marginTop: 16,
            padding: 12,
            background: '#f6f8fa',
            borderRadius: 6,
          }}
        >
          <Text size='small' type='secondary'>
            <strong>提示：</strong>
            <br />
            • 验证码每30秒更新一次
            <br />
            • 如果无法获取验证码，请使用备用码
            <br />• 每个备用码只能使用一次
          </Text>
        </div>
      )}
    </>
  );

  if (isModal) {
    return <div className='space-y-4'>{body}</div>;
  }

  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        minHeight: '60vh',
      }}
    >
      <Card style={{ width: 400, padding: 24 }}>
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <Title heading={3}>登录验证</Title>
        </div>
        {body}
      </Card>
    </div>
  );
};

export default TwoFAVerification;
