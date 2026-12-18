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

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, Card, Spin, Tag, Typography } from '@douyinfe/semi-ui';
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Circle,
  Copy,
  CreditCard,
  FileText,
  KeyRound,
  ListChecks,
  RadioTower,
  ShieldCheck,
  Terminal,
  Timer,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  API,
  copy,
  fetchTokenKey,
  showError,
  showSuccess,
} from '../../helpers';

const { Text } = Typography;

const SETUP_GUIDE_VISIBILITY_STORAGE_KEY =
  'dashboard_overview_setup_guide_expanded';
const SETUP_GUIDE_DISMISSED_STORAGE_KEY =
  'dashboard_overview_setup_guide_dismissed';

const getSavedExpanded = () => {
  try {
    const saved = localStorage.getItem(SETUP_GUIDE_VISIBILITY_STORAGE_KEY);
    if (saved === 'expanded') return true;
    if (saved === 'collapsed') return false;
  } catch (e) {
    // localStorage 不可用时按默认逻辑展示
  }
  return null;
};

const saveExpanded = (expanded) => {
  try {
    localStorage.setItem(
      SETUP_GUIDE_VISIBILITY_STORAGE_KEY,
      expanded ? 'expanded' : 'collapsed',
    );
  } catch (e) {
    // localStorage 不可用时忽略
  }
};

const getSavedDismissed = () => {
  try {
    return localStorage.getItem(SETUP_GUIDE_DISMISSED_STORAGE_KEY) === '1';
  } catch (e) {
    return false;
  }
};

const saveDismissed = () => {
  try {
    localStorage.setItem(SETUP_GUIDE_DISMISSED_STORAGE_KEY, '1');
  } catch (e) {
    // localStorage 不可用时仅在本次会话隐藏
  }
};

const normalizeEndpoint = (sourceUrl) => {
  const origin =
    typeof window !== 'undefined' ? window.location.origin : '';
  const fallback = `${origin}/v1/chat/completions`;
  const trimmed = (sourceUrl || '').trim();
  if (!trimmed) return fallback;
  const withoutTrailingSlash = trimmed.replace(/\/+$/, '');
  if (withoutTrailingSlash.endsWith('/v1/chat/completions')) {
    return withoutTrailingSlash;
  }
  if (withoutTrailingSlash.endsWith('/v1')) {
    return `${withoutTrailingSlash}/chat/completions`;
  }
  return `${withoutTrailingSlash}/v1/chat/completions`;
};

const formatDisplayKey = (key) => {
  if (!key) return 'sk-...';
  if (key.length <= 14) return key;
  return `${key.slice(0, 7)}...${key.slice(-4)}`;
};

const buildCurlCommand = ({ endpoint, apiKey, model }) =>
  [
    `curl ${endpoint} \\`,
    '  -H "Content-Type: application/json" \\',
    `  -H "Authorization: Bearer ${apiKey}" \\`,
    `  -d '{"model":"${model}","messages":[{"role":"user","content":"Say hello in one sentence."}]}'`,
  ].join('\n');

const SetupGuide = ({ userState, isAdminUser, apiInfoData, t }) => {
  const navigate = useNavigate();
  const [tokens, setTokens] = useState(null);
  const [models, setModels] = useState([]);
  const [copying, setCopying] = useState(false);
  const [manualExpanded, setManualExpanded] = useState(() =>
    getSavedExpanded(),
  );
  const [dismissed, setDismissed] = useState(() => getSavedDismissed());

  const userId = userState?.user?.id;

  useEffect(() => {
    if (!userId) return undefined;
    let cancelled = false;
    const load = async () => {
      try {
        const res = await API.get('/api/token/?p=1&size=10', {
          skipErrorHandler: true,
        });
        const { success, data } = res.data || {};
        if (!cancelled && success) {
          const items = Array.isArray(data) ? data : data?.items || [];
          setTokens(items);
        }
      } catch (e) {
        if (!cancelled) setTokens([]);
      }
      try {
        const res = await API.get('/api/user/models', {
          skipErrorHandler: true,
        });
        const { success, data } = res.data || {};
        if (!cancelled && success && Array.isArray(data)) {
          setModels(data);
        }
      } catch (e) {
        // 模型列表获取失败时使用默认示例模型
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const preferredKey = useMemo(() => {
    if (!tokens || tokens.length === 0) return null;
    return tokens.find((item) => item.status === 1) || tokens[0];
  }, [tokens]);

  const requestCount = Number(userState?.user?.request_count ?? 0);
  const remainQuota = Number(userState?.user?.quota ?? 0);
  const usedQuota = Number(userState?.user?.used_quota ?? 0);

  const startSteps = useMemo(
    () => [
      {
        title: t('创建 API Key'),
        description: t('为你的应用或服务创建一个密钥'),
        to: '/token',
        icon: KeyRound,
        completed: Boolean(preferredKey),
      },
      {
        title: t('充值'),
        description: t('在生产流量前保持足够余额'),
        to: '/topup',
        icon: CreditCard,
        completed: remainQuota > 0 || usedQuota > 0,
      },
      {
        title: t('发送请求'),
        description: t('通过演练场或你的客户端验证接口'),
        to: '/playground',
        icon: Terminal,
        completed: requestCount > 0,
      },
    ],
    [preferredKey, remainQuota, requestCount, usedQuota, t],
  );

  const quickActions = useMemo(
    () => [
      {
        title: t('令牌'),
        description: t('为你的应用或服务创建一个密钥'),
        to: '/token',
        icon: KeyRound,
      },
      {
        title: t('渠道'),
        description: t('配置上游供应商与路由'),
        to: '/channel',
        icon: RadioTower,
        adminOnly: true,
      },
      {
        title: t('使用日志'),
        description: t('查看请求、错误与计费明细'),
        to: '/log',
        icon: FileText,
      },
      {
        title: t('定价'),
        description: t('在扩大流量前了解模型价格'),
        to: '/pricing',
        icon: BookOpen,
      },
    ],
    [t],
  );

  const visibleQuickActions = useMemo(
    () =>
      quickActions.filter((action) => !action.adminOnly || isAdminUser),
    [isAdminUser, quickActions],
  );

  const endpoint = useMemo(
    () => normalizeEndpoint(apiInfoData?.[0]?.url),
    [apiInfoData],
  );
  const model = models[0] || 'gpt-4o-mini';
  const keyName = preferredKey?.name || t('暂无 API 密钥');
  const ready = Boolean(preferredKey?.id && model);
  const displayKey = preferredKey?.key
    ? formatDisplayKey(`sk-${preferredKey.key}`)
    : 'sk-...';
  const previewCurl = buildCurlCommand({
    endpoint,
    apiKey: displayKey,
    model,
  });
  const previewLines = previewCurl.split('\n');

  const signals = useMemo(
    () => [
      {
        label: t('接口状态'),
        value:
          apiInfoData?.length > 0 ? t('在线') : t('当前域名'),
        icon: RadioTower,
      },
      {
        label: t('鉴权配置'),
        value: preferredKey ? t('已配置') : t('需要 API 密钥'),
        icon: ShieldCheck,
      },
      {
        label: t('当前模型'),
        value: model || t('加载中'),
        icon: Timer,
      },
    ],
    [apiInfoData, model, preferredKey, t],
  );

  const completedStepCount = startSteps.filter(
    (step) => step.completed,
  ).length;
  const setupComplete = completedStepCount === startSteps.length;
  const setupStatusReady = tokens !== null && Boolean(userState?.user);
  const expanded =
    manualExpanded ?? (setupStatusReady && !setupComplete);

  const handleToggle = useCallback(() => {
    const next = !expanded;
    setManualExpanded(next);
    saveExpanded(next);
  }, [expanded]);

  const handleDismiss = useCallback(() => {
    saveDismissed();
    setDismissed(true);
  }, []);

  const handleCopyRequest = async () => {
    if (!preferredKey?.id || copying) return;
    setCopying(true);
    try {
      const key = await fetchTokenKey(preferredKey.id);
      if (!key) {
        showError(t('复制失败'));
        return;
      }
      const realCurl = buildCurlCommand({
        endpoint,
        apiKey: `sk-${key}`,
        model,
      });
      if (await copy(realCurl)) {
        showSuccess(t('已复制到剪贴板'));
      } else {
        showError(t('复制失败'));
      }
    } catch (error) {
      showError(error?.message || t('复制失败'));
    } finally {
      setCopying(false);
    }
  };

  if (dismissed) {
    return null;
  }

  if (!expanded) {
    return (
      <div className='mb-4'>
        <Card className='shadow-sm !rounded-2xl' bodyStyle={{ padding: 14 }}>
          <div className='flex flex-wrap items-center justify-between gap-3'>
            <div className='flex min-w-0 items-center gap-3'>
              <span
                className='flex w-9 h-9 shrink-0 items-center justify-center rounded-xl border'
                style={{
                  borderColor: 'var(--semi-color-border)',
                  background: 'var(--semi-color-fill-0)',
                }}
              >
                <Check
                  size={16}
                  style={{ color: 'var(--semi-color-success)' }}
                />
              </span>
              <div className='min-w-0'>
                <div className='flex items-center gap-2 flex-wrap'>
                  <Text strong className='text-sm'>
                    {t('设置引导')}
                  </Text>
                  <Tag color='white' shape='circle' size='small'>
                    {t('设置进度：{{completed}}/{{total}}', {
                      completed: completedStepCount,
                      total: startSteps.length,
                    })}
                  </Tag>
                </div>
                <div className='text-xs semi-text-tertiary truncate'>
                  {setupComplete
                    ? t('已完成基础配置，可随时展开查看')
                    : t('设置引导已收起，可随时展开')}
                </div>
              </div>
            </div>
            <div className='flex flex-wrap items-center gap-2'>
              {visibleQuickActions.map((action) => {
                const Icon = action.icon;
                return (
                  <Button
                    key={action.title}
                    size='small'
                    theme='outline'
                    type='tertiary'
                    onClick={() => navigate(action.to)}
                  >
                    <Icon size={14} className='mr-1' />
                    {action.title}
                  </Button>
                );
              })}
              <Button
                size='small'
                theme='outline'
                type='primary'
                onClick={handleToggle}
              >
                <ChevronDown size={14} className='mr-1' />
                {t('展开设置引导')}
              </Button>
              <Button
                size='small'
                theme='borderless'
                type='tertiary'
                icon={<X size={14} />}
                aria-label={t('关闭设置引导')}
                title={t('关闭设置引导')}
                onClick={handleDismiss}
              />
            </div>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className='mb-4'>
      <div className='grid grid-cols-1 xl:grid-cols-3 gap-4'>
        <Card
          className='shadow-sm !rounded-2xl xl:col-span-2'
          bodyStyle={{ padding: 20 }}
        >
          <div className='flex flex-wrap items-start justify-between gap-3'>
            <div className='flex flex-col gap-1 max-w-2xl'>
              <div className='flex items-center gap-1.5 text-xs semi-text-tertiary font-medium'>
                <ListChecks size={14} />
                {t('快速开始')}
              </div>
              <div className='text-xl font-semibold'>
                {t('几分钟内接入你的 API 网关')}
              </div>
              <div className='text-sm semi-text-tertiary'>
                {t('集中管理密钥、余额、路由与服务健康。')}
              </div>
            </div>
            <div className='flex flex-wrap items-center gap-2'>
              <Button size='small' theme='outline' type='tertiary' onClick={handleToggle}>
                <ChevronUp size={14} className='mr-1' />
                {t('收起设置引导')}
              </Button>
              <Button
                size='small'
                theme='borderless'
                type='tertiary'
                icon={<X size={14} />}
                aria-label={t('关闭设置引导')}
                title={t('关闭设置引导')}
                onClick={handleDismiss}
              />
              <Button
                size='small'
                theme='solid'
                type='primary'
                onClick={() => navigate('/token')}
              >
                <KeyRound size={14} className='mr-1' />
                {t('创建 API Key')}
              </Button>
            </div>
          </div>

          <div className='grid grid-cols-1 lg:grid-cols-5 gap-4 mt-4'>
            <div className='lg:col-span-3'>
              <ol className='list-none m-0 p-0 rounded-2xl border p-2 space-y-1.5'
                style={{
                  borderColor: 'var(--semi-color-border)',
                  background: 'var(--semi-color-fill-0)',
                }}
              >
                {startSteps.map((step, index) => {
                  const Icon = step.icon;
                  const StatusIcon = step.completed ? Check : Circle;
                  return (
                    <li key={step.title}>
                      <button
                        type='button'
                        className='w-full flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left cursor-pointer transition-opacity hover:opacity-90'
                        style={{
                          borderColor: 'var(--semi-color-border)',
                          background: 'var(--semi-color-bg-1)',
                        }}
                        onClick={() => navigate(step.to)}
                      >
                        <span className='flex min-w-0 items-center gap-2.5'>
                          <span
                            className='flex w-8 h-8 shrink-0 items-center justify-center rounded-lg border'
                            style={{
                              borderColor: step.completed
                                ? 'var(--semi-color-success)'
                                : 'var(--semi-color-border)',
                              color: step.completed
                                ? 'var(--semi-color-success)'
                                : 'var(--semi-color-text-2)',
                              background: step.completed
                                ? 'var(--semi-color-success-light-default)'
                                : 'transparent',
                            }}
                          >
                            <StatusIcon size={15} />
                          </span>
                          <span
                            className='flex w-7 h-7 shrink-0 items-center justify-center rounded-lg'
                            style={{ background: 'var(--semi-color-fill-1)' }}
                          >
                            <Icon size={14} />
                          </span>
                          <span className='flex min-w-0 flex-col'>
                            <span className='flex items-center gap-1.5 text-sm font-medium'>
                              <span className='font-mono text-xs semi-text-tertiary'>
                                {index + 1}.
                              </span>
                              <span className='truncate'>{step.title}</span>
                            </span>
                            <span className='text-xs semi-text-tertiary truncate'>
                              {step.description}
                            </span>
                          </span>
                        </span>
                        <ArrowRight
                          size={16}
                          className='shrink-0 semi-text-tertiary'
                        />
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>

            <div className='lg:col-span-2'>
              <div
                className='rounded-2xl border p-3 h-full flex flex-col'
                style={{
                  borderColor: 'var(--semi-color-border)',
                  background: 'var(--semi-color-bg-1)',
                }}
              >
                <div
                  className='flex items-center justify-between gap-2 pb-2 border-b'
                  style={{ borderColor: 'var(--semi-color-border)' }}
                >
                  <div className='flex min-w-0 items-center gap-2'>
                    <span
                      className='flex w-7 h-7 shrink-0 items-center justify-center rounded-lg'
                      style={{
                        background: 'var(--semi-color-primary-light-default)',
                        color: 'var(--semi-color-primary)',
                      }}
                    >
                      <Terminal size={14} />
                    </span>
                    <div className='min-w-0'>
                      <div className='text-sm font-medium truncate'>
                        {t('第一个 API 请求')}
                      </div>
                      <div className='text-xs semi-text-tertiary truncate'>
                        {ready
                          ? keyName
                          : t('创建 API 密钥后即可复制可运行的请求')}
                      </div>
                    </div>
                  </div>
                  {ready ? (
                    <Button
                      size='small'
                      theme='outline'
                      type='tertiary'
                      disabled={copying}
                      onClick={handleCopyRequest}
                    >
                      {copying ? (
                        <Spin size='small' />
                      ) : (
                        <Copy size={14} className='mr-1' />
                      )}
                      {copying ? t('复制中') : t('复制')}
                    </Button>
                  ) : (
                    <Button
                      size='small'
                      theme='outline'
                      type='primary'
                      onClick={() => navigate('/token')}
                    >
                      {t('创建 API Key')}
                    </Button>
                  )}
                </div>

                <div
                  className='my-3 rounded-xl p-3 font-mono text-xs overflow-x-auto'
                  style={{ background: 'var(--semi-color-fill-0)' }}
                >
                  <div className='flex items-center gap-1.5 mb-2'>
                    <span className='w-2 h-2 rounded-full bg-red-400' />
                    <span className='w-2 h-2 rounded-full bg-yellow-400' />
                    <span className='w-2 h-2 rounded-full bg-green-400' />
                  </div>
                  <div className='flex flex-col gap-1'>
                    {previewLines.map((line, idx) => (
                      <code
                        key={idx}
                        className='semi-text-secondary whitespace-pre'
                        title={line}
                      >
                        {line}
                      </code>
                    ))}
                  </div>
                </div>

                <div className='grid gap-2'>
                  {signals.map((signal) => {
                    const Icon = signal.icon;
                    return (
                      <div
                        key={signal.label}
                        className='flex items-center justify-between gap-2 rounded-xl px-3 py-2'
                        style={{ background: 'var(--semi-color-fill-0)' }}
                      >
                        <span className='flex min-w-0 items-center gap-2'>
                          <Icon size={13} className='shrink-0 semi-text-tertiary' />
                          <span className='truncate text-xs font-medium'>
                            {signal.label}
                          </span>
                        </span>
                        <span className='shrink-0 text-xs semi-text-tertiary truncate max-w-[55%]'>
                          {signal.value}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </Card>

        <Card
          className='shadow-sm !rounded-2xl'
          bodyStyle={{ padding: 20 }}
        >
          <div className='flex flex-col gap-1 mb-3'>
            <div className='text-xs semi-text-tertiary font-medium'>
              {t('推荐操作')}
            </div>
            <div className='text-base font-semibold'>
              {t('保持平台随时可用')}
            </div>
          </div>
          <div className='flex flex-col gap-2'>
            {visibleQuickActions.map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.title}
                  type='button'
                  className='w-full flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left cursor-pointer transition-opacity hover:opacity-90'
                  style={{
                    borderColor: 'var(--semi-color-border)',
                    background: 'var(--semi-color-bg-1)',
                  }}
                  onClick={() => navigate(action.to)}
                >
                  <span
                    className='flex w-8 h-8 shrink-0 items-center justify-center rounded-lg'
                    style={{ background: 'var(--semi-color-fill-1)' }}
                  >
                    <Icon size={15} />
                  </span>
                  <span className='flex min-w-0 flex-1 flex-col'>
                    <span className='truncate text-sm font-medium'>
                      {action.title}
                    </span>
                    <span className='text-xs semi-text-tertiary truncate'>
                      {action.description}
                    </span>
                  </span>
                  <ArrowRight
                    size={15}
                    className='shrink-0 semi-text-tertiary'
                  />
                </button>
              );
            })}
          </div>
        </Card>
      </div>
    </div>
  );
};

export default SetupGuide;
