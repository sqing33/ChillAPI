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
import { Modal, Typography } from '@douyinfe/semi-ui';
import { marked } from 'marked';

const { Text } = Typography;

const AnnouncementDetailModal = ({ announcement, visible, onClose, t }) => {
  const contentHtml = announcement?.content
    ? marked.parse(announcement.content)
    : '';
  const extraHtml = announcement?.extra
    ? marked.parse(announcement.extra)
    : '';

  return (
    <Modal
      title={t('公告详情')}
      visible={visible}
      onCancel={onClose}
      footer={null}
      width={520}
    >
      <div className='space-y-4 max-h-[60vh] overflow-y-auto pr-1'>
        {announcement?.time ? (
          <Text type='tertiary' size='small'>
            {t('发布时间：')}
            {announcement.relative
              ? `${announcement.relative} `
              : ''}
            {announcement.time}
          </Text>
        ) : null}
        {announcement?.content ? (
          <div>
            <div className='text-sm font-medium mb-1'>{t('内容')}</div>
            <div
              className='text-sm break-words announcement-detail-content'
              dangerouslySetInnerHTML={{ __html: contentHtml }}
            />
          </div>
        ) : null}
        {announcement?.extra ? (
          <div>
            <div className='text-sm font-medium mb-1'>
              {t('补充信息')}
            </div>
            <div
              className='text-xs semi-text-tertiary break-words'
              dangerouslySetInnerHTML={{ __html: extraHtml }}
            />
          </div>
        ) : null}
      </div>
    </Modal>
  );
};

export default AnnouncementDetailModal;
