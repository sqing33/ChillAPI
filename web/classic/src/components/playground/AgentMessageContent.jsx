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
import { Typography } from '@douyinfe/semi-ui';
import { Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import MarkdownRenderer from '../common/markdown/MarkdownRenderer';
import AgentToolCard from './AgentToolCard';

const { Text } = Typography;

/**
 * Assistant message in the agent transcript: streamed text plus the tool
 * cards it produced. Reuses the shared markdown renderer so code blocks,
 * tables and math behave exactly like the rest of the console.
 */
const AgentMessageContent = ({ message, onEditImage }) => {
  const { t } = useTranslation();
  const isStreaming =
    message.status === 'loading' || message.status === 'incomplete';
  const calls = message.toolCalls || [];

  if (message.status === 'error') {
    return (
      <div
        className='rounded-lg p-3'
        style={{ background: 'var(--semi-color-danger-light-default)' }}
      >
        <Text type='danger'>{message.error || t('请求发生错误')}</Text>
      </div>
    );
  }

  return (
    <div className='flex flex-col'>
      {message.content ? (
        <MarkdownRenderer content={message.content} />
      ) : (
        isStreaming && (
          <Text type='tertiary' size='small'>
            <Loader2 className='inline animate-spin mr-1' size={13} />
            {t('思考中')}
          </Text>
        )
      )}
      {calls.map((call) => (
        <AgentToolCard call={call} key={call.id} onEditImage={onEditImage} />
      ))}
    </div>
  );
};

export default AgentMessageContent;
