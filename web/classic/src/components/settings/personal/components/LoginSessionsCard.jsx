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

import React, { useCallback, useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Avatar,
  Button,
  Card,
  Modal,
  Spin,
  Tag,
  Typography,
} from '@douyinfe/semi-ui';
import { LogOut, RefreshCw, Smartphone } from 'lucide-react';
import {
  API,
  clearStoredAuth,
  showError,
  showSuccess,
  timestamp2string,
} from '../../../../helpers';
import { UserContext } from '../../../../context/User';

const parseSessionDevice = (userAgent) => {
  if (!userAgent) return { browser: '', system: '' };
  let browser = '';
  if (userAgent.includes('Edg/')) browser = 'Edge';
  else if (userAgent.includes('Chrome/')) browser = 'Chrome';
  else if (userAgent.includes('Firefox/')) browser = 'Firefox';
  else if (userAgent.includes('Safari/')) browser = 'Safari';

  let system = '';
  const maxTouchPoints =
    typeof navigator !== 'undefined' ? navigator.maxTouchPoints : 0;
  const isIPad =
    userAgent.includes('iPad') ||
    (userAgent.includes('Macintosh') && maxTouchPoints > 1);
  if (userAgent.includes('iPhone') || isIPad) system = 'iOS';
  else if (userAgent.includes('Android')) system = 'Android';
  else if (userAgent.includes('Windows')) system = 'Windows';
  else if (userAgent.includes('Mac OS')) system = 'macOS';
  else if (userAgent.includes('Linux')) system = 'Linux';
  return { browser, system };
};

const loginMethodLabel = (method, t) => {
  const normalized = (method || '').trim().toLowerCase();
  switch (normalized) {
    case 'password':
      return t('密码');
    case '2fa':
      return t('两步验证');
    case 'passkey':
      return t('通行密钥');
    case 'wechat':
      return t('微信');
    case 'telegram':
      return 'Telegram';
    case 'oauth':
      return 'OAuth';
    case '':
    case 'unknown':
      return t('未知');
    default:
      break;
  }
  if (!normalized.startsWith('oauth:')) return method;
  const provider = normalized.slice('oauth:'.length);
  const providerNames = {
    discord: 'Discord',
    github: 'GitHub',
    linuxdo: 'LinuxDO',
    oidc: 'OIDC',
  };
  return `OAuth · ${providerNames[provider] || provider}`;
};

const formatSessionTime = (timestamp) => {
  if (!timestamp) return '-';
  return timestamp2string(timestamp);
};

const LoginSessionsCard = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [, userDispatch] = useContext(UserContext);

  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [revokeTarget, setRevokeTarget] = useState(null);
  const [confirmOthers, setConfirmOthers] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [revokingOthers, setRevokingOthers] = useState(false);

  const loadSessions = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await API.get('/api/user/sessions', {
        skipErrorHandler: true,
      });
      const { success, message, data } = res.data || {};
      if (success) {
        setSessions(Array.isArray(data) ? data : []);
      } else {
        setLoadError(message || t('无法加载登录会话'));
      }
    } catch (error) {
      setLoadError(
        error?.response?.data?.message || t('无法加载登录会话'),
      );
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  const handleRevoke = async () => {
    if (!revokeTarget) return;
    setRevoking(true);
    try {
      const res = await API.delete(
        `/api/user/sessions/${encodeURIComponent(revokeTarget.sid)}`,
        { skipErrorHandler: true },
      );
      const { success, message, data } = res.data || {};
      if (!success) {
        showError(message || t('操作失败'));
        return;
      }
      const revokedCurrent = Boolean(revokeTarget.current || data?.current);
      setRevokeTarget(null);
      if (revokedCurrent) {
        clearStoredAuth();
        localStorage.removeItem('user');
        userDispatch({ type: 'logout' });
        showSuccess(t('已退出当前会话'));
        navigate('/login');
        return;
      }
      showSuccess(t('会话已撤销'));
      await loadSessions();
    } catch (error) {
      showError(error?.response?.data?.message || t('操作失败'));
    } finally {
      setRevoking(false);
    }
  };

  const handleRevokeOthers = async () => {
    setRevokingOthers(true);
    try {
      const res = await API.post(
        '/api/user/sessions/revoke-others',
        {},
        { skipErrorHandler: true },
      );
      const { success, message } = res.data || {};
      if (!success) {
        showError(message || t('操作失败'));
        return;
      }
      setConfirmOthers(false);
      showSuccess(t('已撤销其他会话'));
      await loadSessions();
    } catch (error) {
      showError(error?.response?.data?.message || t('操作失败'));
    } finally {
      setRevokingOthers(false);
    }
  };

  const describeDevice = (session) => {
    if (!session.user_agent) return t('未知设备');
    const { browser, system } = parseSessionDevice(session.user_agent);
    if (!browser && !system) return t('浏览器');
    if (!browser) return `${t('浏览器')} · ${system}`;
    if (!system) return browser;
    return `${browser} · ${system}`;
  };

  const hasOtherSessions = sessions.some((session) => !session.current);

  return (
    <>
      <Card className='!rounded-2xl shadow-sm border-0 w-full'>
        <div className='flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4'>
          <div className='flex items-center'>
            <Avatar size='small' color='blue' className='mr-3 shadow-md'>
              <Smartphone size={16} />
            </Avatar>
            <div>
              <Typography.Text className='text-lg font-medium'>
                {t('登录设备')}
              </Typography.Text>
              <div className='text-xs text-gray-600'>
                {t('查看并退出当前登录您账户的设备')}
              </div>
            </div>
          </div>
          <Button
            type='tertiary'
            size='small'
            icon={<LogOut size={14} />}
            disabled={!hasOtherSessions || loading || revokingOthers}
            onClick={() => setConfirmOthers(true)}
          >
            {t('撤销其他会话')}
          </Button>
        </div>

        {loading ? (
          <div className='flex justify-center py-6'>
            <Spin />
          </div>
        ) : loadError ? (
          <div className='flex flex-col items-center gap-2 py-6 text-sm text-gray-500'>
            <span>{loadError}</span>
            <Button
              type='tertiary'
              size='small'
              icon={<RefreshCw size={14} />}
              onClick={loadSessions}
            >
              {t('重试')}
            </Button>
          </div>
        ) : sessions.length === 0 ? (
          <div className='py-6 text-center text-sm text-gray-500'>
            {t('没有活跃的登录会话')}
          </div>
        ) : (
          <div className='flex flex-col divide-y divide-gray-100'>
            {sessions.map((session) => (
              <div
                key={session.sid}
                className='flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 py-3'
              >
                <div className='flex items-start min-w-0'>
                  <div className='w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center mr-3 flex-shrink-0'>
                    <Smartphone size={16} className='text-slate-600' />
                  </div>
                  <div className='min-w-0'>
                    <div className='flex flex-wrap items-center gap-2'>
                      <span className='font-medium text-sm'>
                        {describeDevice(session)}
                      </span>
                      {session.current && (
                        <Tag color='green' shape='circle' size='small'>
                          {t('当前设备')}
                        </Tag>
                      )}
                    </div>
                    <div className='mt-1 text-xs text-gray-500 break-all'>
                      IP: {session.ip || t('未知')} · {t('登录方式')}:{' '}
                      {loginMethodLabel(session.login_method, t)}
                    </div>
                    <div className='mt-0.5 text-xs text-gray-500'>
                      {t('最后活跃')}:{' '}
                      {formatSessionTime(session.last_active_at)} ·{' '}
                      {t('过期时间')}: {formatSessionTime(session.expires_at)}
                    </div>
                  </div>
                </div>
                <Button
                  type='tertiary'
                  size='small'
                  onClick={() => setRevokeTarget(session)}
                >
                  {session.current ? t('退出登录') : t('撤销')}
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal
        title={
          revokeTarget?.current
            ? t('确认退出当前设备')
            : t('确认撤销会话')
        }
        visible={Boolean(revokeTarget)}
        onOk={handleRevoke}
        onCancel={() => {
          if (!revoking) setRevokeTarget(null);
        }}
        okText={revokeTarget?.current ? t('退出登录') : t('撤销')}
        cancelText={t('取消')}
        okType='danger'
        confirmLoading={revoking}
      >
        <Typography.Paragraph>
          {t('此会话将立即失去访问权限，需要重新登录。')}
        </Typography.Paragraph>
      </Modal>

      <Modal
        title={t('确认退出其他会话')}
        visible={confirmOthers}
        onOk={handleRevokeOthers}
        onCancel={() => {
          if (!revokingOthers) setConfirmOthers(false);
        }}
        okText={t('撤销其他会话')}
        cancelText={t('取消')}
        okType='danger'
        confirmLoading={revokingOthers}
      >
        <Typography.Paragraph>
          {t('其他所有设备将立即失去访问权限，当前设备保持登录状态。')}
        </Typography.Paragraph>
      </Modal>
    </>
  );
};

export default LoginSessionsCard;
