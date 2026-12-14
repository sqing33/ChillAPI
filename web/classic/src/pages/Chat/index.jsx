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

import React, { useContext, useMemo } from 'react';
import { useTokenKeys } from '../../hooks/chat/useTokenKeys';
import { Banner, Button, Spin } from '@douyinfe/semi-ui';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { StatusContext } from '../../context/Status';
import {
  chatLinkRequiresApiKey,
  parseChatConfig,
  resolveChatUrl,
} from '../../helpers/chatLinks';

const ChatPage = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id } = useParams();
  const [statusState] = useContext(StatusContext);

  const presets = useMemo(() => {
    const serverChats = statusState?.status?.chats;
    if (serverChats !== undefined) {
      return parseChatConfig(serverChats);
    }
    return parseChatConfig(localStorage.getItem('chats'));
  }, [statusState?.status?.chats]);

  const preset = useMemo(() => {
    if (id === undefined || id === '') return undefined;
    const index = Number(id);
    if (!Number.isInteger(index) || index < 0) return undefined;
    return presets[index];
  }, [id, presets]);

  const isWebLink = preset?.type === 'web';
  const requiresApiKey = useMemo(
    () => isWebLink && chatLinkRequiresApiKey(preset?.url || ''),
    [isWebLink, preset],
  );

  const { keys, serverAddress, isLoading } = useTokenKeys(
    id,
    Boolean(isWebLink && requiresApiKey),
  );

  const iframeSrc = useMemo(() => {
    if (!isWebLink || !preset) return '';
    if (requiresApiKey && keys.length === 0) return '';
    return resolveChatUrl({
      template: preset.url,
      apiKey: requiresApiKey ? keys[0] : '',
      serverAddress,
    });
  }, [isWebLink, keys, preset, requiresApiKey, serverAddress]);

  if (!preset) {
    return (
      <div className='fixed inset-0 w-screen h-screen flex items-center justify-center bg-white/80 z-[1000] mt-[60px] px-4'>
        <div className='max-w-xl w-full flex flex-col gap-3 items-center text-center'>
          <Banner
            type='danger'
            description={t('聊天预设不存在或已被移除，请从侧栏重新选择。')}
          />
          <Button theme='solid' onClick={() => navigate('/dashboard')}>
            {t('返回看板')}
          </Button>
        </div>
      </div>
    );
  }

  if (!isWebLink) {
    return (
      <div className='fixed inset-0 w-screen h-screen flex items-center justify-center bg-white/80 z-[1000] mt-[60px] px-4'>
        <div className='max-w-xl w-full flex flex-col gap-3 items-center text-center'>
          <Banner
            type='info'
            description={
              <div>
                <div>{preset.name}</div>
                <div>
                  {t('该预设为外部客户端链接，请从侧栏或 API Key 操作中打开。')}
                </div>
              </div>
            }
          />
          <Button onClick={() => navigate('/dashboard')}>
            {t('返回看板')}
          </Button>
        </div>
      </div>
    );
  }

  if (requiresApiKey && !isLoading && keys.length === 0) {
    return (
      <div className='fixed inset-0 w-screen h-screen flex items-center justify-center bg-white/80 z-[1000] mt-[60px] px-4'>
        <div className='max-w-xl w-full flex flex-col gap-3 items-center text-center'>
          <Banner
            type='danger'
            description={t('暂无可用令牌，请先创建或启用一个令牌。')}
          />
          <Button theme='solid' onClick={() => navigate('/token')}>
            {t('前往令牌管理')}
          </Button>
        </div>
      </div>
    );
  }

  if (isLoading && !iframeSrc) {
    return (
      <div className='fixed inset-0 w-screen h-screen flex items-center justify-center bg-white/80 z-[1000] mt-[60px]'>
        <div className='flex flex-col items-center'>
          <Spin size='large' spinning={true} tip={null} />
          <span
            className='whitespace-nowrap mt-2 text-center'
            style={{ color: 'var(--semi-color-primary)' }}
          >
            {t('正在跳转...')}
          </span>
        </div>
      </div>
    );
  }

  if (!iframeSrc) {
    return (
      <div className='fixed inset-0 w-screen h-screen flex items-center justify-center bg-white/80 z-[1000] mt-[60px] px-4'>
        <div className='max-w-xl w-full flex flex-col gap-3 items-center text-center'>
          <Banner
            type='danger'
            description={t('无法生成聊天链接，请检查服务器地址与预设配置。')}
          />
          <Button onClick={() => navigate('/dashboard')}>
            {t('返回看板')}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <iframe
      src={iframeSrc}
      style={{
        width: '100%',
        height: 'calc(100vh - 64px)',
        border: 'none',
        marginTop: '64px',
      }}
      title='Token Frame'
      allow='camera;microphone'
    />
  );
};

export default ChatPage;
