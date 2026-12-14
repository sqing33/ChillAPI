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
import {
  Button,
  Descriptions,
  Modal,
  Spin,
  Switch,
  Tag,
  Typography,
} from '@douyinfe/semi-ui';
import { useTranslation } from 'react-i18next';
import { API, showError } from '../../../../helpers';

const metricValue = (metrics, name, labels = {}, mode = 'sum') => {
  const values = (metrics || [])
    .filter(
      (metric) =>
        metric.name === name &&
        Object.entries(labels).every(
          ([key, value]) => metric.labels?.[key] === value,
        ),
    )
    .map((metric) => metric.value);
  if (!values.length || values.some((value) => !Number.isFinite(value) || value < 0))
    return undefined;
  if (mode === 'max') return Math.max(...values);
  return values.reduce((sum, value) => sum + value, 0);
};

const metricRatio = (num, den) => {
  if (num === undefined || den === undefined || den <= 0) return undefined;
  return num / den;
};

const metricMean = (metrics, name) =>
  metricRatio(
    metricValue(metrics, `${name}_sum`),
    metricValue(metrics, `${name}_count`),
  );

const formatMetric = (value, unit) => {
  if (value === undefined || value === null || Number.isNaN(value))
    return '—';
  if (unit === 'percent') return `${(value * 100).toFixed(2)}%`;
  if (unit === 'seconds') return `${value.toFixed(3)} s`;
  return Number(value).toLocaleString(undefined, {
    maximumFractionDigits: 2,
  });
};

const InferenceStatusModal = ({ visible, channel, onCancel }) => {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);
  const [snapshot, setSnapshot] = useState(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const provider = Number(channel?.type) === 63 ? 'sglang' : 'vllm';
  const isSGLang = provider === 'sglang';

  const loadStatus = useCallback(async () => {
    if (!channel?.id) return;
    try {
      setLoading(true);
      const res = await API.get(`/api/channel/${channel.id}/${provider}/status`, {
        skipErrorHandler: true,
      });
      if (res?.data?.success) {
        setSnapshot(res.data.data || null);
      } else {
        showError(res?.data?.message || t('加载推理状态失败'));
      }
    } catch (error) {
      showError(
        t('加载推理状态失败: ') +
          (error?.response?.data?.message || error?.message || error),
      );
    } finally {
      setLoading(false);
    }
  }, [channel?.id, provider, t]);

  useEffect(() => {
    if (!visible || !channel?.id) return;
    setSnapshot(null);
    loadStatus();
  }, [visible, channel?.id, loadStatus]);

  useEffect(() => {
    if (!visible || !autoRefresh) return undefined;
    const timer = setInterval(loadStatus, 5000);
    return () => clearInterval(timer);
  }, [visible, autoRefresh, loadStatus]);

  const metrics = snapshot?.metrics || [];
  const groups = useMemo(
    () => [
      {
        title: t('当前负载'),
        rows: [
          {
            label: t('运行中请求'),
            value: metricValue(
              metrics,
              isSGLang ? 'sglang:num_running_reqs' : 'vllm:num_requests_running',
            ),
          },
          {
            label: t('等待中请求'),
            value: metricValue(
              metrics,
              isSGLang ? 'sglang:num_queue_reqs' : 'vllm:num_requests_waiting',
            ),
          },
          {
            label: isSGLang ? t('Token 池峰值占用') : t('KV Cache 峰值占用'),
            value: isSGLang
              ? metricValue(metrics, 'sglang:token_usage', {}, 'max')
              : (metricValue(metrics, 'vllm:kv_cache_usage_perc', {}, 'max') ??
                metricValue(metrics, 'vllm:gpu_cache_usage_perc', {}, 'max')),
            unit: 'percent',
          },
        ],
      },
      {
        title: t('累计使用'),
        rows: [
          {
            label: isSGLang ? t('已处理请求') : t('已完成请求'),
            value: metricValue(
              metrics,
              isSGLang
                ? 'sglang:num_requests_total'
                : 'vllm:request_success_total',
            ),
          },
          {
            label: t('输入 Token'),
            value: metricValue(
              metrics,
              `${provider}:prompt_tokens_total`,
            ),
          },
          {
            label: t('输出 Token'),
            value: metricValue(
              metrics,
              `${provider}:generation_tokens_total`,
            ),
          },
          {
            label: t('平均首字耗时'),
            value: metricMean(
              metrics,
              `${provider}:time_to_first_token_seconds`,
            ),
            unit: 'seconds',
          },
          {
            label: t('平均请求耗时'),
            value: metricMean(
              metrics,
              `${provider}:e2e_request_latency_seconds`,
            ),
            unit: 'seconds',
          },
        ],
      },
    ],
    [metrics, provider, isSGLang, t],
  );

  const endpoints = Object.entries(snapshot?.endpoints || {});

  return (
    <Modal
      title={`${isSGLang ? 'SGLang' : 'vLLM'} ${t('推理状态')}${channel?.name ? ` - ${channel.name}` : ''}`}
      visible={visible}
      onCancel={onCancel}
      footer={
        <div className='flex justify-end gap-2'>
          <Button onClick={loadStatus} loading={loading}>
            {t('刷新')}
          </Button>
          <Button theme='solid' onClick={onCancel}>
            {t('关闭')}
          </Button>
        </div>
      }
      width={720}
    >
      <Spin spinning={loading && !snapshot}>
        <div className='flex flex-col gap-4'>
          <div className='flex items-center gap-2'>
            <Switch
              checked={autoRefresh}
              onChange={setAutoRefresh}
              size='small'
            />
            <span className='text-sm'>{t('每 5 秒自动刷新')}</span>
            {snapshot?.sampled_at ? (
              <Typography.Text type='tertiary' size='small'>
                {t('采样时间')}:{' '}
                {new Date(snapshot.sampled_at * 1000).toLocaleString()}
              </Typography.Text>
            ) : null}
          </div>

          {snapshot?.version ? (
            <Descriptions
              size='small'
              data={[
                { key: t('版本'), value: snapshot.version },
                {
                  key: t('模型数量'),
                  value: String((snapshot.models || []).length),
                },
              ]}
            />
          ) : null}

          {snapshot?.models?.length ? (
            <div className='flex flex-wrap gap-1'>
              {(snapshot.models || []).map((model) => (
                <Tag key={model.id} size='small'>
                  {model.id}
                  {model.max_model_len ? ` (${model.max_model_len})` : ''}
                </Tag>
              ))}
            </div>
          ) : null}

          {endpoints.length > 0 && (
            <div>
              <div className='mb-1 text-sm font-medium'>{t('端点探测')}</div>
              <div className='flex flex-wrap gap-2'>
                {endpoints.map(([path, info]) => (
                  <Tag
                    key={path}
                    color={info.status === 200 ? 'green' : 'red'}
                    size='small'
                  >
                    {path}: {info.status}
                    {info.error ? ` - ${info.error}` : ''}
                  </Tag>
                ))}
              </div>
            </div>
          )}

          {groups.map((group) => (
            <div key={group.title}>
              <div className='mb-1 text-sm font-medium'>{group.title}</div>
              <Descriptions
                size='small'
                data={group.rows.map((row) => ({
                  key: row.label,
                  value: formatMetric(row.value, row.unit),
                }))}
              />
            </div>
          ))}

          {snapshot?.raw_metrics ? (
            <details>
              <summary className='cursor-pointer text-sm text-gray-500'>
                {t('原始指标')}
              </summary>
              <pre className='mt-2 max-h-60 overflow-auto rounded bg-gray-50 p-2 text-xs'>
                {snapshot.raw_metrics}
              </pre>
            </details>
          ) : null}
        </div>
      </Spin>
    </Modal>
  );
};

export default InferenceStatusModal;
