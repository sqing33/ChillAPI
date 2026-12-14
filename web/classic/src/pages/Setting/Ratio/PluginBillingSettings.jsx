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
  Input,
  Radio,
  RadioGroup,
  Table,
  Tag,
  TextArea,
  Typography,
} from '@douyinfe/semi-ui';
import { IconDelete, IconPlus } from '@douyinfe/semi-icons';
import { useTranslation } from 'react-i18next';
import { API, showError, showSuccess } from '../../../helpers';

const { Text } = Typography;

const OPTION_KEY = 'billing_setting.plugin_billing_expr';

function parseExpressionMap(raw) {
  if (!raw) return {};
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const result = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === 'string') result[key] = value;
    }
    return result;
  } catch {
    return {};
  }
}

function objectToRows(map) {
  return Object.entries(map).map(([key, expression], index) => {
    const separator = key.indexOf('::');
    return {
      id: index,
      pluginKey: separator >= 0 ? key.slice(0, separator) : key,
      model: separator >= 0 ? key.slice(separator + 2) : '',
      expression,
    };
  });
}

function rowsToObject(rows) {
  const result = {};
  for (const row of rows) {
    const pluginKey = (row.pluginKey || '').trim();
    const model = (row.model || '').trim();
    const expression = (row.expression || '').trim();
    if (!pluginKey || !model || !expression) continue;
    result[pluginKey + '::' + model] = expression;
  }
  return result;
}

export default function PluginBillingSettings({ options, refresh }) {
  const { t } = useTranslation();
  const [rows, setRows] = useState([]);
  const [mode, setMode] = useState('visual');
  const [jsonText, setJsonText] = useState('{}');
  const [jsonError, setJsonError] = useState('');
  const [saving, setSaving] = useState(false);
  const [pluginOptions, setPluginOptions] = useState([]);

  useEffect(() => {
    const map = parseExpressionMap(options?.[OPTION_KEY]);
    setRows(objectToRows(map));
    setJsonText(JSON.stringify(map, null, 2));
    setJsonError('');
  }, [options]);

  useEffect(() => {
    API.get('/api/task_plugin_options', { skipErrorHandler: true })
      .then((res) => {
        if (res.data?.success && Array.isArray(res.data.data)) {
          setPluginOptions(res.data.data);
        }
      })
      .catch(() => {
        // 无插件管理权限时仍允许手动填写插件 Key
      });
  }, []);

  const pluginKeys = useMemo(
    () =>
      pluginOptions.map((item) => ({
        value: item.key,
        label: item.name ? item.name + ' (' + item.key + ')' : item.key,
      })),
    [pluginOptions],
  );

  const modelOptionsByPlugin = useMemo(() => {
    const result = {};
    for (const item of pluginOptions) {
      const models = Array.isArray(item.models) ? item.models : [];
      result[item.key] = models.map((model) => String(model));
    }
    return result;
  }, [pluginOptions]);

  const syncToJson = (nextRows) => {
    setRows(nextRows);
    setJsonText(JSON.stringify(rowsToObject(nextRows), null, 2));
    setJsonError('');
  };

  const syncToVisual = (text) => {
    setJsonText(text);
    try {
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        setJsonError(t('JSON 必须是对象'));
        return;
      }
      for (const value of Object.values(parsed)) {
        if (typeof value !== 'string') {
          setJsonError(t('表达式值必须是字符串'));
          return;
        }
      }
      setRows(objectToRows(parsed));
      setJsonError('');
    } catch (e) {
      setJsonError(e.message);
    }
  };

  const updateRow = (id, field, value) => {
    syncToJson(rows.map((row) => (row.id === id ? { ...row, [field]: value } : row)));
  };

  const addRow = () => {
    const firstPlugin = pluginOptions[0];
    syncToJson([
      ...rows,
      {
        id: Date.now(),
        pluginKey: firstPlugin ? firstPlugin.key : '',
        model: '',
        expression: '',
      },
    ]);
  };

  const removeRow = (id) => {
    syncToJson(rows.filter((row) => row.id !== id));
  };

  const handleSave = async () => {
    let payload;
    if (mode === 'json') {
      if (jsonError) return;
      try {
        const parsed = JSON.parse(jsonText || '{}');
        payload = rowsToObject(objectToRows(parsed));
      } catch (e) {
        setJsonError(e.message);
        return;
      }
    } else {
      payload = rowsToObject(rows);
    }
    setSaving(true);
    try {
      const res = await API.put('/api/option/', {
        key: OPTION_KEY,
        value: JSON.stringify(payload),
      });
      if (res.data.success) {
        showSuccess(t('保存成功'));
        setRows(objectToRows(payload));
        setJsonText(JSON.stringify(payload, null, 2));
        setJsonError('');
        if (typeof refresh === 'function') refresh();
      } else {
        showError(res.data.message || t('保存失败'));
      }
    } catch (e) {
      showError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      title: t('插件 Key'),
      dataIndex: 'pluginKey',
      width: 200,
      render: (val, record) => (
        <>
          <Input
            value={val}
            placeholder='my-task-plugin'
            onChange={(v) => updateRow(record.id, 'pluginKey', v)}
          />
          {pluginKeys.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
              {pluginKeys.slice(0, 6).map((option) => (
                <Tag
                  key={option.value}
                  size='small'
                  color={val === option.value ? 'blue' : 'grey'}
                  onClick={() => updateRow(record.id, 'pluginKey', option.value)}
                  style={{ cursor: 'pointer' }}
                >
                  {option.value}
                </Tag>
              ))}
            </div>
          )}
        </>
      ),
    },
    {
      title: t('模型'),
      dataIndex: 'model',
      width: 190,
      render: (val, record) => {
        const suggestions = modelOptionsByPlugin[record.pluginKey] || [];
        return (
          <>
            <Input
              value={val}
              placeholder='gpt-4o'
              onChange={(v) => updateRow(record.id, 'model', v)}
            />
            {suggestions.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
                {suggestions.slice(0, 6).map((model) => (
                  <Tag
                    key={model}
                    size='small'
                    color={val === model ? 'blue' : 'grey'}
                    onClick={() => updateRow(record.id, 'model', model)}
                    style={{ cursor: 'pointer' }}
                  >
                    {model}
                  </Tag>
                ))}
              </div>
            )}
          </>
        );
      },
    },
    {
      title: t('计费表达式'),
      dataIndex: 'expression',
      render: (val, record) => (
        <TextArea
          value={val}
          placeholder='tier("base", 0.1 + u("output_tokens") * 2 / 1000000)'
          onChange={(v) => updateRow(record.id, 'expression', v)}
          autosize={{ minRows: 2, maxRows: 8 }}
          style={{ fontFamily: 'monospace', fontSize: 13 }}
        />
      ),
    },
    {
      title: t('操作'),
      width: 60,
      render: (_, record) => (
        <Button
          icon={<IconDelete />}
          type='danger'
          theme='borderless'
          size='small'
          onClick={() => removeRow(record.id)}
        />
      ),
    },
  ];

  return (
    <div style={{ maxWidth: 900 }}>
      <Banner
        type='info'
        description={
          <>
            <div>
              {t(
                '为任务/提供方插件按模型配置独立计费表达式，键格式为「插件 Key::模型名」，优先于模型级表达式生效。',
              )}
            </div>
            <div style={{ marginTop: 4 }}>
              <Text strong>{t('表达式示例')}：</Text>
              <code>tier(&quot;base&quot;, 0.1)</code>、
              <code>tier(&quot;base&quot;, 0.1 + u(&quot;output_tokens&quot;) * 2 / 1000000)</code>、
              <code>u(&quot;resolution&quot;) == &quot;1080p&quot; ? tier(&quot;1080p&quot;, 0.5) : tier(&quot;base&quot;, 0.2)</code>
            </div>
            <div style={{ marginTop: 4 }}>
              {t('token 用量字段单价按每百万 token 计，其余用量字段按字段单位直接相乘。')}
            </div>
          </>
        }
        style={{ marginBottom: 16 }}
      />

      <RadioGroup
        type='button'
        size='small'
        value={mode}
        onChange={(e) => setMode(e.target.value)}
        style={{ marginBottom: 12 }}
      >
        <Radio value='visual'>{t('可视化')}</Radio>
        <Radio value='json'>JSON</Radio>
      </RadioGroup>

      {mode === 'visual' ? (
        <>
          <Table
            dataSource={rows}
            columns={columns}
            pagination={false}
            size='small'
            rowKey='id'
            empty={t('暂无插件计费规则')}
          />
          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <Button icon={<IconPlus />} onClick={addRow}>
              {t('添加规则')}
            </Button>
          </div>
        </>
      ) : (
        <>
          <TextArea
            value={jsonText}
            onChange={syncToVisual}
            autosize={{ minRows: 10, maxRows: 24 }}
            style={{ fontFamily: 'monospace', fontSize: 13 }}
          />
          {jsonError && (
            <Text type='danger' size='small' style={{ display: 'block', marginTop: 4 }}>
              {jsonError}
            </Text>
          )}
        </>
      )}

      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
        <Button
          theme='solid'
          type='primary'
          loading={saving}
          disabled={mode === 'json' && !!jsonError}
          onClick={handleSave}
        >
          {t('保存')}
        </Button>
      </div>
    </div>
  );
}
