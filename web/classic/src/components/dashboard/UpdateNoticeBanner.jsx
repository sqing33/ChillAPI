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
import { Banner, Button, Space, Spin, Typography } from '@douyinfe/semi-ui';
import { IconRefresh } from '@douyinfe/semi-icons';
import { getSystemReleaseUrl } from '../system-update/releases';
import SystemUpdateDialog from '../system-update/SystemUpdateDialog';
import { useSystemUpdate } from '../system-update/useSystemUpdate';

const UpdateNoticeBanner = ({ isAdminUser, currentVersion, t }) => {
  const update = useSystemUpdate();
  const [dialogVisible, setDialogVisible] = useState(false);

  if (!isAdminUser && !update.isAdmin) return null;
  if (!update.shouldNotify || !update.release) return null;

  const release = update.release;
  const releaseUrl = getSystemReleaseUrl(release);
  const versionLabel =
    update.currentVersion || currentVersion || t('未知');

  return (
    <>
      <Banner
        type='info'
        closeIcon={null}
        className='!mb-4'
        description={
          <Space wrap>
            <span>
              {t('发现新版本')}{' '}
              <Typography.Text strong>{release.tag_name}</Typography.Text>
              {t('（当前版本 {{version}}）', { version: versionLabel })}
            </span>
            <Button
              size='small'
              theme='solid'
              onClick={() =>
                window.open(releaseUrl, '_blank', 'noopener,noreferrer')
              }
            >
              {t('查看更新')}
            </Button>
            <Button size='small' onClick={() => setDialogVisible(true)}>
              {t('更新详情')}
            </Button>
            <Button size='small' onClick={() => update.setIgnored(true)}>
              {t('忽略此版本')}
            </Button>
            <Button
              size='small'
              icon={update.checking ? <Spin size='small' /> : <IconRefresh />}
              onClick={() => update.checkNow()}
            >
              {t('检查更新')}
            </Button>
          </Space>
        }
      />
      <SystemUpdateDialog
        visible={dialogVisible}
        onClose={() => setDialogVisible(false)}
        update={update}
        t={t}
      />
    </>
  );
};

export default UpdateNoticeBanner;
