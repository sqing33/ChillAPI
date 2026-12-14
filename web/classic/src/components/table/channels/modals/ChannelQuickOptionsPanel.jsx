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

import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Switch, Typography } from '@douyinfe/semi-ui';
import { MODEL_FETCHABLE_CHANNEL_TYPES } from '../../../../constants';
import RiskAcknowledgementModal from '../../../common/modals/RiskAcknowledgementModal';
import {
  getHeaderPassthroughState,
  supportsResponsesWebSocket,
} from './channelQuickOptions';

const { Text } = Typography;

// 通用任务插件渠道（constant.ChannelTypeTaskPlugin）
const TASK_PLUGIN_CHANNEL_TYPE = 61;

const ChannelQuickOptions = ({
  channelType,
  values,
  onChange,
  disabled = false,
}) => {
  const { t } = useTranslation();
  const [pendingKind, setPendingKind] = useState(null);
  const type = Number(channelType);
  const isTaskPlugin = type === TASK_PLUGIN_CHANNEL_TYPE;
  const headerPassthroughState = getHeaderPassthroughState(
    values.header_override,
  );

  const options = useMemo(() => {
    const list = [];
    if (!isTaskPlugin) {
      list.push({
        key: 'passthrough',
        field: 'pass_through_body_enabled',
        label: t('透传请求体'),
        description: t(
          '当客户端与上游 API 格式一致时保留上游专有字段；会绕过模型重定向、参数覆盖和格式转换',
        ),
        checked: values.pass_through_body_enabled === true,
        onCheckedChange: (checked) => {
          if (!checked) {
            onChange('pass_through_body_enabled', false);
            return;
          }
          setPendingKind('body');
        },
      });
      list.push({
        key: 'passthrough-headers',
        field: 'header_override',
        label: t('透传请求头'),
        description:
          headerPassthroughState === 'invalid'
            ? t('请先修正请求头覆盖的 JSON')
            : t(
                '启用时上游可读取 Codex 或 Claude Code 等客户端请求头中的信息；可能暴露客户端信息',
              ),
        checked: headerPassthroughState === 'enabled',
        disabled: headerPassthroughState === 'invalid',
        onCheckedChange: (checked) => {
          if (!checked) {
            onChange('header_override_passthrough', false);
            return;
          }
          setPendingKind('headers');
        },
      });
      list.push({
        key: 'no-charge-empty-failure',
        field: 'no_charge_empty_failure',
        label: t('无输出失败不扣费'),
        description: t(
          '上游未返回任何内容时不向用户扣费；如果上游仍然计费，损失由你承担',
        ),
        checked: values.no_charge_empty_failure === true,
        warnWhenOn: true,
        onCheckedChange: (checked) => {
          if (!checked) {
            onChange('no_charge_empty_failure', false);
            return;
          }
          setPendingKind('no-charge');
        },
      });
    }
    list.push({
      key: 'auto-ban',
      field: 'auto_ban',
      label: t('是否自动禁用'),
      description: t('渠道请求失败时自动禁用该渠道'),
      checked: values.auto_ban === true,
      onCheckedChange: (checked) => onChange('auto_ban', checked),
    });
    if (MODEL_FETCHABLE_CHANNEL_TYPES.has(type)) {
      list.push({
        key: 'model-check',
        field: 'upstream_model_update_check_enabled',
        label: t('检测模型更新'),
        description: t('检测上游新增的模型'),
        checked: values.upstream_model_update_check_enabled === true,
        onCheckedChange: (checked) =>
          onChange('upstream_model_update_check_enabled', checked),
      });
    }
    if (supportsResponsesWebSocket(type)) {
      list.push({
        key: 'websocket',
        field: 'responses_websocket_enabled',
        label: t('启用 Responses WebSocket'),
        description: t('需要上游支持 WebSocket'),
        checked: values.responses_websocket_enabled === true,
        onCheckedChange: (checked) =>
          onChange('responses_websocket_enabled', checked),
      });
    }
    return list;
  }, [headerPassthroughState, isTaskPlugin, onChange, t, type, values]);

  const confirmContent = useMemo(() => {
    if (pendingKind === 'body') {
      return {
        title: t('确认开启请求体透传？'),
        markdown: t(
          '适用于客户端与上游使用相同 API 格式、需要保留网关尚未支持的上游专有字段或新字段的场景。通常保持关闭。开启后，原始请求体会直接转发给上游，不再经过网关改写：',
        ),
        checklist: [
          t('模型重定向不可用'),
          t('参数覆盖和系统提示词不可用'),
          t('格式转换不可用，客户端必须使用上游支持的格式'),
        ],
        confirmText: t('开启透传'),
      };
    }
    if (pendingKind === 'headers') {
      return {
        title: t('确认开启请求头透传？'),
        markdown: t(
          '适用于上游需要来自 Codex、Claude Code 等客户端的信息（如 User-Agent、客户端版本或会话请求头）的场景。通常保持关闭。开启后，客户端请求头会转发给上游，但不包括标准鉴权头、Cookie 和传输层请求头：',
        ),
        checklist: [
          t('客户端信息（如 User-Agent 和 IP）会暴露给上游'),
          t('客户端请求头会覆盖网关默认值，可能导致上游报错'),
          t('请求头覆盖中已配置的条目仍然优先'),
        ],
        confirmText: t('开启透传'),
      };
    }
    if (pendingKind === 'no-charge') {
      return {
        title: t('确认开启无输出失败不扣费？'),
        markdown: t(
          '上游未返回任何内容时用户不扣费；如果上游仍然计费，损失由渠道承担。',
        ),
        checklist: [t('我了解上游可能仍然计费，损失由我承担')],
        confirmText: t('我了解损失风险，继续开启'),
      };
    }
    return null;
  }, [pendingKind, t]);

  const handleConfirm = () => {
    if (pendingKind === 'body') {
      onChange('pass_through_body_enabled', true);
    } else if (pendingKind === 'headers') {
      onChange('header_override_passthrough', true);
    } else if (pendingKind === 'no-charge') {
      onChange('no_charge_empty_failure', true);
    }
    setPendingKind(null);
  };

  return (
    <div
      className='mb-4 rounded-xl p-3'
      style={{
        backgroundColor: 'var(--semi-color-fill-0)',
        border: '1px solid var(--semi-color-fill-2)',
      }}
    >
      <Text className='text-sm font-medium text-gray-500 mb-2 block'>
        {t('快捷选项')}
      </Text>
      <div className='grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2'>
        {options.map((option) => (
          <div
            key={option.key}
            className='flex items-start justify-between gap-3 py-1'
          >
            <div className='min-w-0'>
              <div
                className={
                  option.warnWhenOn && option.checked
                    ? 'text-sm font-medium'
                    : 'text-sm'
                }
                style={
                  option.warnWhenOn && option.checked
                    ? { color: 'var(--semi-color-warning)' }
                    : undefined
                }
              >
                {option.label}
              </div>
              <div className='text-xs text-gray-500 leading-4'>
                {option.description}
              </div>
            </div>
            <Switch
              size='small'
              checked={option.checked}
              disabled={disabled || option.disabled}
              onChange={option.onCheckedChange}
            />
          </div>
        ))}
      </div>
      {confirmContent && (
        <RiskAcknowledgementModal
          visible={!!pendingKind}
          title={confirmContent.title}
          markdownContent={confirmContent.markdown}
          checklist={confirmContent.checklist}
          cancelText={t('取消')}
          confirmText={confirmContent.confirmText}
          onCancel={() => setPendingKind(null)}
          onConfirm={handleConfirm}
        />
      )}
    </div>
  );
};

export default ChannelQuickOptions;
