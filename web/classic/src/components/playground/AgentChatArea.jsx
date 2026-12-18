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
import { Chat, Tag, Typography } from '@douyinfe/semi-ui';
import { Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import AgentMessageContent from './AgentMessageContent';
import { AgentPendingConfirm } from './AgentToolCard';

const { Text } = Typography;

/**
 * Chat surface for the playground agent. Composes Semi's Chat primitive (the
 * same one the classic playground uses) so input handling, stop-generation and
 * scrolling behavior stay consistent, while messages are rendered through the
 * tool-aware content component.
 */
const AgentChatArea = ({
  messages,
  running,
  pendingConfirm,
  notice,
  roleInfo,
  onSend,
  onStop,
  onClear,
  onConfirmTool,
  onCancelTool,
  onEditImage,
  isMobile,
}) => {
  const { t } = useTranslation();

  const renderContent = ({ message, className }) => {
    if (message.role === 'user') {
      return (
        <Text className={className} style={{ wordBreak: 'break-word' }}>
          {message.content}
        </Text>
      );
    }
    return (
      <div className={className}>
        <AgentMessageContent message={message} onEditImage={onEditImage} />
      </div>
    );
  };

  return (
    <div className='flex h-full min-h-0 flex-col'>
      <div
        className='flex items-center justify-between gap-2 px-4 py-3 border-b'
        style={{ borderColor: 'var(--semi-color-border)' }}
      >
        <div className='flex items-center gap-2'>
          <Sparkles size={16} style={{ color: 'var(--semi-color-primary)' }} />
          <Text strong>{t('清荫代理台')}</Text>
          <Tag color='light-blue' size='small' type='light'>
            {t('对话即生成')}
          </Tag>
        </div>
        <Text size='small' type='tertiary'>
          {t('对话与图片仅保存在当前浏览器')}
        </Text>
      </div>

      {notice && (
        <div className='px-4 pt-2'>
          <Text size='small' type='warning'>
            {notice}
          </Text>
        </div>
      )}

      <div className='min-h-0 flex-1 overflow-hidden'>
        <Chat
          chatBoxRenderConfig={{
            renderChatBoxContent: renderContent,
            renderChatBoxTitle: () => null,
            renderChatBoxAction: () => null,
          }}
          chats={messages}
          className='h-full'
          onClear={onClear}
          onMessageSend={onSend}
          onStopGenerator={onStop}
          placeholder={t('描述你想要的画面，或让它改上一张图…')}
          roleConfig={roleInfo}
          showClearContext
          showStopGenerate={running}
          style={{ height: '100%', maxWidth: '100%', overflow: 'hidden' }}
        />
      </div>

      {pendingConfirm && (
        <div className={isMobile ? 'px-2' : 'px-4'}>
          <AgentPendingConfirm
            call={pendingConfirm}
            onCancel={onCancelTool}
            onConfirm={onConfirmTool}
          />
        </div>
      )}
    </div>
  );
};

export default AgentChatArea;
