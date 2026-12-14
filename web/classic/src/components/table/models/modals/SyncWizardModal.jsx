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

import React, { useEffect, useMemo, useState } from 'react';
import {
  Banner,
  Button,
  Checkbox,
  Empty,
  Input,
  Modal,
  Select,
  Spin,
  Steps,
  Table,
  Tag,
  Typography,
} from '@douyinfe/semi-ui';
import { useIsMobile } from '../../../../hooks/common/useIsMobile';

const { Text } = Typography;

const LOCALE_OPTIONS = [
  { value: 'zh', label: 'zh · 简体中文' },
  { value: 'en', label: 'en · English' },
  { value: 'ja', label: 'ja · 日本語' },
];

const FIELD_LABELS = {
  description: '描述',
  icon: '图标',
  tags: '标签',
  vendor: '供应商',
  endpoints: '端点',
  name_rule: '匹配类型',
  status: '模型广场可见性',
};

const KIND_LABELS = {
  create: '新增元数据',
  update: '元数据变更',
  unchanged: '无变更',
  blocked: '已禁用元数据同步',
  missing_upstream: '上游未找到',
  missing_vendor: '上游供应商缺失',
};

const KIND_COLORS = {
  create: 'green',
  update: 'blue',
  unchanged: 'grey',
  blocked: 'orange',
  missing_upstream: 'red',
  missing_vendor: 'orange',
};

const isSyncable = (item) => item.kind === 'create' || item.kind === 'update';

const SyncWizardModal = ({
  visible,
  onClose,
  onPreview,
  onSync,
  loading,
  t,
}) => {
  const [step, setStep] = useState(0);
  const [locale, setLocale] = useState('zh');
  const [preview, setPreview] = useState(null);
  const [previewError, setPreviewError] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [applyError, setApplyError] = useState(false);
  const [result, setResult] = useState(null);
  const [scope, setScope] = useState('site');
  const [search, setSearch] = useState('');
  const [onlySyncable, setOnlySyncable] = useState(false);
  const [selection, setSelection] = useState({});
  const isMobile = useIsMobile();
  const busy = previewLoading || submitLoading || Boolean(loading);

  const loadPreview = async (nextLocale) => {
    setPreviewLoading(true);
    setPreviewError(false);
    setPreview(null);
    setSelection({});
    setResult(null);
    setApplyError(false);
    setStep(0);
    try {
      const data = await onPreview?.({ locale: nextLocale });
      if (data) {
        setPreview({
          source: data.source || {},
          candidates: Array.isArray(data.candidates) ? data.candidates : [],
        });
      } else {
        setPreviewError(true);
      }
    } catch (_) {
      setPreviewError(true);
    } finally {
      setPreviewLoading(false);
    }
  };

  useEffect(() => {
    if (visible) {
      setLocale('zh');
      setScope('site');
      setSearch('');
      setOnlySyncable(false);
      loadPreview('zh');
    } else {
      setPreview(null);
      setSelection({});
      setResult(null);
      setApplyError(false);
      setStep(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const candidates = preview?.candidates ?? [];
  const filteredCandidates = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return candidates.filter(
      (item) =>
        (scope === 'catalog' || item.scope === 'site') &&
        (!keyword || item.model_name.toLowerCase().includes(keyword)),
    );
  }, [candidates, scope, search]);
  const syncableCandidates = useMemo(
    () => filteredCandidates.filter(isSyncable),
    [filteredCandidates],
  );
  const visibleCandidates = useMemo(
    () =>
      onlySyncable
        ? syncableCandidates
        : [
            ...syncableCandidates,
            ...filteredCandidates.filter((item) => !isSyncable(item)),
          ],
    [filteredCandidates, syncableCandidates, onlySyncable],
  );
  const selected = useMemo(
    () => candidates.filter((item) => Object.hasOwn(selection, item.model_name)),
    [candidates, selection],
  );
  const selectedUpdates = useMemo(() => selected.filter(isSyncable), [selected]);
  const changedFieldCount = selectedUpdates.reduce(
    (total, item) => total + (item.fields?.length ?? 0),
    0,
  );
  const selectedFieldCount = selectedUpdates.reduce(
    (total, item) =>
      total +
      (item.kind === 'create'
        ? item.fields?.length ?? 0
        : (selection[item.model_name] ?? []).length),
    0,
  );
  const updates = useMemo(
    () =>
      selectedUpdates
        .filter(
          (item) =>
            item.kind === 'create' ||
            (selection[item.model_name] ?? []).length > 0,
        )
        .map((item) => ({
          model_name: item.model_name,
          record_version: item.record_version,
          create: item.kind === 'create',
          fields:
            item.kind === 'create'
              ? (item.fields ?? []).map((field) => field.field)
              : selection[item.model_name] ?? [],
        })),
    [selectedUpdates, selection],
  );
  const newVendors = useMemo(
    () => [
      ...new Set(
        selectedUpdates
          .filter(
            (item) =>
              item.kind === 'create' ||
              (selection[item.model_name] ?? []).includes('vendor'),
          )
          .map((item) => item.vendor_to_create)
          .filter(Boolean),
      ),
    ],
    [selectedUpdates, selection],
  );

  const chooseModel = (item, checked) => {
    setSelection((previous) => {
      if (checked) {
        return {
          ...previous,
          [item.model_name]:
            item.kind === 'create'
              ? (item.fields ?? []).map((field) => field.field)
              : previous[item.model_name] ?? [],
        };
      }
      const next = { ...previous };
      delete next[item.model_name];
      return next;
    });
  };

  const chooseField = (modelName, field, checked) => {
    setSelection((previous) => {
      const current = previous[modelName] ?? [];
      return {
        ...previous,
        [modelName]: checked
          ? [...new Set([...current, field])]
          : current.filter((value) => value !== field),
      };
    });
  };

  const chooseAllFields = (checked) => {
    setSelection((previous) => {
      const next = { ...previous };
      selectedUpdates
        .filter((item) => item.kind === 'update')
        .forEach((item) => {
          next[item.model_name] = checked
            ? (item.fields ?? []).map((field) => field.field)
            : [];
        });
      return next;
    });
  };

  const chooseAllSyncable = (checked) => {
    setSelection((previous) => {
      if (checked) {
        const next = { ...previous };
        syncableCandidates.forEach((item) => {
          next[item.model_name] =
            item.kind === 'create'
              ? (item.fields ?? []).map((field) => field.field)
              : next[item.model_name] ?? [];
        });
        return next;
      }
      return {};
    });
  };

  const displayValue = (field, value) => {
    if (value === null || value === undefined || value === '') return '—';
    if (field === 'status') {
      return Number(value) === 1 ? t('展示') : t('不展示');
    }
    if (field === 'name_rule') {
      return (
        [t('精确'), t('前缀'), t('包含'), t('后缀')][Number(value)] ??
        String(value)
      );
    }
    return String(value);
  };

  const impact = (field) => {
    if (field === 'name_rule') {
      return t('改变哪些模型名称继承此元数据；不会继承价格。');
    }
    if (field === 'status') {
      return t('改变模型广场可见性；渠道状态与既有 API 访问不受影响。');
    }
    if (field === 'endpoints') {
      return t('改变向用户展示的声明端点与自定义路径。');
    }
    return '';
  };

  const formatFieldList = (fields) =>
    fields.map((field) => t(FIELD_LABELS[field] || field)).join(', ');

  const handleApply = async () => {
    setSubmitLoading(true);
    setApplyError(false);
    try {
      const data = await onSync?.({
        locale: preview?.source?.locale || locale,
        sourceVersion: preview?.source?.version,
        selections: updates,
      });
      if (data) {
        setResult(data);
        setStep(3);
      } else {
        setApplyError(true);
      }
    } finally {
      setSubmitLoading(false);
    }
  };

  const candidateColumns = [
    {
      title: t('选择'),
      dataIndex: 'select',
      width: 64,
      render: (_, record) => {
        if (!isSyncable(record)) return <Text type='tertiary'>—</Text>;
        return (
          <Checkbox
            checked={Object.hasOwn(selection, record.model_name)}
            onChange={(e) => chooseModel(record, e.target.checked)}
            aria-label={t('选择 {{name}}', { name: record.model_name })}
          />
        );
      },
    },
    {
      title: t('模型'),
      dataIndex: 'model_name',
      render: (text) => (
        <span className='break-all font-mono text-xs'>{text}</span>
      ),
    },
    {
      title: t('计划动作'),
      dataIndex: 'kind',
      width: 150,
      render: (kind) => (
        <Tag color={KIND_COLORS[kind] || 'grey'} size='small' shape='circle'>
          {t(KIND_LABELS[kind] || kind)}
        </Tag>
      ),
    },
    {
      title: t('供应商'),
      dataIndex: 'vendor',
      width: 150,
      render: (_, record) => record.upstream?.vendor || '—',
    },
    {
      title: t('变更字段'),
      dataIndex: 'fields',
      width: 110,
      render: (_, record) =>
        record.kind === 'update'
          ? `${record.fields?.length ?? 0}`
          : record.kind === 'create'
            ? `${record.fields?.length ?? 0}`
            : '—',
    },
  ];

  const candidateDataSource = useMemo(
    () =>
      visibleCandidates.map((item) => ({
        ...item,
        key: item.model_name,
      })),
    [visibleCandidates],
  );

  const fieldTableColumns = [
    {
      title: t('应用'),
      dataIndex: 'select',
      width: 70,
      render: (_, record) =>
        record.create ? (
          <Checkbox
            checked
            disabled
            aria-label={t('导入 {{field}}', {
              field: t(FIELD_LABELS[record.field] || record.field),
            })}
          />
        ) : (
          <Checkbox
            checked={(selection[record.model_name] ?? []).includes(
              record.field,
            )}
            onChange={(e) =>
              chooseField(record.model_name, record.field, e.target.checked)
            }
            aria-label={t('应用 {{field}}', {
              field: t(FIELD_LABELS[record.field] || record.field),
            })}
          />
        ),
    },
    {
      title: t('字段'),
      dataIndex: 'field',
      width: 170,
      render: (field) => (
        <div className='space-y-1 whitespace-normal'>
          <span>{t(FIELD_LABELS[field] || field)}</span>
          {impact(field) ? (
            <p className='text-xs text-orange-500'>{impact(field)}</p>
          ) : null}
        </div>
      ),
    },
    {
      title: t('当前值'),
      dataIndex: 'local',
      render: (local, record) => (
        <pre className='m-0 max-h-32 max-w-[300px] overflow-auto whitespace-pre-wrap break-words text-xs'>
          {record.create ? '—' : displayValue(record.field, local)}
        </pre>
      ),
    },
    {
      title: t('变为'),
      dataIndex: 'upstream',
      render: (upstream, record) => (
        <pre className='m-0 max-h-32 max-w-[300px] overflow-auto whitespace-pre-wrap break-words text-xs'>
          {displayValue(record.field, upstream)}
        </pre>
      ),
    },
  ];

  const updatesColumns = [
    {
      title: t('模型'),
      dataIndex: 'model_name',
      render: (name) => <span className='font-mono text-xs'>{name}</span>,
    },
    {
      title: t('动作'),
      dataIndex: 'create',
      width: 140,
      render: (create) =>
        create ? t('新增元数据') : t('更新所选字段'),
    },
    {
      title: t('字段'),
      dataIndex: 'fields',
      render: (fields) => formatFieldList(fields || []),
    },
  ];

  const footer = (
    <div className='flex flex-wrap justify-end gap-2'>
      {step === 3 ? (
        <Button type='primary' onClick={onClose}>
          {t('完成')}
        </Button>
      ) : (
        <>
          <Button onClick={onClose} disabled={busy}>
            {t('取消')}
          </Button>
          {step > 0 && (
            <Button onClick={() => setStep(step - 1)} disabled={busy}>
              {t('上一步')}
            </Button>
          )}
          {step === 0 && (
            <Button
              type='primary'
              disabled={busy || selected.length === 0}
              onClick={() => setStep(1)}
            >
              {t('下一步：字段预览')}
            </Button>
          )}
          {step === 1 && (
            <Button
              type='primary'
              disabled={busy || updates.length === 0}
              onClick={() => setStep(2)}
            >
              {t('下一步：确认变更')}
            </Button>
          )}
          {step === 2 && (
            <Button
              type='primary'
              loading={busy}
              disabled={busy || updates.length === 0}
              onClick={handleApply}
            >
              {t('开始同步')}
            </Button>
          )}
        </>
      )}
    </div>
  );

  return (
    <Modal
      title={t('同步向导')}
      visible={visible}
      onCancel={onClose}
      maskClosable={!busy}
      footer={footer}
      width={isMobile ? '100%' : 1000}
    >
      <div className='mb-3'>
        <Steps type='basic' current={Math.min(step, 3)} size='small'>
          <Steps.Step title={t('选择模型')} />
          <Steps.Step title={t('字段预览')} />
          <Steps.Step title={t('确认变更')} />
          <Steps.Step title={t('同步结果')} />
        </Steps>
      </div>

      {step === 0 && (
        <div className='space-y-3'>
          <div className='flex flex-wrap items-end gap-3'>
            <div>
              <div className='mb-1 text-xs text-[var(--semi-color-text-2)]'>
                {t('元数据语言')}
              </div>
              <Select
                value={locale}
                className='w-44'
                optionList={LOCALE_OPTIONS}
                disabled={busy}
                onChange={(value) => {
                  if (!value) return;
                  setLocale(value);
                  loadPreview(value);
                }}
              />
            </div>
            <Button
              disabled={busy}
              onClick={() => loadPreview(locale)}
            >
              {t('重新加载预览')}
            </Button>
          </div>

          {previewLoading ? (
            <div className='flex justify-center py-12'>
              <Spin size='large' />
            </div>
          ) : null}
          {!previewLoading && previewError ? (
            <Banner
              type='danger'
              closeIcon={null}
              description={t('加载元数据预览失败')}
            />
          ) : null}

          {preview ? (
            <>
              <div className='space-y-1 text-xs text-[var(--semi-color-text-2)] break-all'>
                <p>
                  {t('模型来源')}: {preview.source.models_url || '—'}
                </p>
                <p>
                  {t('供应商来源')}: {preview.source.vendors_url || '—'}
                </p>
                <p>
                  {t('元数据语言')}: {preview.source.locale || locale}
                </p>
              </div>
              <div className='flex flex-wrap items-center gap-3'>
                <Select
                  value={scope}
                  className='w-56'
                  optionList={[
                    { value: 'site', label: t('本站使用的模型') },
                    { value: 'catalog', label: t('上游模型目录') },
                  ]}
                  onChange={(value) => value && setScope(value)}
                />
                <Input
                  className='max-w-xs'
                  showClear
                  placeholder={t('搜索模型...')}
                  value={search}
                  onChange={setSearch}
                />
                <Checkbox
                  checked={onlySyncable}
                  onChange={(e) => setOnlySyncable(e.target.checked)}
                >
                  {t('仅显示可同步模型')}
                </Checkbox>
              </div>
              <div className='flex flex-wrap items-center justify-between gap-2'>
                <div className='text-xs text-[var(--semi-color-text-2)]'>
                  {t(
                    '共 {{total}} 个模型 · {{syncable}} 个可同步 · {{skipped}} 个本次跳过',
                    {
                      total: filteredCandidates.length,
                      syncable: syncableCandidates.length,
                      skipped:
                        filteredCandidates.length - syncableCandidates.length,
                    },
                  )}
                </div>
                <div className='flex flex-wrap gap-2'>
                  <Button
                    size='small'
                    disabled={busy || syncableCandidates.length === 0}
                    onClick={() => chooseAllSyncable(true)}
                  >
                    {t('全选可同步模型（{{count}}）', {
                      count: syncableCandidates.length,
                    })}
                  </Button>
                  <Button
                    size='small'
                    disabled={busy || selected.length === 0}
                    onClick={() => setSelection({})}
                  >
                    {t('清空选择')}
                  </Button>
                </div>
              </div>
              {syncableCandidates.length === 0 &&
              visibleCandidates.length > 0 ? (
                <Banner
                  type='info'
                  closeIcon={null}
                  description={t(
                    '当前筛选下没有可同步的模型，请调整搜索或同步范围。',
                  )}
                />
              ) : null}
              <Table
                columns={candidateColumns}
                dataSource={candidateDataSource}
                pagination={
                  candidateDataSource.length > 20
                    ? { pageSize: 20, showSizeChanger: false }
                    : false
                }
                scroll={{ y: 360 }}
                empty={
                  <Empty
                    description={
                      onlySyncable
                        ? t('没有可同步的模型')
                        : t('没有匹配的模型')
                    }
                  />
                }
              />
              {selected.length > 0 ? (
                <div className='text-xs text-[var(--semi-color-text-2)]'>
                  {t('已选择 {{count}} 个模型', { count: selected.length })}
                </div>
              ) : null}
            </>
          ) : null}
        </div>
      )}

      {step === 1 && (
        <div className='max-h-[60vh] space-y-4 overflow-y-auto pr-1'>
          {selectedUpdates.some((item) => item.kind === 'create') ? (
            <p className='text-sm text-[var(--semi-color-text-2)]'>
              {t('新增模型会导入下列全部元数据，无需逐项选择。')}
            </p>
          ) : null}
          {selectedUpdates.some((item) => item.kind === 'update') ? (
            <div className='flex flex-wrap items-center gap-2'>
              <p className='text-sm text-[var(--semi-color-text-2)]'>
                {t(
                  '已有模型：勾选右侧字段才会用上游值替换本地值，未勾选的字段保持不变。',
                )}
              </p>
              <Button
                size='small'
                disabled={busy || selectedFieldCount === changedFieldCount}
                onClick={() => chooseAllFields(true)}
              >
                {t('全选变更字段')}
              </Button>
              <Button
                size='small'
                disabled={busy || selectedFieldCount === 0}
                onClick={() => chooseAllFields(false)}
              >
                {t('清空字段选择')}
              </Button>
              <span className='text-xs text-[var(--semi-color-text-2)]'>
                {t('已选 {{selected}} / {{total}} 个变更字段', {
                  selected: selectedFieldCount,
                  total: changedFieldCount,
                })}
              </span>
            </div>
          ) : null}
          {selectedUpdates.length === 0 ? (
            <Empty description={t('尚未选择模型')} />
          ) : null}
          {selectedUpdates.map((item) => {
            const fields = (item.fields ?? []).map((field) => ({
              ...field,
              create: item.kind === 'create',
              model_name: item.model_name,
              key: `${item.model_name}-${field.field}`,
            }));
            return (
              <div key={item.model_name} className='space-y-2'>
                <div className='flex flex-wrap items-center gap-2'>
                  <span className='break-all font-mono text-sm font-medium'>
                    {item.model_name}
                  </span>
                  <Tag
                    color={KIND_COLORS[item.kind] || 'grey'}
                    size='small'
                    shape='circle'
                  >
                    {t(KIND_LABELS[item.kind] || item.kind)}
                  </Tag>
                  {item.vendor_to_create ? (
                    <span className='text-xs text-[var(--semi-color-text-2)]'>
                      {t('将新建供应商')}: {item.vendor_to_create}
                    </span>
                  ) : null}
                </div>
                <Table
                  columns={fieldTableColumns}
                  dataSource={fields}
                  pagination={false}
                  size='small'
                  scroll={{ x: 'max-content' }}
                />
              </div>
            );
          })}
        </div>
      )}

      {step === 2 && (
        <div className='max-h-[60vh] space-y-4 overflow-y-auto pr-1'>
          <p className='text-sm'>
            {t(
              '只会提交下方列出的变更；任意一项写入失败时，本次选择都不会生效。',
            )}
          </p>
          <Table
            columns={updatesColumns}
            dataSource={updates.map((item) => ({
              ...item,
              key: item.model_name,
            }))}
            pagination={false}
            size='small'
          />
          <p className='text-sm'>
            {t('将新建供应商')}: {newVendors.join(', ') || t('无')}
          </p>
          <p className='text-sm text-[var(--semi-color-text-2)]'>
            {t(
              '导入元数据不会添加渠道、启用模型访问或配置价格。',
            )}
          </p>
          {applyError ? (
            <Banner
              type='danger'
              closeIcon={null}
              description={t('元数据同步失败，请重新预览后再试。')}
            />
          ) : null}
        </div>
      )}

      {step === 3 && result ? (
        <div className='space-y-4'>
          <h3 className='font-medium'>{t('元数据同步完成')}</h3>
          <p className='text-sm'>
            {t(
              '新增 {{created}} 个模型，更新 {{updated}} 个模型，新建 {{vendors}} 个供应商。',
              {
                created: (result.created_models ?? []).length,
                updated: (result.updated_models ?? []).length,
                vendors: (result.created_vendors ?? []).length,
              },
            )}
          </p>
          <Table
            columns={[
              {
                title: t('模型'),
                dataIndex: 'name',
                render: (name) => (
                  <span className='break-all font-mono text-xs'>{name}</span>
                ),
              },
              {
                title: t('已应用变更'),
                dataIndex: 'result',
              },
            ]}
            dataSource={[
              ...(result.created_models ?? []).map((name) => ({
                key: `create-${name}`,
                name,
                result: t('新增元数据'),
              })),
              ...(result.updated_models ?? []).map((item) => ({
                key: `update-${item.model_name}`,
                name: item.model_name,
                result: formatFieldList(item.fields || []),
              })),
            ]}
            pagination={false}
            size='small'
          />
          <p className='text-sm'>
            {t('新建供应商')}:{' '}
            {(result.created_vendors ?? []).join(', ') || t('无')}
          </p>
        </div>
      ) : null}
    </Modal>
  );
};

export default SyncWizardModal;
