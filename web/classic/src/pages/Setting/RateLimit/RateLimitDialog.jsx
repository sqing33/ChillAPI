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

import React, { useRef } from 'react';
import { Form, Modal } from '@douyinfe/semi-ui';
import { useTranslation } from 'react-i18next';

const MAX_RATE_LIMIT = 2147483647;

export default function RateLimitDialog({
  visible,
  onCancel,
  onSave,
  editData,
}) {
  const { t } = useTranslation();
  const formApiRef = useRef(null);
  const isEditMode = !!editData;

  const initialValues = editData
    ? {
        groupName: editData.groupName,
        maxRequests: editData.maxRequests,
        maxSuccess: editData.maxSuccess,
      }
    : {
        groupName: '',
        maxRequests: 0,
        maxSuccess: 1,
      };

  const handleOk = async () => {
    try {
      const values = await formApiRef.current.validate();
      const maxRequests = Number(values.maxRequests);
      const maxSuccess = Number(values.maxSuccess);
      onSave({
        groupName: isEditMode
          ? editData.groupName
          : String(values.groupName || '').trim(),
        maxRequests,
        maxSuccess,
      });
    } catch (error) {
      // 表单会展示具体校验错误，这里保持弹窗打开
    }
  };

  const requestValidator = (min) => (rule, value) => {
    if (value === '' || value === null || value === undefined) return false;
    const num = Number(value);
    return (
      Number.isInteger(num) && num >= min && num <= MAX_RATE_LIMIT
    );
  };

  return (
    <Modal
      title={
        isEditMode ? t('编辑分组速率限制') : t('添加分组速率限制')
      }
      visible={visible}
      onOk={handleOk}
      onCancel={onCancel}
      okText={isEditMode ? t('更新') : t('添加')}
      cancelText={t('取消')}
      width={500}
      maskClosable={false}
    >
      {visible ? (
        <Form
          key={isEditMode ? editData.groupName : '__new__'}
          initValues={initialValues}
          getFormApi={(api) => (formApiRef.current = api)}
        >
          <Form.Input
            field='groupName'
            label={t('分组名称')}
            placeholder={t('例如：default、vip、premium')}
            disabled={isEditMode}
            extraText={
              isEditMode
                ? t('编辑时不能修改分组名称。')
                : t('用于标识该分组的唯一名称。')
            }
            rules={[
              {
                required: true,
                message: t('分组名称不能为空'),
              },
              {
                validator: (rule, value) =>
                  typeof value === 'string' && value.trim().length > 0,
                message: t('分组名称不能为空'),
              },
            ]}
          />
          <Form.InputNumber
            field='maxRequests'
            label={t('每周期最多请求次数')}
            min={0}
            max={MAX_RATE_LIMIT}
            step={1}
            precision={0}
            suffix={t('次')}
            style={{ width: '100%' }}
            extraText={t('每周期允许的总请求次数，0 表示不限制。')}
            rules={[
              {
                required: true,
                message: t('必须为 0 到 2147483647 之间的整数'),
              },
              {
                validator: requestValidator(0),
                message: t('必须为 0 到 2147483647 之间的整数'),
              },
            ]}
          />
          <Form.InputNumber
            field='maxSuccess'
            label={t('每周期最多请求完成次数')}
            min={1}
            max={MAX_RATE_LIMIT}
            step={1}
            precision={0}
            suffix={t('次')}
            style={{ width: '100%' }}
            extraText={t('只统计成功的请求次数。')}
            rules={[
              {
                required: true,
                message: t('必须为 1 到 2147483647 之间的整数'),
              },
              {
                validator: requestValidator(1),
                message: t('必须为 1 到 2147483647 之间的整数'),
              },
            ]}
          />
        </Form>
      ) : null}
    </Modal>
  );
}
