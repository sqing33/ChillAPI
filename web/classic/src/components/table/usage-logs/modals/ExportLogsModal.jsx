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

import React, { useContext, useMemo, useRef, useState } from 'react';
import { Banner, Button, DatePicker, Modal, Typography } from '@douyinfe/semi-ui';
import { useTranslation } from 'react-i18next';
import { StatusContext } from '../../../../../context/Status';
import {
  getAccessToken,
  getStoredAuth,
  refreshAccessToken,
} from '../../../../../helpers/authToken';
import { showError, showSuccess } from '../../../../../helpers';

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_MAX_RANGE_DAYS = 365;

const LOG_TYPE_LABELS = {
  1: '充值',
  2: '消费',
  3: '管理',
  4: '系统',
  5: '错误',
  6: '退款',
  7: '任务',
};

const csvEscape = (value) => {
  let text = value === undefined || value === null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text)) {
    text = `'${text}`;
  }
  return `"${text.replaceAll('"', '""')}"`;
};

const toCsvLine = (cells) => `${cells.map(csvEscape).join(',')}\r\n`;

const parseOther = (raw) => {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (error) {
    return {};
  }
};

const formatTime = (seconds) => {
  if (!seconds) return '';
  const date = new Date(Number(seconds) * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
};

const buildCsvHeader = (isAdmin, t) => [
  t('时间'),
  t('类型'),
  ...(isAdmin ? [t('用户')] : []),
  t('令牌'),
  t('分组'),
  t('模型'),
  ...(isAdmin ? [t('渠道')] : []),
  t('流式'),
  t('输入 Token'),
  t('输出 Token'),
  t('缓存读取'),
  t('缓存写入'),
  t('消耗额度'),
  t('耗时'),
  t('IP'),
  t('请求 ID'),
  t('详情'),
];

const buildCsvRow = (log, isAdmin, t) => {
  const other = parseOther(log.other);
  const cacheWrite =
    (other.cache_creation_tokens_5m ?? 0) +
      (other.cache_creation_tokens_1h ?? 0) ||
    other.cache_creation_tokens ||
    0;
  const isUsageType = log.type === 2;
  let channel = '';
  if (log.channel) {
    channel = log.channel_name
      ? `#${log.channel} ${log.channel_name}`
      : `#${log.channel}`;
  }
  return [
    formatTime(log.created_at),
    t(LOG_TYPE_LABELS[log.type] || '其他'),
    ...(isAdmin ? [log.username || ''] : []),
    log.token_name || '',
    log.group || '',
    log.model_name || '',
    ...(isAdmin ? [channel] : []),
    isUsageType ? t(log.is_stream ? '是' : '否') : '',
    isUsageType ? String(log.prompt_tokens ?? 0) : '',
    isUsageType ? String(log.completion_tokens ?? 0) : '',
    isUsageType ? String(other.cache_tokens ?? 0) : '',
    isUsageType ? String(cacheWrite) : '',
    isUsageType ? String(log.quota ?? 0) : '',
    log.type === 2 || log.type === 7 ? `${log.use_time ?? 0}s` : '',
    log.ip || '',
    log.request_id || '',
    log.content || '',
  ];
};

const downloadCsv = (filename, lines) => {
  const blob = new Blob(['\uFEFF', ...lines], {
    type: 'text/csv;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
};

export default function ExportLogsModal({ visible, onCancel, logsData }) {
  const { t } = useTranslation();
  const [statusState] = useContext(StatusContext);
  const status = statusState?.status || {};
  const [range, setRange] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [count, setCount] = useState(0);
  const abortRef = useRef(null);

  const isAdmin = !!logsData.isAdminUser;
  const canExport = isAdmin || status.log_export_enabled !== false;
  const maxDays =
    Number(status.log_max_range_days) > 0
      ? Number(status.log_max_range_days)
      : DEFAULT_MAX_RANGE_DAYS;

  const rangeError = useMemo(() => {
    if (!range || range.length !== 2) return null;
    const [start, end] = range;
    const startMs = new Date(start).getTime();
    const endMs = new Date(end).getTime();
    if (Number.isNaN(startMs) || Number.isNaN(endMs)) return null;
    if (endMs < startMs) return t('结束时间不能早于开始时间');
    if (Math.min(endMs, Date.now()) - startMs > maxDays * DAY_MS) {
      return t('时间范围不能超过 {{days}} 天', { days: maxDays });
    }
    return null;
  }, [range, maxDays, t]);

  const handleClose = () => {
    abortRef.current?.abort();
    setExporting(false);
    setCount(0);
    onCancel();
  };

  const handleExport = async () => {
    if (!range || range.length !== 2 || rangeError) return;
    const controller = new AbortController();
    abortRef.current = controller;
    const startMs = new Date(range[0]).getTime();
    const endMs = new Date(range[1]).getTime();
    const formValues = logsData.getFormValues?.() || {};
    const params = new URLSearchParams();
    const append = (key, value) => {
      if (value === undefined || value === null || value === '') return;
      if (Array.isArray(value)) {
        value
          .filter((item) => item !== undefined && item !== null && item !== '')
          .forEach((item) => params.append(key, item));
        return;
      }
      params.set(key, value);
    };
    append('type', formValues.logType);
    append('username', isAdmin ? formValues.username : '');
    append('token_name', formValues.token_name);
    append('model_name', Array.isArray(formValues.model_name) ? '' : formValues.model_name);
    if (Array.isArray(formValues.model_name)) {
      append('model_names', formValues.model_name);
    }
    append('start_timestamp', Math.floor(startMs / 1000));
    append('end_timestamp', Math.floor(endMs / 1000));
    append('channel', isAdmin ? formValues.channel : '');
    append('group', formValues.group);
    append('request_id', formValues.request_id);
    append('image_only', logsData.imageOnly ? 'true' : '');
    append('exclude_image_models', logsData.imageOnly ? '' : 'true');

    const baseUrl = import.meta.env.VITE_REACT_APP_SERVER_URL || '';
    const url = `${baseUrl}${isAdmin ? '/api/log/export' : '/api/log/self/export'}?${params.toString()}`;
    const lines = [toCsvLine(buildCsvHeader(isAdmin, t))];
    setExporting(true);
    setCount(0);
    try {
      const auth = getStoredAuth();
      let token = getAccessToken();
      if (
        auth?.access_expires_at &&
        auth.access_expires_at * 1000 - 60000 <= Date.now()
      ) {
        try {
          const refreshed = await refreshAccessToken();
          token = refreshed?.access_token || token;
        } catch (error) {
          // 退回现有 token 或 cookie 会话
        }
      }
      const response = await fetch(url, {
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        signal: controller.signal,
      });
      if (!response.ok || !response.body) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.message || `HTTP ${response.status}`);
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let result = null;
      for (;;) {
        const { done, value } = await reader.read();
        buffer += done
          ? decoder.decode()
          : decoder.decode(value, { stream: true });
        const parts = buffer.split('\n');
        buffer = done ? '' : parts.pop() || '';
        for (const line of parts) {
          if (!line.trim()) continue;
          let parsed;
          try {
            parsed = JSON.parse(line);
          } catch (error) {
            throw new Error(t('导出数据格式不正确'));
          }
          if (typeof parsed.success === 'boolean') {
            result = parsed;
          } else {
            lines.push(toCsvLine(buildCsvRow(parsed, isAdmin, t)));
            if (lines.length % 200 === 0) setCount(lines.length - 1);
          }
        }
      }
      if (!result?.success) {
        throw new Error(result?.message || t('导出日志失败'));
      }
      const exported = result.data?.count ?? lines.length - 1;
      const stamp = (ms) => {
        const d = new Date(ms);
        const pad = (n) => String(n).padStart(2, '0');
        return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
      };
      downloadCsv(`usage-logs-${stamp(startMs)}-${stamp(endMs)}.csv`, lines);
      showSuccess(t('已导出 {{count}} 条日志', { count: exported }));
      setCount(exported);
      handleClose();
    } catch (error) {
      if (error?.name === 'AbortError') return;
      showError(error?.message || t('导出日志失败'));
    } finally {
      setExporting(false);
      abortRef.current = null;
    }
  };

  return (
    <Modal
      title={t('导出日志 CSV')}
      visible={visible}
      onCancel={handleClose}
      footer={
        <div className='flex justify-end gap-2'>
          <Button onClick={handleClose} disabled={exporting}>
            {t('取消')}
          </Button>
          <Button
            theme='solid'
            loading={exporting}
            disabled={!range || range.length !== 2 || !!rangeError || !canExport}
            onClick={handleExport}
          >
            {exporting ? t('正在导出...') : t('导出')}
          </Button>
        </div>
      }
    >
      <div className='flex flex-col gap-3'>
        {!canExport && (
          <Banner
            type='warning'
            closeIcon={null}
            description={t('管理员未开放日志导出功能')}
          />
        )}
        <Typography.Text type='tertiary' size='small'>
          {t('按当前筛选条件导出所选时间范围内的日志，最长 {{days}} 天', {
            days: maxDays,
          })}
        </Typography.Text>
        <DatePicker
          type='dateTimeRange'
          style={{ width: '100%' }}
          placeholder={[t('开始时间'), t('结束时间')]}
          value={range}
          onChange={(value) => setRange(value)}
          disabled={exporting}
        />
        {rangeError && (
          <Typography.Text type='danger'>{rangeError}</Typography.Text>
        )}
        {exporting && count > 0 && (
          <Typography.Text type='tertiary' size='small'>
            {t('已处理 {{count}} 条日志', { count })}
          </Typography.Text>
        )}
      </div>
    </Modal>
  );
}
