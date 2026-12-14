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
import {
  Button,
  Empty,
  Input,
  Popconfirm,
  Space,
  Table,
} from '@douyinfe/semi-ui';
import {
  IconDelete,
  IconEdit,
  IconPlus,
  IconSearch,
} from '@douyinfe/semi-icons';
import { useTranslation } from 'react-i18next';
import RateLimitDialog from './RateLimitDialog';

function parseRateLimitObject(value) {
  if (!value || !value.trim()) return {};
  try {
    const parsed = JSON.parse(value);
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      Array.isArray(parsed)
    ) {
      return {};
    }
    return parsed;
  } catch (error) {
    return {};
  }
}

function parseRateLimitEntries(value) {
  const parsed = parseRateLimitObject(value);
  return Object.entries(parsed)
    .map(([groupName, limits]) => {
      if (
        Array.isArray(limits) &&
        limits.length === 2 &&
        typeof limits[0] === 'number' &&
        typeof limits[1] === 'number'
      ) {
        return {
          groupName,
          maxRequests: limits[0],
          maxSuccess: limits[1],
        };
      }
      return null;
    })
    .filter(Boolean);
}

export default function RateLimitVisualEditor({ value, onChange }) {
  const { t } = useTranslation();
  const [searchText, setSearchText] = useState('');
  const [dialogVisible, setDialogVisible] = useState(false);
  const [editData, setEditData] = useState(null);

  const entries = useMemo(() => parseRateLimitEntries(value), [value]);

  const filteredEntries = useMemo(() => {
    if (!searchText) return entries;
    const keyword = searchText.toLowerCase();
    return entries.filter((entry) =>
      entry.groupName.toLowerCase().includes(keyword),
    );
  }, [entries, searchText]);

  const closeDialog = () => {
    setDialogVisible(false);
    setEditData(null);
  };

  const handleAdd = () => {
    setEditData(null);
    setDialogVisible(true);
  };

  const handleEdit = (entry) => {
    setEditData(entry);
    setDialogVisible(true);
  };

  const handleSave = (data) => {
    const parsed = parseRateLimitObject(value);
    if (editData && editData.groupName !== data.groupName) {
      delete parsed[editData.groupName];
    }
    parsed[data.groupName] = [data.maxRequests, data.maxSuccess];
    onChange(JSON.stringify(parsed, null, 2));
    closeDialog();
  };

  const handleDelete = (groupName) => {
    const parsed = parseRateLimitObject(value);
    delete parsed[groupName];
    onChange(JSON.stringify(parsed, null, 2));
  };

  const columns = [
    {
      title: t('分组名称'),
      dataIndex: 'groupName',
      key: 'groupName',
      render: (text) => <span style={{ fontWeight: 600 }}>{text}</span>,
    },
    {
      title: t('最大请求次数（含失败）'),
      dataIndex: 'maxRequests',
      key: 'maxRequests',
      align: 'right',
      render: (value) => (
        <span className='font-mono'>
          {value === 0 ? t('不限制') : value.toLocaleString()}
        </span>
      ),
    },
    {
      title: t('最大成功次数'),
      dataIndex: 'maxSuccess',
      key: 'maxSuccess',
      align: 'right',
      render: (value) => (
        <span className='font-mono'>{value.toLocaleString()}</span>
      ),
    },
    {
      title: t('操作'),
      key: 'actions',
      align: 'right',
      width: 180,
      render: (text, record) => (
        <Space>
          <Button
            icon={<IconEdit />}
            size='small'
            theme='light'
            type='tertiary'
            onClick={() => handleEdit(record)}
          >
            {t('编辑')}
          </Button>
          <Popconfirm
            title={t('确认删除该分组速率限制？')}
            onConfirm={() => handleDelete(record.groupName)}
            position='left'
          >
            <Button
              icon={<IconDelete />}
              size='small'
              theme='light'
              type='danger'
            >
              {t('删除')}
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div className='flex items-center gap-2 mb-3'>
        <Input
          prefix={<IconSearch />}
          placeholder={t('搜索分组名称...')}
          value={searchText}
          onChange={(val) => setSearchText(val)}
          style={{ flex: 1 }}
        />
        <Button
          icon={<IconPlus />}
          theme='solid'
          type='primary'
          onClick={handleAdd}
        >
          {t('添加分组')}
        </Button>
      </div>
      <Table
        columns={columns}
        dataSource={filteredEntries}
        rowKey='groupName'
        pagination={false}
        size='small'
        empty={
          <Empty
            description={
              searchText
                ? t('未找到匹配的分组')
                : t('暂未配置分组速率限制，点击“添加分组”开始配置。')
            }
          />
        }
      />
      <RateLimitDialog
        visible={dialogVisible}
        onCancel={closeDialog}
        onSave={handleSave}
        editData={editData}
      />
    </div>
  );
}
