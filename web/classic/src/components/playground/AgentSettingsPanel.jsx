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
  Card,
  InputNumber,
  Popconfirm,
  Select,
  Switch,
  Toast,
  Typography,
} from '@douyinfe/semi-ui';
import { ImageIcon, Sparkles, Trash2, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  buildImageModelOptions,
  loadPlatformImageModels,
  resolveImageModelMaxCount,
} from '../../helpers/agentImageModels';
import {
  clearAgentImages,
  countAgentImages,
} from '../../helpers/agentImageStore';
import {
  FIXED_RATIOS,
  RESOLUTIONS,
  RESOLUTION_LABELS,
} from '../../helpers/imageSizes';
import { renderGroupOption, selectFilter } from '../../helpers';

const { Text } = Typography;

const toOptions = (values, labels = {}) =>
  values.map((value) => ({ label: labels[value] || value, value }));

/**
 * Left-hand settings for the playground agent: text model, image model, and
 * the guardrails that bound how much one turn may generate.
 */
const AgentSettingsPanel = ({
  config,
  onChange,
  models,
  groups,
  styleState,
  userId,
  refreshKey,
}) => {
  const { t } = useTranslation();

  // 图片模型完全由平台决定：后端按「用户可用分组 + 渠道实际提供的端点」算出
  // 能真正出图的模型，前端不再写死任何模型名，也不依赖内置的 gpt-image-2 兜底。
  const [imageModels, setImageModels] = useState([]);
  const [imageModelsLoading, setImageModelsLoading] = useState(true);
  const [storedCount, setStoredCount] = useState(0);
  const [clearing, setClearing] = useState(false);

  const refreshStoredCount = useCallback(() => {
    if (!userId) {
      setStoredCount(0);
      return;
    }
    countAgentImages(userId)
      .then(setStoredCount)
      .catch(() => setStoredCount(0));
  }, [userId]);

  useEffect(() => {
    refreshStoredCount();
  }, [refreshStoredCount, refreshKey]);

  const handleClearImages = useCallback(async () => {
    if (!userId) return;
    setClearing(true);
    try {
      await clearAgentImages(userId);
      setStoredCount(0);
      Toast.success({ content: t('已清空本机图片库'), duration: 3 });
    } catch {
      Toast.error({ content: t('清空失败，请重试'), duration: 3 });
    } finally {
      setClearing(false);
    }
  }, [t, userId]);

  useEffect(() => {
    let cancelled = false;
    loadPlatformImageModels()
      .then((items) => {
        if (!cancelled) setImageModels(items);
      })
      .catch(() => {
        if (!cancelled) setImageModels([]);
      })
      .finally(() => {
        if (!cancelled) setImageModelsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const imageModelOptions = useMemo(
    () => buildImageModelOptions(imageModels),
    [imageModels],
  );

  // Select 的显示值直接由可用列表推导：列表异步到达时也不会停在占位符上。
  const selectedImageModel = imageModelOptions.some(
    (option) => option.value === config.imageModel,
  )
    ? config.imageModel
    : imageModelOptions[0]?.value || '';

  // 把推导结果写回配置，让工具调用与张数上限用的是同一个模型。
  useEffect(() => {
    if (selectedImageModel && selectedImageModel !== config.imageModel) {
      onChange({ imageModel: selectedImageModel });
    }
  }, [config.imageModel, onChange, selectedImageModel]);

  const countCap = resolveImageModelMaxCount(imageModels, selectedImageModel);

  return (
    <Card
      bordered={false}
      bodyStyle={{
        padding: styleState?.isMobile ? '16px' : '20px',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        overflowY: 'auto',
      }}
      className='h-full'
    >
      <div className='flex items-center gap-2 mb-5'>
        <div
          className='flex h-9 w-9 items-center justify-center rounded-full'
          style={{ background: 'var(--semi-color-primary-light-default)' }}
        >
          <Sparkles size={18} style={{ color: 'var(--semi-color-primary)' }} />
        </div>
        <Text strong>{t('代理配置')}</Text>
      </div>

      <div className='flex flex-col gap-4'>
        <div className='flex flex-col gap-2'>
          <div className='flex items-center gap-2'>
            <Users size={14} style={{ color: 'var(--semi-color-text-2)' }} />
            <Text size='small' strong>
              {t('文本模型')}
            </Text>
          </div>
          <Select
            autoClearSearchValue={false}
            filter={selectFilter}
            onChange={(value) => onChange({ model: value })}
            optionList={models}
            placeholder={t('请选择支持工具调用的模型')}
            style={{ width: '100%' }}
            value={config.model || undefined}
          />
        </div>

        <div className='flex flex-col gap-2'>
          <Text size='small' strong>
            {t('分组')}
          </Text>
          <Select
            autoClearSearchValue={false}
            filter={selectFilter}
            onChange={(value) => onChange({ group: value })}
            optionList={groups}
            renderOptionItem={renderGroupOption}
            style={{ width: '100%' }}
            value={config.group || undefined}
          />
        </div>

        <div className='flex flex-col gap-2'>
          <div className='flex items-center gap-2'>
            <ImageIcon
              size={14}
              style={{ color: 'var(--semi-color-text-2)' }}
            />
            <Text size='small' strong>
              {t('图片模型')}
            </Text>
          </div>
          <Select
            autoClearSearchValue={false}
            filter={selectFilter}
            loading={imageModelsLoading}
            onChange={(value) => onChange({ imageModel: value })}
            optionList={imageModelOptions}
            placeholder={t('请选择图片模型')}
            style={{ width: '100%' }}
            value={selectedImageModel || undefined}
          />
          {!imageModelsLoading && imageModelOptions.length === 0 && (
            <Text size='small' type='warning'>
              {t(
                '平台上还没有可用的图片模型，请先在模型管理中为图片模型开启图片端点',
              )}
            </Text>
          )}
        </div>

        <div className='flex flex-col gap-2'>
          <Text size='small' strong>
            {t('默认比例')}
          </Text>
          <Select
            onChange={(value) => onChange({ ratio: value })}
            optionList={toOptions(FIXED_RATIOS)}
            style={{ width: '100%' }}
            value={config.ratio}
          />
        </div>

        <div className='flex flex-col gap-2'>
          <Text size='small' strong>
            {t('分辨率')}
          </Text>
          <Select
            onChange={(value) => onChange({ resolution: value })}
            optionList={toOptions(RESOLUTIONS, RESOLUTION_LABELS)}
            style={{ width: '100%' }}
            value={config.resolution}
          />
        </div>

        <div className='flex flex-col gap-2'>
          <Text size='small' strong>
            {t('单次张数上限')}
          </Text>
          <InputNumber
            max={countCap}
            min={1}
            onChange={(value) => onChange({ count: Number(value) || 1 })}
            value={Math.min(Number(config.count) || 1, countCap)}
          />
        </div>

        <div className='flex flex-col gap-2'>
          <Text size='small' strong>
            {t('单轮最大步数')}
          </Text>
          <InputNumber
            max={12}
            min={1}
            onChange={(value) => onChange({ maxSteps: Number(value) || 1 })}
            value={config.maxSteps}
          />
        </div>

        <div
          className='flex items-center justify-between gap-3 rounded-lg px-3 py-2'
          style={{ background: 'var(--semi-color-fill-0)' }}
        >
          <div className='flex flex-col'>
            <Text size='small' strong>
              {t('每次生成前确认')}
            </Text>
            <Text size='small' type='tertiary'>
              {t('开启后每张图都要你点一次开始')}
            </Text>
          </div>
          <Switch
            checked={config.requireConfirm}
            onChange={(checked) => onChange({ requireConfirm: checked })}
          />
        </div>

        <div
          className='flex items-center justify-between gap-3 rounded-lg px-3 py-2'
          style={{ background: 'var(--semi-color-fill-0)' }}
        >
          <div className='flex flex-col'>
            <Text size='small' strong>
              {t('把选中的图发给文本模型')}
            </Text>
            <Text size='small' type='tertiary'>
              {t('仅视觉模型可用，文本模型会报错')}
            </Text>
          </div>
          <Switch
            checked={config.sendImagesToText}
            onChange={(checked) => onChange({ sendImagesToText: checked })}
          />
        </div>

        <Text size='small' type='tertiary'>
          {t('对话、图片与配置都只存在这台浏览器，换设备不会同步。')}
        </Text>

        <div
          className='flex items-center justify-between gap-3 rounded-lg px-3 py-2'
          style={{ background: 'var(--semi-color-fill-0)' }}
        >
          <div className='flex flex-col'>
            <Text size='small' strong>
              {t('本机图片库')}
            </Text>
            <Text size='small' type='tertiary'>
              {t('已保存 {{count}} 张图片', { count: storedCount })}
            </Text>
          </div>
          <Popconfirm
            content={t('将删除这台浏览器保存的全部图片，对话记录会保留。')}
            onConfirm={handleClearImages}
            title={t('确认清空本机图片库？')}
          >
            <Button
              disabled={!userId || storedCount === 0}
              icon={<Trash2 size={14} />}
              loading={clearing}
              size='small'
              theme='borderless'
              type='danger'
            >
              {t('清空')}
            </Button>
          </Popconfirm>
        </div>
      </div>
    </Card>
  );
};

export default AgentSettingsPanel;
