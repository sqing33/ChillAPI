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

import { useEffect, useState } from 'react';
import {
  Banner,
  Button,
  Empty,
  Modal,
  Spin,
  Tag,
  Typography,
} from '@douyinfe/semi-ui';
import { useTranslation } from 'react-i18next';
import { API } from '../../../../helpers';

const { Text } = Typography;

const TYPE_LABELS = {
  image: '图片',
  video: '视频',
  audio: '音频',
  file: '文件',
};

const ArtifactPreview = ({ artifact, t }) => {
  const url = artifact.content_url;
  if (artifact.type === 'image') {
    return (
      <img
        src={url}
        alt={artifact.key}
        loading='lazy'
        style={{ maxWidth: '100%', maxHeight: 360, borderRadius: 8 }}
      />
    );
  }
  if (artifact.type === 'video') {
    return (
      <video
        src={url}
        controls
        preload='metadata'
        style={{ width: '100%', maxHeight: 360, borderRadius: 8, background: '#000' }}
      />
    );
  }
  if (artifact.type === 'audio') {
    return <audio src={url} controls preload='none' style={{ width: '100%' }} />;
  }
  return (
    <Button
      component='a'
      href={url}
      target='_blank'
      rel='noopener noreferrer'
      size='small'
    >
      {t('打开文件')}
    </Button>
  );
};

const TaskArtifactsModal = ({ isModalOpen, setIsModalOpen, taskId }) => {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [artifacts, setArtifacts] = useState([]);
  const [legacyContentUrl, setLegacyContentUrl] = useState('');
  const [legacyAudioClips, setLegacyAudioClips] = useState([]);

  useEffect(() => {
    if (!isModalOpen || !taskId) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    setArtifacts([]);
    setLegacyContentUrl('');
    setLegacyAudioClips([]);
    API.get(`/api/task/${encodeURIComponent(taskId)}/artifacts`)
      .then((res) => {
        if (cancelled) return;
        const { success, message, data } = res.data || {};
        if (!success) {
          setError(message || t('加载任务产物失败'));
          return;
        }
        setArtifacts(Array.isArray(data?.artifacts) ? data.artifacts : []);
        setLegacyContentUrl(
          typeof data?.legacy_content_url === 'string'
            ? data.legacy_content_url
            : '',
        );
        setLegacyAudioClips(
          Array.isArray(data?.legacy_audio_clips)
            ? data.legacy_audio_clips
            : [],
        );
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err?.response?.data?.message || t('加载任务产物失败'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isModalOpen, taskId]);

  const hasContent =
    artifacts.length > 0 || legacyContentUrl || legacyAudioClips.length > 0;

  return (
    <Modal
      title={`${t('任务产物')}${taskId ? ` · ${taskId}` : ''}`}
      visible={isModalOpen}
      onCancel={() => setIsModalOpen(false)}
      footer={
        <Button onClick={() => setIsModalOpen(false)}>{t('关闭')}</Button>
      }
      width={860}
    >
      <div className='max-h-[70vh] overflow-y-auto pr-1'>
        {loading ? (
          <div className='flex justify-center py-12'>
            <Spin size='large' />
          </div>
        ) : null}
        {!loading && error ? (
          <Banner type='danger' closeIcon={null} description={error} />
        ) : null}
        {!loading && !error && !hasContent ? (
          <Empty description={t('暂无产物')} />
        ) : null}
        {!loading && !error && hasContent ? (
          <div className='space-y-4'>
            {artifacts.length > 0 ? (
              <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
                {artifacts.map((artifact) => (
                  <div
                    key={artifact.key}
                    className='space-y-2 rounded-lg border p-3'
                  >
                    <div className='flex flex-wrap items-center gap-2'>
                      <Tag size='small' shape='circle' color='blue'>
                        {t(TYPE_LABELS[artifact.type] || artifact.type)}
                      </Tag>
                      <Text className='break-all font-mono text-xs'>
                        {artifact.key}
                      </Text>
                      <a
                        href={artifact.content_url}
                        target='_blank'
                        rel='noopener noreferrer'
                        className='ml-auto text-xs text-blue-600 underline'
                      >
                        {t('新窗口打开')}
                      </a>
                    </div>
                    <ArtifactPreview artifact={artifact} t={t} />
                  </div>
                ))}
              </div>
            ) : null}
            {legacyContentUrl ? (
              <div className='space-y-2 rounded-lg border p-3'>
                <Text strong>{t('历史视频产物')}</Text>
                <video
                  src={legacyContentUrl}
                  controls
                  preload='metadata'
                  style={{
                    width: '100%',
                    maxHeight: 360,
                    borderRadius: 8,
                    background: '#000',
                  }}
                />
              </div>
            ) : null}
            {legacyAudioClips.length > 0 ? (
              <div className='space-y-2'>
                <Text strong>{t('历史音频产物')}</Text>
                <div className='space-y-2'>
                  {legacyAudioClips.map((clip, index) => (
                    <div
                      key={clip.clip_id || clip.id || index}
                      className='space-y-2 rounded-lg border p-3'
                    >
                      <div className='text-sm'>
                        {clip.title || `#${index + 1}`}
                        {clip.tags ? (
                          <span className='ml-2 text-xs text-gray-400'>
                            {clip.tags}
                          </span>
                        ) : null}
                      </div>
                      {clip.audio_url ? (
                        <audio
                          src={clip.audio_url}
                          controls
                          preload='none'
                          style={{ width: '100%' }}
                        />
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </Modal>
  );
};

export default TaskArtifactsModal;
