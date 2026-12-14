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

import React, { useContext, useEffect, useMemo, useRef } from 'react';
import { Banner, Button, Spin } from '@douyinfe/semi-ui';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useTokenKeys } from '../../hooks/chat/useTokenKeys';
import { StatusContext } from '../../context/Status';
import {
  chatLinkRequiresApiKey,
  parseChatConfig,
  resolveChatUrl,
} from '../../helpers/chatLinks';

const Chat2LinkPage = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [statusState] = useContext(StatusContext);
  const redirectedRef = useRef(false);

  const presets = useMemo(() => {
    const serverChats = statusState?.status?.chats;
    if (serverChats !== undefined) {
      return parseChatConfig(serverChats);
    }
    return parseChatConfig(localStorage.getItem('chats'));
  }, [statusState?.status?.chats]);

  const firstWebPreset = useMemo(
    () => presets.find((preset) => preset.type === 'web'),
    [presets],
  );
  const requiresApiKey = Boolean(
    firstWebPreset && chatLinkRequiresApiKey(firstWebPreset.url),
  );

  const { keys, serverAddress, isLoading } = useTokenKeys(
    undefined,
    Boolean(firstWebPreset && requiresApiKey),
  );

  const redirectUrl = useMemo(() => {
    if (!firstWebPreset) return '';
    if (requiresApiKey && keys.length === 0) return '';
    return resolveChatUrl({
      template: firstWebPreset.url,
      apiKey: requiresApiKey ? keys[0] : '',
      serverAddress,
    });
  }, [firstWebPreset, keys, requiresApiKey, serverAddress]);

  useEffect(() => {
    if (redirectUrl && !redirectedRef.current) {
      redirectedRef.current = true;
      window.location.href = redirectUrl;
    }
  }, [redirectUrl]);

  const statusLoaded = Boolean(statusState?.status);

  if (!firstWebPreset) {
    if (!statusLoaded) {
      return (
        <div className='mt-[60px] px-2 flex flex-col items-center'>
          <Spin size='large' />
          <p className='mt-2'>{t('正在加载，请稍候...')}</p>
        </div>
      );
    }
    return (
      <div className='mt-[60px] px-4 flex flex-col items-center gap-3'>
        <div className='max-w-xl w-full'>
          <Banner
            type='danger'
            description={
              presets.length > 0
                ? t('未配置可用的 Web 聊天预设，请管理员检查「聊天设置」。')
                : t('未配置可用的聊天预设，请管理员检查「聊天设置」。')
            }
          />
        </div>
        <Button theme='solid' onClick={() => navigate('/dashboard')}>
          {t('返回看板')}
        </Button>
      </div>
    );
  }

  if (requiresApiKey && !isLoading && keys.length === 0) {
    return (
      <div className='mt-[60px] px-4 flex flex-col items-center gap-3'>
        <div className='max-w-xl w-full'>
          <Banner
            type='danger'
            description={t('暂无可用令牌，请先创建或启用一个令牌。')}
          />
        </div>
        <Button theme='solid' onClick={() => navigate('/token')}>
          {t('前往令牌管理')}
        </Button>
      </div>
    );
  }

  if (!redirectUrl && !isLoading) {
    return (
      <div className='mt-[60px] px-4 flex flex-col items-center gap-3'>
        <div className='max-w-xl w-full'>
          <Banner
            type='danger'
            description={t('无法生成聊天链接，请检查服务器地址与预设配置。')}
          />
        </div>
        <Button onClick={() => navigate('/dashboard')}>
          {t('返回看板')}
        </Button>
      </div>
    );
  }

  return (
    <div className='mt-[60px] px-2 flex flex-col items-center'>
      <Spin size='large' />
      <h3 className='mt-2'>{t('正在加载，请稍候...')}</h3>
    </div>
  );
};

export default Chat2LinkPage;
