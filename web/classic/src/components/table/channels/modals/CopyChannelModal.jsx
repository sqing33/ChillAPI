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
import { Input, Modal, Switch, Typography } from '@douyinfe/semi-ui';
import { useTranslation } from 'react-i18next';

const CopyChannelModal = ({
  visible,
  channel,
  existingNames = [],
  onCancel,
  onConfirm,
  loading = false,
}) => {
  const { t } = useTranslation();
  const [suffix, setSuffix] = useState('_copy');
  const [resetBalance, setResetBalance] = useState(true);

  useEffect(() => {
    if (visible) {
      setSuffix('_copy');
      setResetBalance(true);
    }
  }, [visible]);

  const newName = useMemo(
    () => (channel?.name ? `${channel.name}${suffix}` : ''),
    [channel, suffix],
  );
  const trimmedName = newName.trim();
  const duplicate = !!trimmedName && existingNames.includes(trimmedName);
  const invalid = !trimmedName || duplicate;

  return (
    <Modal
      title={t('复制渠道')}
      visible={visible}
      onCancel={onCancel}
      onOk={() =>
        onConfirm?.({
          suffix,
          reset_balance: resetBalance,
        })
      }
      okText={t('复制')}
      cancelText={t('取消')}
      confirmLoading={loading}
      okButtonProps={{ disabled: invalid }}
    >
      <div className='flex flex-col gap-4 py-2'>
        <Typography.Text type='tertiary'>
          {t('将创建以下渠道的副本：')}
          <strong>{channel?.name}</strong>
        </Typography.Text>
        <div>
          <div className='mb-1 text-sm font-medium'>{t('名称后缀')}</div>
          <Input
            value={suffix}
            placeholder='_copy'
            onChange={setSuffix}
            disabled={loading}
          />
          <div className='mt-1 text-xs text-gray-500'>
            {t('新名称将为：')} {newName}
          </div>
        </div>
        <div className='flex items-center gap-2'>
          <Switch
            checked={resetBalance}
            onChange={setResetBalance}
            disabled={loading}
          />
          <span>{t('重置余额与已用额度')}</span>
        </div>
        {duplicate && (
          <Typography.Text type='danger'>
            {t('已存在同名渠道，请修改名称后缀')}
          </Typography.Text>
        )}
      </div>
    </Modal>
  );
};

export default CopyChannelModal;
