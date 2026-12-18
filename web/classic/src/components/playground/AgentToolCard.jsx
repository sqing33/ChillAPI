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

import React, { useEffect, useState } from 'react';
import { Button, Tag, Typography } from '@douyinfe/semi-ui';
import { Download, Image as ImageIcon, PencilLine, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { getAgentImage } from '../../helpers/agentImageStore';

const { Text } = Typography;

const STATUS_TAGS = {
  pending: { color: 'grey', label: '准备中' },
  running: { color: 'blue', label: '生成中' },
  done: { color: 'green', label: '已完成' },
  error: { color: 'red', label: '失败' },
  canceled: { color: 'orange', label: '已取消' },
};

const downloadDataUrl = (dataUrl, name) => {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

const EXTENSION_BY_MIME = {
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

const downloadName = (imageId, mime) =>
  `agent-${imageId}.${EXTENSION_BY_MIME[mime] || 'png'}`;

/**
 * Resolves one stored image id into a data URL. Transcripts only carry ids so
 * the persisted message list never contains multi-megabyte base64 payloads.
 */
const AgentImageTile = ({ image, prompt, onEditImage }) => {
  const { t } = useTranslation();
  const [state, setState] = useState('loading');
  const [mime, setMime] = useState('');

  useEffect(() => {
    let cancelled = false;
    if (!image?.id) {
      setState('missing');
      return undefined;
    }
    setState('loading');
    getAgentImage(image.id).then((record) => {
      if (cancelled) return;
      setState(record?.dataUrl ? record.dataUrl : 'missing');
      setMime(record?.mime || '');
    });
    return () => {
      cancelled = true;
    };
  }, [image?.id]);

  const dataUrl = state === 'missing' || state === 'loading' ? '' : state;

  return (
    <div
      className='flex flex-col gap-1 overflow-hidden rounded-lg'
      style={{ border: '1px solid var(--semi-color-border)' }}
    >
      {dataUrl ? (
        <img
          alt={prompt || ''}
          className='w-full object-cover'
          src={dataUrl}
          style={{ aspectRatio: '1 / 1' }}
        />
      ) : (
        <div
          className='flex items-center justify-center'
          style={{
            aspectRatio: '1 / 1',
            background: 'var(--semi-color-fill-1)',
          }}
        >
          <Text size='small' type='tertiary'>
            {state === 'missing' ? t('图片已从本机清理') : t('图片加载中')}
          </Text>
        </div>
      )}
      <div className='flex items-center justify-between gap-1 px-1 pb-1'>
        <Button
          disabled={!dataUrl}
          icon={<PencilLine size={13} />}
          onClick={() => onEditImage?.(image.id)}
          size='small'
          theme='borderless'
          type='primary'
        >
          {t('再改这张')}
        </Button>
        <Button
          disabled={!dataUrl}
          icon={<Download size={13} />}
          onClick={() => downloadDataUrl(dataUrl, downloadName(image.id, mime))}
          size='small'
          theme='borderless'
          type='tertiary'
        />
      </div>
    </div>
  );
};

/**
 * One tool invocation rendered inline in the agent transcript: what was asked,
 * what state it is in, and the images it produced.
 */
const AgentToolCard = ({ call, onEditImage }) => {
  const { t } = useTranslation();
  const status = STATUS_TAGS[call.status] || STATUS_TAGS.pending;
  const args = call.args || {};
  const isEdit = call.name === 'edit_image';
  const images = call.images || [];

  return (
    <div
      className='rounded-xl border p-3 my-2'
      style={{
        borderColor: 'var(--semi-color-border)',
        background: 'var(--semi-color-fill-0)',
      }}
    >
      <div className='flex items-center justify-between gap-2 flex-wrap'>
        <div className='flex items-center gap-2 min-w-0'>
          <ImageIcon size={15} style={{ color: 'var(--semi-color-text-2)' }} />
          <Text strong>{isEdit ? t('编辑图片') : t('生成图片')}</Text>
          {args.aspect_ratio && (
            <Text size='small' type='tertiary'>
              {args.aspect_ratio}
            </Text>
          )}
          {!isEdit && args.count > 1 && (
            <Text size='small' type='tertiary'>
              ×{args.count}
            </Text>
          )}
        </div>
        <Tag color={status.color} size='small' type='light'>
          {t(status.label)}
        </Tag>
      </div>

      {args.prompt && (
        <Text
          className='block mt-2'
          ellipsis={{ showTooltip: true, rows: 2 }}
          size='small'
          type='secondary'
        >
          {args.prompt}
        </Text>
      )}

      {call.error && (
        <Text className='block mt-2' size='small' type='danger'>
          {call.error}
        </Text>
      )}

      {images.length > 0 && (
        <div
          className='mt-3 grid gap-2'
          style={{
            gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))',
          }}
        >
          {images.map((image) => (
            <AgentImageTile
              image={image}
              key={image.id}
              onEditImage={onEditImage}
              prompt={args.prompt}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export const AgentPendingConfirm = ({ call, onConfirm, onCancel }) => {
  const { t } = useTranslation();
  const args = call?.args || {};
  const isEdit = call?.name === 'edit_image';

  return (
    <div
      className='rounded-xl border p-3 my-2'
      style={{
        borderColor: 'var(--semi-color-warning)',
        background: 'var(--semi-color-warning-light-default)',
      }}
    >
      <div className='flex items-center gap-2'>
        <Text strong>
          {isEdit ? t('确认编辑这张图片？') : t('确认生成图片？')}
        </Text>
      </div>
      {args.prompt && (
        <Text className='block mt-2' size='small' type='secondary'>
          {args.prompt}
        </Text>
      )}
      <Text className='block mt-1' size='small' type='tertiary'>
        {t('比例')} {args.aspect_ratio || '-'}
        {!isEdit && args.count > 1 ? ` · ${t('数量')} ${args.count}` : ''}
      </Text>
      <div className='mt-3 flex items-center gap-2'>
        <Button
          icon={<X size={14} />}
          onClick={onCancel}
          theme='borderless'
          type='tertiary'
        >
          {t('取消')}
        </Button>
        <Button onClick={onConfirm} theme='solid' type='primary'>
          {t('开始生成')}
        </Button>
      </div>
    </div>
  );
};

export default AgentToolCard;
