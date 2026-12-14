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

import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Tag, Typography } from '@douyinfe/semi-ui';
import { API, timestamp2string } from '../../../helpers';
import {
  AUDIT_CATEGORY_LABEL_KEYS,
  auditFieldLabel,
  buildAuditDetails,
  isAuditDetailObject,
  parseAuditOther,
} from './auditDetails';

const { Text } = Typography;

const hasMeaningfulValue = (value) => {
  if (value === null || value === undefined || value === '') return false;
  if (Array.isArray(value)) return value.some(hasMeaningfulValue);
  if (isAuditDetailObject(value)) {
    return Object.values(value).some(hasMeaningfulValue);
  }
  return true;
};

const hasTokenScopeParams = (record) => {
  if (!record) return false;
  const { metadata } = parseAuditOther(record.other);
  const op = metadata && isAuditDetailObject(metadata.op) ? metadata.op : {};
  const params = isAuditDetailObject(op.params) ? op.params : {};
  return Array.isArray(params.scopes) || Array.isArray(params.previous_scopes);
};

const DetailSection = ({ title, children }) => (
  <div
    className='border-t pt-3 first:border-t-0 first:pt-0'
    style={{ borderColor: 'var(--semi-color-border)' }}
  >
    <div className='mb-1 text-sm font-semibold'>{title}</div>
    <div className='flex flex-col'>{children}</div>
  </div>
);

const DetailRow = ({ label, children }) => (
  <div className='flex items-start gap-2 py-1 text-xs'>
    <span className='w-28 shrink-0 text-gray-500'>{label}</span>
    <div className='min-w-0 flex-1 break-all whitespace-pre-wrap'>
      {children}
    </div>
  </div>
);

const AuditDetailValue = ({ value, copyable = false, mono = false }) => {
  const text = String(value ?? '');
  const textClass = mono ? 'font-mono' : '';
  if (copyable || text.length > 48) {
    return (
      <Text copyable={{ content: text }} className={`text-xs ${textClass}`}>
        {text}
      </Text>
    );
  }
  return <span className={`text-xs ${textClass}`}>{text}</span>;
};

function AuditDetailFields({ fields }) {
  const { t } = useTranslation();
  return fields.map((field, index) => {
    const { value } = field;
    if (value === null || value === undefined || value === '') return null;
    if (isAuditDetailObject(value) || Array.isArray(value)) {
      const entries = Array.isArray(value)
        ? value.map((item, itemIndex) => [String(itemIndex + 1), item])
        : Object.entries(value);
      const visibleEntries = entries.filter(([, item]) =>
        hasMeaningfulValue(item),
      );
      if (!visibleEntries.length) return null;
      return (
        <div key={`${field.label}-${index}`} className='py-1 text-xs'>
          <div className='mb-1 break-all text-gray-500'>{field.label}</div>
          <div
            className='border-l pl-2'
            style={{ borderColor: 'var(--semi-color-border)' }}
          >
            <AuditDetailFields
              fields={visibleEntries.map(([key, item]) => ({
                label: auditFieldLabel(key, t),
                value: item,
              }))}
            />
          </div>
        </div>
      );
    }
    const text =
      typeof value === 'boolean' ? (value ? t('是') : t('否')) : String(value);
    return (
      <DetailRow key={`${field.label}-${index}`} label={field.label}>
        <AuditDetailValue value={text} copyable={field.copyable} />
      </DetailRow>
    );
  });
}

const AuditLogDetailsModal = ({ visible, record, onCancel }) => {
  const { t } = useTranslation();
  const [scopeResources, setScopeResources] = useState(null);

  useEffect(() => {
    if (
      !visible ||
      !record ||
      scopeResources !== null ||
      !hasTokenScopeParams(record)
    ) {
      return undefined;
    }
    let cancelled = false;
    API.get('/api/user/access_tokens/scopes', { skipErrorHandler: true })
      .then((res) => {
        if (cancelled) return;
        const resources = res?.data?.data?.resources;
        setScopeResources(Array.isArray(resources) ? resources : []);
      })
      .catch(() => {
        if (!cancelled) setScopeResources([]);
      });
    return () => {
      cancelled = true;
    };
  }, [visible, record, scopeResources]);

  if (!record) return null;

  const detail = buildAuditDetails(record, t, { scopeResources });
  const { metadata } = parseAuditOther(record.other);
  const meta = metadata || {};
  const auditInfo = isAuditDetailObject(meta.audit_info) ? meta.audit_info : {};

  const method =
    record.method ||
    (typeof auditInfo.method === 'string' ? auditInfo.method : '');
  const status =
    record.status ||
    (typeof auditInfo.status === 'number' ? auditInfo.status : 0);
  const route =
    record.route ||
    (typeof auditInfo.route === 'string' ? auditInfo.route : '');
  const path =
    typeof auditInfo.path === 'string' && auditInfo.path !== route
      ? auditInfo.path
      : '';
  const userAgent =
    record.user_agent ||
    (typeof meta.user_agent === 'string' ? meta.user_agent : '');
  const categoryKey =
    AUDIT_CATEGORY_LABEL_KEYS[record.category] || record.category;

  const hasOperation =
    detail.actor ||
    detail.actorRole ||
    detail.target ||
    detail.authentication ||
    detail.fields.length > 0 ||
    detail.metadataUnavailable;
  const hasRequest = Boolean(
    method ||
      status ||
      record.ip ||
      userAgent ||
      record.request_id ||
      record.token_ref ||
      route ||
      path,
  );
  const extraFields = Object.entries(detail.extra || {})
    .filter(([, value]) => hasMeaningfulValue(value))
    .map(([key, value]) => ({
      label: auditFieldLabel(key, t),
      value,
    }));

  return (
    <Modal
      title={t('审计日志详情')}
      visible={visible}
      onCancel={onCancel}
      footer={null}
      width={720}
    >
      <div className='flex max-h-[70vh] flex-col gap-3 overflow-y-auto pr-1'>
        <DetailSection title={t('基本信息')}>
          <DetailRow label={t('时间')}>
            <span className='text-xs'>
              {timestamp2string(record.created_at)}
            </span>
          </DetailRow>
          <DetailRow label={t('类别')}>
            <Tag size='small' shape='circle'>
              {t(categoryKey)}
            </Tag>
          </DetailRow>
          <DetailRow label={t('操作')}>
            <Text code>{detail.action || record.action || '-'}</Text>
          </DetailRow>
          <DetailRow label={t('结果')}>
            {record.success ? (
              <Tag color='green' shape='circle' size='small'>
                {t('成功')}
              </Tag>
            ) : (
              <Tag color='red' shape='circle' size='small'>
                {t('失败')}
              </Tag>
            )}
          </DetailRow>
          <DetailRow label={t('事件 ID')}>
            <AuditDetailValue value={record.event_id || '-'} mono copyable />
          </DetailRow>
          {record.content && (
            <DetailRow label={t('内容')}>
              <AuditDetailValue value={record.content} copyable />
            </DetailRow>
          )}
        </DetailSection>

        {hasOperation && (
          <DetailSection title={t('操作审计信息')}>
            {detail.actor && (
              <DetailRow label={t('操作者')}>
                <AuditDetailValue value={detail.actor} />
              </DetailRow>
            )}
            {detail.actorRole && (
              <DetailRow label={t('角色')}>
                <AuditDetailValue value={detail.actorRole} />
              </DetailRow>
            )}
            {detail.target && (
              <DetailRow label={t('目标')}>
                <AuditDetailValue value={detail.target} />
              </DetailRow>
            )}
            {detail.authentication && (
              <DetailRow label={t('认证方式')}>
                <AuditDetailValue value={detail.authentication} />
              </DetailRow>
            )}
            <AuditDetailFields fields={detail.fields} />
            {detail.metadataUnavailable && (
              <div className='py-1 text-xs text-gray-500'>
                {t('审计元数据不可用')}
              </div>
            )}
          </DetailSection>
        )}

        {hasRequest && (
          <DetailSection title={t('请求信息')}>
            {method && (
              <DetailRow label={t('请求方法')}>
                <AuditDetailValue value={method} mono />
              </DetailRow>
            )}
            {!!status && (
              <DetailRow label='HTTP'>
                <AuditDetailValue value={status} mono />
              </DetailRow>
            )}
            {record.ip && (
              <DetailRow label={t('IP 地址')}>
                <AuditDetailValue value={record.ip} mono />
              </DetailRow>
            )}
            {userAgent && (
              <DetailRow label='User-Agent'>
                <AuditDetailValue value={userAgent} copyable />
              </DetailRow>
            )}
            {route && (
              <DetailRow label={t('路由')}>
                <AuditDetailValue value={route} mono copyable />
              </DetailRow>
            )}
            {path && (
              <DetailRow label={t('请求路径')}>
                <AuditDetailValue value={path} mono copyable />
              </DetailRow>
            )}
            {record.request_id && (
              <DetailRow label={t('请求 ID')}>
                <AuditDetailValue value={record.request_id} mono copyable />
              </DetailRow>
            )}
            {record.token_ref && (
              <DetailRow label={t('令牌标识')}>
                <AuditDetailValue value={record.token_ref} mono copyable />
              </DetailRow>
            )}
          </DetailSection>
        )}

        {extraFields.length > 0 && (
          <DetailSection title={t('附加信息')}>
            <AuditDetailFields fields={extraFields} />
          </DetailSection>
        )}
      </div>
    </Modal>
  );
};

export default AuditLogDetailsModal;
