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

import {
  Button,
  Card,
  Select,
  Skeleton,
  SideSheet,
  Spin,
  Table,
  Tabs,
  TabPane,
  Tag,
  Typography,
} from '@douyinfe/semi-ui';
import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import PluginMetadataCard from './PluginMetadataCard';
import PluginPartsBadges from './PluginPartsBadges';
import PluginIcon from './PluginIcon';
import UsageSchemaTable from './UsageSchemaTable';
import JavaScriptViewer from './JavaScriptViewer';
import SourceDiff from './SourceDiff';
import PluginSandbox from './PluginSandbox';
import { resolveLocalizedText } from './lib/localizedText';

const { Text } = Typography;

const PluginDetailSheet = ({
  plugin,
  detail,
  detailLoading,
  versions,
  onActivateVersion,
  onCompareVersion,
  onDryRun,
  visible,
  onClose,
}) => {
  const { t, i18n } = useTranslation();
  const [activeTab, setActiveTab] = useState('source');
  const [compareVersion, setCompareVersion] = useState('');
  const [compareSource, setCompareSource] = useState(null);
  const [comparing, setComparing] = useState(false);

  const key = plugin?.meta?.key ?? '';
  const meta = detail?.meta ?? plugin?.meta ?? {};
  const description = resolveLocalizedText(
    meta.description,
    i18n.language,
  );
  const parts = {
    task: detail?.task ?? true,
    provider: detail?.provider ?? Boolean(meta.relay?.length),
    login: detail?.login ?? false,
    transform: detail?.transform ?? false,
  };
  const usageProfiles = detail?.meta?.usageProfiles ?? [];
  const groupedUsageModels = new Set(
    usageProfiles.flatMap((profile) => profile.models ?? []),
  );
  const defaultUsageModels = (detail?.meta?.models ?? []).filter(
    (model) => !groupedUsageModels.has(model),
  );
  const hasDefaultUsageSchema =
    detail?.meta?.usageSchema &&
    Object.keys(detail.meta.usageSchema).length > 0;
  const showDefaultUsage =
    hasDefaultUsageSchema &&
    (usageProfiles.length === 0 || defaultUsageModels.length > 0);

  const handleCompareChange = async (value) => {
    setCompareVersion(value || '');
    setCompareSource(null);
    if (!value || !onCompareVersion) return;
    setComparing(true);
    try {
      const res = await onCompareVersion(key, value);
      if (res?.data?.success) {
        setCompareSource(res.data.data?.source ?? '');
      }
    } finally {
      setComparing(false);
    }
  };

  const versionColumns = [
    { title: t('版本'), dataIndex: 'version' },
    { title: t('备注'), dataIndex: 'remark', render: (v) => v || '—' },
    {
      title: t('状态'),
      dataIndex: 'active',
      render: (active) =>
        active ? <Tag color='green'>{t('生效中')}</Tag> : '—',
    },
    {
      title: t('操作'),
      width: 140,
      render: (value, record) => (
        <Button
          size='small'
          type='tertiary'
          disabled={record.active || detailLoading}
          onClick={() => onActivateVersion?.(key, record.version)}
        >
          {t('启用 / 回滚')}
        </Button>
      ),
    },
  ];

  const versionOptions = versions
    .filter((version) => version.version !== detail?.meta?.version)
    .map((version) => ({ label: version.version, value: version.version }));

  return (
    <SideSheet
      placement='right'
      title={
        <div className='flex min-w-0 items-start gap-3'>
          <span className='mt-0.5 shrink-0'>
            <PluginIcon
              plugin={{ ...meta, hasIcon: detail?.has_icon }}
              size={26}
            />
          </span>
          <div className='min-w-0'>
            <Typography.Text strong className='text-base break-words'>
              {meta.name}
            </Typography.Text>
            <div>
              <Typography.Text type='tertiary' className='font-mono text-xs'>
                {key}
              </Typography.Text>
              {description ? (
                <div className='mt-1 text-xs text-gray-500 break-words'>
                  {description}
                </div>
              ) : null}
              <div className='mt-1.5'>
                <PluginPartsBadges {...parts} />
              </div>
            </div>
          </div>
        </div>
      }
      visible={visible}
      width={960}
      onMaskClick={onClose}
      onCancel={onClose}
      bodyStyle={{ padding: 16 }}
    >
      {detailLoading && !detail ? (
        <Skeleton active />
      ) : detail ? (
        <div className='space-y-4'>
          <PluginMetadataCard
            meta={detail.meta}
            parts={detail}
            skippedRoutes={detail.skipped_routes}
            transformHooks={detail.transform_hooks}
          />
          <Card title={t('计费参数')} bodyStyle={{ padding: 16 }}>
            {showDefaultUsage ? (
              <div className='space-y-3'>
                {usageProfiles.length > 0 && defaultUsageModels.length > 0 ? (
                  <div className='flex flex-wrap items-center gap-1.5'>
                    <span className='text-xs text-gray-400'>
                      {t('默认计费模型')}
                    </span>
                    {defaultUsageModels.map((model) => (
                      <Tag key={model} size='small' className='font-mono'>
                        {model}
                      </Tag>
                    ))}
                  </div>
                ) : null}
                <UsageSchemaTable schema={detail.meta.usageSchema} />
              </div>
            ) : null}
            {usageProfiles.map((profile, index) => (
              <div
                key={(profile.models ?? []).join(',') || index}
                className='mt-4 space-y-3 border-t pt-4 first:mt-0 first:border-t-0 first:pt-0'
              >
                <div className='flex flex-wrap items-center gap-1.5'>
                  <span className='text-xs text-gray-400'>{t('适用模型')}</span>
                  {(profile.models ?? []).map((model) => (
                    <Tag key={model} size='small' className='font-mono'>
                      {model}
                    </Tag>
                  ))}
                </div>
                <UsageSchemaTable schema={profile.schema} />
              </div>
            ))}
            {!showDefaultUsage && usageProfiles.length === 0 ? (
              <p className='text-sm text-gray-400'>
                {t('未声明计费参数')}
              </p>
            ) : null}
          </Card>
          <Tabs
            activeKey={activeTab}
            onChange={setActiveTab}
            type='capsule'
          >
            <TabPane tab={t('来源')} itemKey='source'>
              <JavaScriptViewer
                value={detail.source ?? ''}
                className='h-[32rem]'
              />
            </TabPane>
            <TabPane tab={t('版本历史')} itemKey='versions'>
              <Table
                columns={versionColumns}
                dataSource={versions}
                rowKey='id'
                pagination={false}
              />
            </TabPane>
            <TabPane tab={t('源码对比')} itemKey='diff'>
              <div className='space-y-3'>
                <Select
                  className='w-full'
                  value={compareVersion}
                  placeholder={t('选择要对比的版本')}
                  optionList={versionOptions}
                  onChange={handleCompareChange}
                  loading={comparing}
                />
                {compareSource != null && (
                  <SourceDiff
                    before={compareSource}
                    after={detail.source ?? ''}
                  />
                )}
              </div>
            </TabPane>
            <TabPane tab={t('沙箱')} itemKey='sandbox'>
              <PluginSandbox pluginKey={key} onDryRun={onDryRun} />
            </TabPane>
          </Tabs>
        </div>
      ) : (
        <Spin />
      )}
    </SideSheet>
  );
};

export default PluginDetailSheet;
