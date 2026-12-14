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
import { useTranslation } from 'react-i18next';
import {
  Button,
  Checkbox,
  Input,
  Modal,
  Radio,
  RadioGroup,
  Select,
  Typography,
} from '@douyinfe/semi-ui';
import { deriveModelMappingPairs } from './modelMappingRules';

const { Text } = Typography;

const normalizeModels = (models) =>
  Array.from(
    new Set(
      (models || []).map((model) => String(model ?? '').trim()).filter(Boolean),
    ),
  );

const ModelMappingBatchModal = ({
  visible,
  upstreamModels = [],
  channelModels = [],
  onCancel,
  onApply,
}) => {
  const { t } = useTranslation();
  const upstream = useMemo(
    () => normalizeModels(upstreamModels),
    [upstreamModels],
  );
  const channel = useMemo(
    () => normalizeModels(channelModels),
    [channelModels],
  );
  const hasUpstream = upstream.length > 0;
  const [source, setSource] = useState(hasUpstream ? 'upstream' : 'channel');
  const [direction, setDirection] = useState(
    hasUpstream ? 'upstream' : 'request',
  );
  const [selected, setSelected] = useState([]);
  const [ruleType, setRuleType] = useState(
    hasUpstream ? 'strip-suffix' : 'add-suffix',
  );
  const [affix, setAffix] = useState('');
  const [find, setFind] = useState('');
  const [replaceWith, setReplaceWith] = useState('');
  const [syncModels, setSyncModels] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!visible) return;
    const defaultSource = hasUpstream ? 'upstream' : 'channel';
    const defaultDirection =
      defaultSource === 'upstream' ? 'upstream' : 'request';
    setSource(defaultSource);
    setDirection(defaultDirection);
    setSelected([]);
    setRuleType(
      defaultDirection === 'upstream' ? 'strip-suffix' : 'add-suffix',
    );
    setAffix('');
    setFind('');
    setReplaceWith('');
    setSyncModels(true);
    setSearch('');
  }, [hasUpstream, visible]);

  const candidates = source === 'upstream' ? upstream : channel;
  const searchKeyword = search.trim().toLowerCase();
  const visibleCandidates = useMemo(() => {
    if (!searchKeyword) return candidates;
    return candidates.filter((model) =>
      model.toLowerCase().includes(searchKeyword),
    );
  }, [candidates, searchKeyword]);

  const rule = useMemo(() => {
    if (ruleType === 'strip-prefix' || ruleType === 'strip-suffix') {
      return { type: ruleType, values: affix };
    }
    if (ruleType === 'add-prefix' || ruleType === 'add-suffix') {
      return { type: ruleType, value: affix };
    }
    return { type: 'replace', find, replaceWith };
  }, [ruleType, affix, find, replaceWith]);

  const derivation = useMemo(
    () => deriveModelMappingPairs(selected, direction, rule),
    [selected, direction, rule],
  );
  const hasRule =
    ruleType === 'replace' ? find.length > 0 : affix.trim().length > 0;
  const isPrefix = ruleType === 'add-prefix' || ruleType === 'strip-prefix';
  const isStrip = ruleType === 'strip-prefix' || ruleType === 'strip-suffix';

  const ruleOptions = useMemo(
    () => [
      { value: 'strip-suffix', label: t('移除后缀') },
      { value: 'strip-prefix', label: t('移除前缀') },
      { value: 'add-suffix', label: t('添加后缀') },
      { value: 'add-prefix', label: t('添加前缀') },
      { value: 'replace', label: t('替换文本') },
    ],
    [t],
  );

  const switchDirection = (value) => {
    if (value !== 'upstream' && value !== 'request') return;
    setDirection(value);
    setRuleType(value === 'upstream' ? 'strip-suffix' : 'add-suffix');
    setAffix('');
    setFind('');
    setReplaceWith('');
  };

  const toggleModel = (model, checked) => {
    setSelected((previous) => {
      if (checked) {
        return previous.includes(model) ? previous : [...previous, model];
      }
      return previous.filter((item) => item !== model);
    });
  };

  const selectAllVisible = () => {
    setSelected((previous) =>
      Array.from(new Set([...previous, ...visibleCandidates])),
    );
  };

  const clearSelected = () => setSelected([]);

  const handleApply = () => {
    const result = onApply?.({
      pairs: derivation.pairs,
      syncModels: direction === 'upstream' && syncModels,
    });
    if (result !== false) {
      onCancel?.();
    }
  };

  return (
    <Modal
      visible={visible}
      title={t('批量添加映射')}
      width={860}
      style={{ maxWidth: '94vw' }}
      onCancel={onCancel}
      footer={
        <div className='flex justify-end gap-2'>
          <Button onClick={onCancel}>{t('取消')}</Button>
          <Button
            theme='solid'
            type='primary'
            disabled={!hasRule || derivation.pairs.length === 0}
            onClick={handleApply}
          >
            {t('添加 {{count}} 个映射', {
              count: derivation.pairs.length,
            })}
          </Button>
        </div>
      }
    >
      <div className='flex flex-col gap-4'>
        <Text type='tertiary' size='small'>
          {t('左侧是用户调用的模型名，右侧是实际转发给上游的模型名。')}
        </Text>

        <div>
          <Text strong className='block mb-2'>
            {t('要做什么修改？')}
          </Text>
          <RadioGroup
            value={direction}
            onChange={(event) => switchDirection(event.target.value)}
            style={{ width: '100%' }}
          >
            <div className='grid grid-cols-1 sm:grid-cols-2 gap-3'>
              <Radio value='upstream'>
                <div>
                  <div className='text-sm'>{t('为用户创建别名')}</div>
                  <Text type='tertiary' size='small'>
                    {t('保留上游名称，由你决定用户调用的名称。')}
                  </Text>
                </div>
              </Radio>
              <Radio value='request'>
                <div>
                  <div className='text-sm'>{t('修改上游模型名称')}</div>
                  <Text type='tertiary' size='small'>
                    {t('保留用户调用的名称，修改发往上游的模型名称。')}
                  </Text>
                </div>
              </Radio>
            </div>
          </RadioGroup>
        </div>

        <div className='grid grid-cols-1 md:grid-cols-2 gap-4'>
          <div className='min-w-0'>
            <Text strong className='block mb-2'>
              {direction === 'upstream'
                ? t('1. 选择上游模型')
                : t('1. 选择用户调用的模型')}
            </Text>
            {hasUpstream && (
              <RadioGroup
                type='button'
                value={source}
                className='mb-2'
                onChange={(event) => {
                  const nextSource = event.target.value;
                  if (nextSource !== 'upstream' && nextSource !== 'channel') {
                    return;
                  }
                  setSource(nextSource);
                  setSelected([]);
                  setSearch('');
                }}
              >
                <Radio value='upstream'>
                  {t('上游模型列表')} ({upstream.length})
                </Radio>
                <Radio value='channel'>
                  {t('渠道模型')} ({channel.length})
                </Radio>
              </RadioGroup>
            )}
            <div className='flex gap-2 mb-2'>
              <Input
                placeholder={t('搜索模型')}
                value={search}
                onChange={setSearch}
                showClear
                style={{ flex: 1 }}
              />
              <Button
                size='small'
                type='tertiary'
                onClick={selectAllVisible}
                disabled={visibleCandidates.length === 0}
              >
                {t('全选')}
              </Button>
              <Button
                size='small'
                type='tertiary'
                onClick={clearSelected}
                disabled={selected.length === 0}
              >
                {t('清空')}
              </Button>
            </div>
            <div
              className='rounded-lg p-2 overflow-y-auto'
              style={{
                maxHeight: 240,
                border: '1px solid var(--semi-color-border)',
              }}
            >
              {visibleCandidates.length === 0 ? (
                <Text type='tertiary' size='small'>
                  {candidates.length === 0
                    ? t('模型列表为空')
                    : t('未找到模型')}
                </Text>
              ) : (
                visibleCandidates.map((model) => (
                  <div key={model} className='py-0.5'>
                    <Checkbox
                      checked={selected.includes(model)}
                      onChange={(event) =>
                        toggleModel(model, event.target.checked)
                      }
                    >
                      <span className='text-sm break-all'>{model}</span>
                    </Checkbox>
                  </div>
                ))
              )}
            </div>
            <Text type='tertiary' size='small'>
              {t('已选择 {{count}} 个模型', { count: selected.length })}
            </Text>
          </div>

          <div className='min-w-0 flex flex-col gap-3'>
            <Text strong className='block'>
              {direction === 'upstream'
                ? t('2. 设置用户调用的名称')
                : t('2. 设置上游模型名称')}
            </Text>
            <div>
              <Text className='block mb-1'>{t('规则')}</Text>
              <Select
                value={ruleType}
                optionList={ruleOptions}
                style={{ width: '100%' }}
                onChange={(value) => {
                  setRuleType(value);
                  setAffix('');
                }}
              />
            </div>
            {ruleType === 'replace' ? (
              <div className='grid grid-cols-2 gap-2'>
                <div>
                  <Text className='block mb-1'>{t('查找')}</Text>
                  <Input placeholder='.' value={find} onChange={setFind} />
                </div>
                <div>
                  <Text className='block mb-1'>{t('替换为')}</Text>
                  <Input
                    placeholder='-'
                    value={replaceWith}
                    onChange={setReplaceWith}
                  />
                </div>
              </div>
            ) : (
              <div>
                <Text className='block mb-1'>
                  {isPrefix ? t('前缀') : t('后缀')}
                </Text>
                <Input
                  placeholder={isPrefix ? 'openai/' : '-all'}
                  value={affix}
                  onChange={setAffix}
                />
                {isStrip && (
                  <Text type='tertiary' size='small'>
                    {t('多个值用逗号分隔')}
                  </Text>
                )}
              </div>
            )}

            <div
              className='rounded-lg p-3 flex flex-col gap-2'
              style={{ border: '1px solid var(--semi-color-border)' }}
            >
              <Text strong>{t('3. 预览映射')}</Text>
              <div className='grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-2 text-xs text-gray-500'>
                <span>{t('用户调用')}</span>
                <span>→</span>
                <span>{t('发往上游')}</span>
              </div>
              {derivation.pairs.length > 0 && hasRule && (
                <div className='flex flex-col gap-1 overflow-y-auto max-h-48 font-mono text-xs'>
                  {derivation.pairs.map((pair) => (
                    <div
                      key={pair.from}
                      className='grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-2'
                    >
                      <span className='min-w-0 break-all'>{pair.from}</span>
                      <span>→</span>
                      <span className='min-w-0 break-all'>{pair.to}</span>
                    </div>
                  ))}
                </div>
              )}
              {(!hasRule || selected.length === 0) && (
                <Text type='tertiary' size='small'>
                  {selected.length === 0
                    ? t('请至少选择一个模型以预览映射。')
                    : t('请输入规则以预览映射。')}
                </Text>
              )}
              {selected.length === 0 && (
                <Text type='tertiary' size='small'>
                  {t('示例：用户调用 gpt-4o，上游接收 gpt-4o-all。')}
                </Text>
              )}
              {hasRule && derivation.unchanged.length > 0 && (
                <Text type='tertiary' size='small'>
                  {t('已跳过 {{count}} 个未受规则影响的模型', {
                    count: derivation.unchanged.length,
                  })}
                </Text>
              )}
              {hasRule && derivation.conflicts.length > 0 && (
                <Text
                  size='small'
                  style={{ color: 'var(--semi-color-warning)' }}
                >
                  {t('已跳过 {{count}} 个与其他模型产生相同请求名的模型', {
                    count: derivation.conflicts.length,
                  })}
                </Text>
              )}
            </div>

            {direction === 'upstream' && (
              <Checkbox
                checked={syncModels}
                onChange={(event) => setSyncModels(event.target.checked)}
              >
                <span className='text-sm'>
                  {t('将用户调用的名称发布到模型列表，并移除原始上游名称')}
                </span>
              </Checkbox>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
};

export default ModelMappingBatchModal;
