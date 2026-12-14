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

import React, { useState } from 'react';
import { Button, Space, Spin, Typography } from '@douyinfe/semi-ui';
import { IconRefresh } from '@douyinfe/semi-icons';
import { useTranslation } from 'react-i18next';
import SystemUpdateDialog from './SystemUpdateDialog';
import {
  getUpdateErrorMessage,
  useSystemUpdate,
} from './useSystemUpdate';

const { Text } = Typography;

const SystemUpdateAction = ({ compact = false }) => {
  const { t } = useTranslation();
  const update = useSystemUpdate();
  const [open, setOpen] = useState(false);

  if (!update.isAdmin) return null;

  const label = update.checking
    ? t('正在检查更新...')
    : update.shouldNotify
      ? t('发现新版本 {{version}}', {
          version: update.release?.tag_name || '',
        })
      : t('检查更新');
  const hasError = Boolean(update.snapshot?.error);

  return (
    <>
      <Space wrap>
        <Button
          theme={update.shouldNotify ? 'solid' : 'outline'}
          type={update.shouldNotify ? 'warning' : 'primary'}
          icon={
            update.checking ? (
              <Spin size='small' />
            ) : (
              <IconRefresh />
            )
          }
          onClick={() => setOpen(true)}
        >
          {label}
        </Button>
        {!compact && update.hasUpdate && update.isIgnored && (
          <Text type='secondary' size='small'>
            {t('已忽略此版本')}
          </Text>
        )}
        {!compact &&
          !update.shouldNotify &&
          !update.hasUpdate &&
          !hasError &&
          update.release &&
          update.currentVersion && (
            <Text type='secondary' size='small'>
              {t('当前已是最新版本')}
            </Text>
          )}
        {!compact && hasError && (
          <Text type='danger' size='small'>
            {getUpdateErrorMessage(update.snapshot.error, t)}
          </Text>
        )}
      </Space>
      <SystemUpdateDialog
        visible={open}
        onClose={() => setOpen(false)}
        update={update}
        t={t}
      />
    </>
  );
};

export default SystemUpdateAction;
