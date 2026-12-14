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

import React from 'react';
import { Radio, RadioGroup, Space, TextArea, Typography } from '@douyinfe/semi-ui';

const { Text } = Typography;
import { useTranslation } from 'react-i18next';

export const formatJsonForEditor = (value, fallback = '[]') => {
  const target = value && String(value).trim() ? String(value) : fallback;
  try {
    return JSON.stringify(JSON.parse(target), null, 2);
  } catch {
    return target;
  }
};

export const normalizeJsonString = (value, fallback = '[]') => {
  const target = value && String(value).trim() ? String(value) : fallback;
  try {
    return JSON.stringify(JSON.parse(target));
  } catch {
    return String(target).trim();
  }
};

export const ensureItemIds = (list) =>
  list.map((item, index) => ({
    ...item,
    id: item.id || index + 1,
  }));

export const parseJsonSettingsArray = (
  value,
  requiredFields = [],
  fallback = '[]',
) => {
  const target = value && String(value).trim() ? String(value) : fallback;
  let parsed;
  try {
    parsed = JSON.parse(target);
  } catch {
    return { ok: false, reason: 'invalid-json' };
  }
  if (!Array.isArray(parsed)) {
    return { ok: false, reason: 'not-array' };
  }
  for (let index = 0; index < parsed.length; index++) {
    const item = parsed[index];
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { ok: false, reason: 'item-not-object', index: index + 1 };
    }
    for (const field of requiredFields) {
      if (typeof item[field] !== 'string' || !item[field].trim()) {
        return {
          ok: false,
          reason: 'missing-field',
          index: index + 1,
          field,
        };
      }
    }
  }
  return { ok: true, list: parsed };
};

export const formatJsonValidationError = (t, validation) => {
  if (!validation || validation.ok) return '';
  switch (validation.reason) {
    case 'invalid-json':
      return t('不是合法的 JSON 字符串');
    case 'not-array':
      return t('JSON 必须是数组');
    case 'item-not-object':
      return t('JSON 数组中的每一项必须是对象');
    case 'missing-field':
      return t('第 {{index}} 项缺少必填字段：{{field}}', {
        index: validation.index,
        field: validation.field,
      });
    default:
      return t('JSON 格式不正确');
  }
};

export function SettingsEditModeToggle({ value, onChange }) {
  const { t } = useTranslation();
  return (
    <Space>
      <Text type='tertiary' size='small'>
        {t('编辑模式')}:
      </Text>
      <RadioGroup
        type='button'
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <Radio value='visual'>{t('可视化编辑')}</Radio>
        <Radio value='json'>{t('JSON编辑')}</Radio>
      </RadioGroup>
    </Space>
  );
}

export function SettingsJsonTextArea({
  value,
  onChange,
  placeholder,
  minRows = 10,
  maxRows = 24,
}) {
  return (
    <TextArea
      value={value}
      placeholder={placeholder}
      autosize={{ minRows, maxRows }}
      style={{ width: '100%' }}
      onChange={onChange}
    />
  );
}
