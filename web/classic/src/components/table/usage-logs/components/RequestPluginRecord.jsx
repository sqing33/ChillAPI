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

import { Tag, Typography } from '@douyinfe/semi-ui';
import { useTranslation } from 'react-i18next';
import { resolveLocalizedText } from '../../../task-plugins/lib/localizedText';

const { Text } = Typography;

export const REQUEST_PLUGIN_STAGE_LABELS = {
  ingress: '请求读取前',
  request: '格式转换前',
  outbound: '发送前',
  egress: '最终检查',
  reply: '响应检查',
  report: '请求结束后',
};

const CHANGE_OP_LABELS = {
  replace: '改写',
  add: '新增',
  remove: '删除',
  move: '移动',
  copy: '复制',
  test: '检查',
};

const hasEffect = (entry) => {
  if (!entry || typeof entry !== 'object' || !entry.plugin) return false;
  return Boolean(
    entry.changes?.length ||
      entry.headers ||
      entry.reasoning_effort ||
      entry.media?.length ||
      entry.masked ||
      entry.findings?.length ||
      entry.notice ||
      entry.rejected ||
      entry.attachments?.some((attachment) => attachment?.rewritten),
  );
};

export const getRequestPluginNames = (items, language) => {
  if (!Array.isArray(items)) return [];
  const names = new Set();
  items.filter(hasEffect).forEach((entry) => {
    names.add(
      resolveLocalizedText(entry.name, language) || entry.plugin || '',
    );
  });
  return [...names].filter(Boolean);
};

const OwnerEntry = ({ entry, t, i18n }) => {
  const name =
    resolveLocalizedText(entry.name, i18n.language) || entry.plugin || '';
  const notice = resolveLocalizedText(entry.notice, i18n.language);
  const changes = Array.isArray(entry.changes) ? entry.changes : [];
  const findings = Array.isArray(entry.findings) ? entry.findings : [];
  const attachments = Array.isArray(entry.attachments)
    ? entry.attachments
    : [];
  const headersSet = entry.headers?.set ?? [];
  const headersRemoved = entry.headers?.remove ?? [];
  const rejected = resolveLocalizedText(entry.rejected, i18n.language);

  return (
    <div className='space-y-1 rounded border p-2 text-xs'>
      <div className='flex flex-wrap items-center gap-1.5'>
        <Text strong className='break-all'>
          {name || entry.plugin}
        </Text>
        {entry.stage ? (
          <Tag size='small' shape='circle' color='blue'>
            {t(REQUEST_PLUGIN_STAGE_LABELS[entry.stage] || entry.stage)}
          </Tag>
        ) : null}
        {entry.rejected ? (
          <Tag size='small' shape='circle' color='red'>
            {t('已拒绝')}
          </Tag>
        ) : null}
        {entry.masked ? (
          <Tag size='small' shape='circle' color='orange'>
            {t('已脱敏')}
          </Tag>
        ) : null}
      </div>
      {notice ? <div className='text-[var(--semi-color-text-2)]'>{notice}</div> : null}
      {rejected ? <div className='break-words'>{rejected}</div> : null}
      {changes.length > 0 ? (
        <div className='space-y-0.5'>
          {changes.map((change, index) => (
            <div key={index} className='break-all font-mono text-[11px]'>
              <span className='text-[var(--semi-color-text-2)]'>
                {t(CHANGE_OP_LABELS[change.op] || change.op || '修改')}{' '}
              </span>
              {change.from ? `${change.from} → ` : ''}
              {change.path || ''}
              {change.value !== undefined
                ? ` = ${JSON.stringify(change.value)}`
                : ''}
            </div>
          ))}
        </div>
      ) : null}
      {entry.reasoning_effort ? (
        <div>
          {t('推理强度')}: {entry.reasoning_effort}
        </div>
      ) : null}
      {entry.headers ? (
        <div className='space-y-0.5'>
          {headersSet.length > 0 ? (
            <div>
              {t('请求头设置')}: {headersSet.join(', ')}
            </div>
          ) : null}
          {headersRemoved.length > 0 ? (
            <div>
              {t('请求头移除')}: {headersRemoved.join(', ')}
            </div>
          ) : null}
        </div>
      ) : null}
      {findings.length > 0 ? (
        <div>
          {t('检查发现')}:{' '}
          {findings
            .map((finding) => `${finding.category || finding.rule || ''} × ${finding.count ?? 0}`)
            .join(', ')}
        </div>
      ) : null}
      {attachments.length > 0 ? (
        <div>
          {t('附件')}:{' '}
          {attachments
            .filter((attachment) => attachment?.rewritten)
            .map((attachment) => attachment.name || attachment.kind || t('已改写'))
            .join(', ') || t('未改写')}
        </div>
      ) : null}
    </div>
  );
};

const AdminStep = ({ step, t }) => {
  const error = step.error_class || step.error;
  return (
    <div className='space-y-1 rounded border p-2 text-xs'>
      <div className='flex flex-wrap items-center gap-1.5'>
        <Text strong>{step.name ? `${step.name} (${step.instance})` : step.instance}</Text>
        <Tag size='small' shape='circle' color='white' className='font-mono'>
          {step.plugin}
        </Tag>
        {step.version ? (
          <span className='font-mono text-[var(--semi-color-text-2)]'>
            v{step.version}
          </span>
        ) : null}
        <Tag size='small' shape='circle' color='blue'>
          {t(REQUEST_PLUGIN_STAGE_LABELS[step.stage] || step.stage || '')}
        </Tag>
      </div>
      {step.duration_ms !== undefined ? (
        <div>{t('耗时')}: {step.duration_ms} ms</div>
      ) : null}
      {error ? <div className='break-words'>{t('错误')}: {error}</div> : null}
      {step.rule ? <div>{t('规则')}: {step.rule}</div> : null}
    </div>
  );
};

const RequestPluginRecord = ({ items }) => {
  const { t, i18n } = useTranslation();
  if (!Array.isArray(items) || items.length === 0) return null;

  return (
    <div className='space-y-1.5'>
      {items.map((item, index) => {
        if (!item || typeof item !== 'object') return null;
        if (item.truncated !== undefined) {
          return (
            <div key={index} className='text-xs text-[var(--semi-color-text-2)]'>
              {t('另有 {{count}} 个步骤未显示', { count: item.truncated })}
            </div>
          );
        }
        if ('instance' in item) {
          return <AdminStep key={index} step={item} t={t} />;
        }
        return <OwnerEntry key={index} entry={item} t={t} i18n={i18n} />;
      })}
    </div>
  );
};

export default RequestPluginRecord;
