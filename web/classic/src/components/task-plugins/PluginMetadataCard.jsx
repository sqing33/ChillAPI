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

import { Banner, Card, Table, Tag, Typography } from '@douyinfe/semi-ui';
import { useTranslation } from 'react-i18next';
import { CHANNEL_OPTIONS } from '../../constants/channel.constants';
import { HOST_PROTOCOL_ENDPOINTS } from './lib/hostProtocols';
import PluginPartsBadges from './PluginPartsBadges';
import PluginRelayRoutes from './PluginRelayRoutes';

const { Text } = Typography;

const getChannelTypeLabel = (type) =>
  CHANNEL_OPTIONS.find((option) => option.value === type)?.label || '';

const safeHttpsWebsite = (value) => {
  if (typeof value !== 'string') return '';
  const website = value.trim();
  if (!/^https:\/\/[^/?#]+/i.test(website)) return '';
  if (/[\s\\]/.test(website)) return '';
  try {
    const url = new URL(website);
    return url.protocol === 'https:' && url.hostname ? website : '';
  } catch (_) {
    return '';
  }
};

const TRANSFORM_HOOK_LABELS = {
  ingress: '请求读取前',
  request: '格式转换前',
  outbound: '发送前',
  egress: '最终检查',
  reply: '响应检查',
  report: '请求结束后',
};

const ModelScopeHint = ({ models }) => {
  const { t } = useTranslation();
  return (
    <span className='text-xs text-gray-400' title={models.join(', ')}>
      {t('模型范围')}
    </span>
  );
};

const EndpointRow = ({ method, path, children }) => (
  <li className='flex flex-wrap items-center gap-x-2 gap-y-1'>
    <Tag color='grey' size='small' className='shrink-0 font-mono'>
      {method}
    </Tag>
    <span className='break-all font-mono text-xs' title={path}>
      {path}
    </span>
    {children}
  </li>
);

// 插件暴露的端点：先按 `meta.protocols` 声明推导宿主协议端点，
// 再列插件自声明的原生路由
const PluginEndpoints = ({ protocols, routes }) => {
  const { t } = useTranslation();
  const claims = protocols ?? [];
  const routeList = routes ?? [];

  return (
    <div className='space-y-3'>
      <p className='text-xs font-medium text-gray-400'>{t('端点')}</p>
      {claims.length === 0 && routeList.length === 0 && (
        <p className='text-xs text-gray-400'>—</p>
      )}
      {claims.map((claim) => {
        const name = typeof claim === 'string' ? claim : claim.name;
        const supports =
          typeof claim === 'string' ? undefined : claim.supports;
        const models = typeof claim === 'string' ? undefined : claim.models;
        const endpoints = HOST_PROTOCOL_ENDPOINTS[name] ?? [];
        const chips = supports?.map((mode) => (
          <Tag key={mode} size='small' className='font-mono'>
            {mode}
          </Tag>
        ));
        const hasCreateRow = endpoints.some(
          (endpoint) => endpoint.modeBearing,
        );
        return (
          <div key={name} className='space-y-1.5'>
            <div className='flex flex-wrap items-center gap-x-2 gap-y-1'>
              <span className='font-mono text-xs text-gray-400'>
                {name}
              </span>
              {models?.length ? <ModelScopeHint models={models} /> : null}
              {hasCreateRow ? null : chips}
            </div>
            <ul className='space-y-1.5 pl-3'>
              {endpoints.map((endpoint) => (
                <EndpointRow
                  key={`${endpoint.method} ${endpoint.path}`}
                  method={endpoint.method}
                  path={endpoint.path}
                >
                  {endpoint.modeBearing ? chips : null}
                </EndpointRow>
              ))}
            </ul>
          </div>
        );
      })}
      {routeList.length > 0 ? (
        <div className='space-y-1.5'>
          <p className='text-xs text-gray-400'>{t('原生路由')}</p>
          <ul className='space-y-1.5 pl-3'>
            {routeList.map((route) => (
              <EndpointRow
                key={`${route.method} ${route.path}`}
                method={route.method}
                path={route.path}
              >
                <span className='font-mono text-[11px] text-gray-400'>
                  {route.type}
                </span>
                {route.models?.length ? (
                  <ModelScopeHint models={route.models} />
                ) : null}
              </EndpointRow>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
};

const PluginTransformSection = ({ hooks, schema, scope }) => {
  const { t } = useTranslation();
  const fields = Object.entries(schema?.properties ?? {});
  const models = scope?.models ?? [];
  const channelTypes = scope?.channelTypes ?? [];
  const hasScope = Boolean(scope) && (models.length > 0 || channelTypes.length > 0);

  const columns = [
    {
      title: t('设置项'),
      dataIndex: 'name',
      render: (name, record) => (
        <div>
          <div className='font-medium'>
            {record.field?.title || name}
            {record.required ? (
              <span className='ml-1 text-red-500'>*</span>
            ) : null}
          </div>
          {record.field?.description ? (
            <div className='text-xs text-gray-400'>
              {record.field.description}
            </div>
          ) : null}
        </div>
      ),
    },
    {
      title: t('类型'),
      dataIndex: 'type',
      width: 110,
      render: (type) => <Tag size='small'>{type}</Tag>,
    },
    {
      title: t('默认值'),
      dataIndex: 'defaultValue',
      render: (value) => (
        <span className='break-all font-mono text-xs'>
          {value === undefined ? '—' : JSON.stringify(value)}
        </span>
      ),
    },
  ];

  const dataSource = fields.map(([name, field], index) => ({
    key: `${name}-${index}`,
    name,
    field,
    type: field.type || 'string',
    required: Boolean(schema?.required?.includes(name)),
    defaultValue: field.default,
  }));

  return (
    <div className='space-y-3 border-t pt-4'>
      <p className='text-xs font-medium text-gray-400'>{t('请求处理')}</p>
      <div className='space-y-1.5'>
        <p className='text-xs text-gray-400'>{t('运行时机')}</p>
        {hooks?.length ? (
          <ol className='list-decimal space-y-1 pl-5 text-xs'>
            {hooks.map((hook, index) => (
              <li key={`${hook}-${index}`}>
                {t(TRANSFORM_HOOK_LABELS[hook] || hook)}
              </li>
            ))}
          </ol>
        ) : (
          <p className='text-xs text-gray-400'>{t('未声明')}</p>
        )}
      </div>
      {hasScope ? (
        <div className='space-y-1.5'>
          <p className='text-xs text-gray-400'>{t('建议作用域')}</p>
          <div className='space-y-1 text-xs'>
            <div className='flex flex-wrap items-center gap-1.5'>
              <span className='text-gray-400'>{t('渠道')}</span>
              {channelTypes.length === 0 ? (
                <span>{t('全部渠道')}</span>
              ) : (
                channelTypes.map((type) => (
                  <Tag key={type} size='small'>
                    {t(getChannelTypeLabel(type)) || `#${type}`}
                  </Tag>
                ))
              )}
            </div>
            <div className='flex flex-wrap items-center gap-1.5'>
              <span className='text-gray-400'>{t('模型')}</span>
              {models.length === 0 ? (
                <span>{t('全部模型')}</span>
              ) : (
                models.map((model) => (
                  <Tag key={model} size='small' className='font-mono'>
                    {model}
                  </Tag>
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}
      <div className='space-y-1.5'>
        <p className='text-xs text-gray-400'>{t('配置项')}</p>
        {dataSource.length ? (
          <Table
            size='small'
            columns={columns}
            dataSource={dataSource}
            pagination={false}
          />
        ) : (
          <p className='text-xs text-gray-400'>{t('该插件没有配置项')}</p>
        )}
      </div>
    </div>
  );
};

const PluginMetadataCard = ({
  meta,
  parts,
  skippedRoutes,
  transformHooks,
}) => {
  const { t } = useTranslation();
  const resolvedParts = {
    task: parts?.task ?? true,
    provider: parts?.provider ?? Boolean(meta.relay?.length),
    login: parts?.login ?? false,
    transform: parts?.transform ?? false,
  };
  const hasChannel = resolvedParts.task || resolvedParts.provider;
  const noChannelType = resolvedParts.provider ? t('插件') : t('任务插件');
  const website = safeHttpsWebsite(meta.website);
  const channelTypeText = meta.channelTypes?.length
    ? meta.channelTypes
        .map((type) => `${t(getChannelTypeLabel(type))}(${type})`)
        .join(', ')
    : noChannelType;

  const fields = [
    { label: t('版本'), value: meta.version },
    { label: t('API 版本'), value: String(meta.apiVersion) },
    { label: t('排序优先级'), value: String(meta.sortPriority ?? 0) },
    ...(resolvedParts.task
      ? [{ label: t('获取模式'), value: meta.fetchMode }]
      : []),
    ...(hasChannel
      ? [{ label: t('渠道类型'), value: channelTypeText }]
      : []),
    ...(resolvedParts.task
      ? [
          {
            label: t('模型'),
            value: meta.models?.join(', ') ?? '',
            wide: true,
          },
        ]
      : []),
  ];

  return (
    <Card title={t('插件元数据')} bodyStyle={{ padding: 16 }}>
      <div className='mb-3 flex flex-wrap items-center gap-2'>
        <PluginPartsBadges {...resolvedParts} />
      </div>
      {Array.isArray(skippedRoutes) && skippedRoutes.length > 0 ? (
        <Banner
          type='warning'
          closeIcon={null}
          className='mb-4'
          description={
            <div className='space-y-1 text-xs'>
              <p>{t('以下声明路由未在顶层注册，仅通过插件前缀路径提供服务：')}</p>
              <div className='flex flex-wrap gap-1.5'>
                {skippedRoutes.map((route) => (
                  <Tag key={route} size='small' className='font-mono'>
                    {route}
                  </Tag>
                ))}
              </div>
            </div>
          }
        />
      ) : null}
      <dl className='grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2'>
        {fields.map((field) => (
          <div key={field.label} className={field.wide ? 'sm:col-span-2' : ''}>
            <dt className='text-xs text-gray-400'>{field.label}</dt>
            <dd className='break-words font-mono text-xs'>
              {field.value || '—'}
            </dd>
          </div>
        ))}
        <div>
          <dt className='text-xs text-gray-400'>{t('插件官网')}</dt>
          <dd className='break-words text-xs'>
            {website ? (
              <a
                href={website}
                target='_blank'
                rel='noopener noreferrer'
                className='text-blue-600 underline'
              >
                {website}
              </a>
            ) : (
              '—'
            )}
          </dd>
        </div>
        {hasChannel ? (
          <div className='sm:col-span-2'>
            <dt className='text-xs text-gray-400'>{t('默认地址')}</dt>
            <dd className='break-words font-mono text-xs'>
              {meta.baseUrl || '—'}
            </dd>
          </div>
        ) : null}
      </dl>
      <div className='mt-4 space-y-4 border-t pt-4'>
        <PluginEndpoints protocols={meta.protocols} routes={meta.routes} />
        <PluginRelayRoutes routes={meta.relay} />
        {resolvedParts.transform ? (
          <PluginTransformSection
            hooks={transformHooks ?? meta.transformHooks ?? []}
            schema={meta.configSchema}
            scope={meta.scope}
          />
        ) : null}
      </div>
    </Card>
  );
};

export default PluginMetadataCard;
