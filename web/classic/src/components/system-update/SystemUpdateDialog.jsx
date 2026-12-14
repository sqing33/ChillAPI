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
import {
  Banner,
  Button,
  Modal,
  Tag,
  Typography,
} from '@douyinfe/semi-ui';
import { marked } from 'marked';
import { getSystemReleaseUrl, parseSystemVersion } from './releases';
import { getUpdateErrorMessage } from './useSystemUpdate';

const { Text } = Typography;

const formatPublishedAt = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const pad = (num) => String(num).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

const SystemUpdateDialog = ({ visible, onClose, update, t }) => {
  const translation = t || ((key) => key);
  const release = update.release;
  const snapshot = update.snapshot;
  const releaseUrl = release ? getSystemReleaseUrl(release) : null;
  const isPrerelease =
    release &&
    (release.prerelease ||
      (parseSystemVersion(release.tag_name)?.stage ?? 3) < 3);
  const canIgnore = release && (update.hasUpdate || update.comparison === null);

  let statusText = translation('尚未检查更新');
  if (update.checking) {
    statusText = translation('正在检查更新...');
  } else if (release) {
    if (update.isIgnored) {
      statusText = translation('已忽略此版本');
    } else if (update.comparison === null) {
      statusText = '';
    } else if (update.hasUpdate) {
      statusText = translation('发现新版本：{{version}}', {
        version: release.tag_name,
      });
    } else {
      statusText = translation('当前已是最新版本');
    }
  } else if (snapshot?.lastCheckedAt) {
    statusText = translation('未找到可用版本');
  }

  const releaseNotesHtml =
    visible && release?.body ? marked.parse(release.body) : '';

  const footer = (
    <div className='flex flex-wrap items-center gap-2 w-full'>
      {(canIgnore || update.isIgnored) && (
        <Button
          theme='borderless'
          type='tertiary'
          onClick={() => update.setIgnored(!update.isIgnored)}
        >
          {update.isIgnored
            ? translation('恢复提醒')
            : translation('忽略此版本')}
        </Button>
      )}
      <div className='flex-1' />
      <Button
        theme='outline'
        type='tertiary'
        disabled={update.checking || !update.online}
        onClick={() => update.checkNow()}
      >
        {update.checking
          ? translation('正在检查更新...')
          : translation('重新检查')}
      </Button>
      {releaseUrl && (
        <Button
          theme='solid'
          type='primary'
          onClick={() =>
            window.open(releaseUrl, '_blank', 'noopener,noreferrer')
          }
        >
          {translation('前往 GitHub')}
        </Button>
      )}
    </div>
  );

  return (
    <Modal
      title={translation('系统更新')}
      visible={visible}
      onCancel={onClose}
      footer={footer}
      width={560}
    >
      <div className='space-y-4'>
        <div className='grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm'>
          <div>
            <div className='semi-text-tertiary'>
              {translation('当前版本')}
            </div>
            <div className='font-medium break-all'>
              {update.currentVersion || translation('未知版本')}
            </div>
          </div>
          <div>
            <div className='semi-text-tertiary'>
              {translation('最新版本')}
            </div>
            <div className='flex flex-wrap items-center gap-2 font-medium break-all'>
              {release?.tag_name || translation('未知')}
              {isPrerelease && (
                <Tag color='orange' size='small'>
                  {translation('预发布版本')}
                </Tag>
              )}
            </div>
          </div>
          {release?.published_at && (
            <div>
              <div className='semi-text-tertiary'>
                {translation('发布时间')}
              </div>
              <div>{formatPublishedAt(release.published_at)}</div>
            </div>
          )}
        </div>

        {statusText && (
          <div role='status' aria-live='polite' className='text-sm'>
            {statusText}
          </div>
        )}

        {!update.online && (
          <Banner
            fullMode={false}
            type='warning'
            closeIcon={null}
            description={translation(
              '当前处于离线状态，恢复网络后将自动检查更新。',
            )}
          />
        )}

        {snapshot?.error && (
          <Banner
            fullMode={false}
            type='error'
            closeIcon={null}
            description={
              <div>
                <div>{getUpdateErrorMessage(snapshot.error, translation)}</div>
                {release && (
                  <div className='text-xs mt-1'>
                    {translation('显示上一次成功检查到的版本。')}
                  </div>
                )}
              </div>
            }
          />
        )}

        {visible && release && (
          <div>
            {releaseNotesHtml ? (
              <div
                className='text-sm break-words max-h-[40vh] overflow-y-auto release-notes'
                dangerouslySetInnerHTML={{ __html: releaseNotesHtml }}
              />
            ) : (
              <Text type='tertiary' size='small'>
                {translation('未提供更新说明')}
              </Text>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
};

export default SystemUpdateDialog;
