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

import React, { useEffect, useRef, useState } from 'react';
import { Tag, Typography } from '@douyinfe/semi-ui';
import { formatBytes } from './inlineImages';
import { stripInjectedTags } from './qaExtract';

const { Text } = Typography;

const ROLE_META = {
  system: { color: 'grey', label: '系统' },
  developer: { color: 'grey', label: '开发者' },
  user: { color: 'blue', label: '用户' },
  assistant: { color: 'green', label: '助手' },
  tool: { color: 'orange', label: '工具' },
  unknown: { color: 'grey', label: '未知角色' },
};

// 超过该字符数的消息默认折叠，只露出开头，避免 20KB 的系统提示淹没对话。
const COLLAPSE_CHARS = 1200;
const COLLAPSED_HEIGHT = 140;

const PART_TEXT_STYLE = {
  whiteSpace: 'pre-wrap',
  wordBreak: 'break-word',
  fontSize: 12,
  lineHeight: 1.6,
  margin: 0,
  fontFamily: 'inherit',
};

export const PartView = ({ part, t }) => {
  if (part.kind === 'omitted') {
    return (
      <div
        className='text-center my-1'
        style={{
          borderTop: '1px dashed var(--semi-color-border)',
          paddingTop: 4,
        }}
      >
        <Text type='warning' size='small'>
          {t('已省略 {{count}} 条较早消息（{{bytes}}）', {
            count: part.count,
            bytes: formatBytes(part.bytes),
          })}
        </Text>
      </div>
    );
  }
  if (part.kind === 'gap') {
    return (
      <div
        className='text-center my-1'
        style={{
          borderTop: '1px dashed var(--semi-color-border)',
          paddingTop: 4,
        }}
      >
        <Text type='warning' size='small'>
          {t('此处内容被截断省略（{{bytes}}）', {
            bytes: formatBytes(part.bytes),
          })}
        </Text>
      </div>
    );
  }

  const label = {
    reasoning: t('思考'),
    tool_call: t('工具调用'),
    tool_result: t('工具结果'),
    image: t('图片'),
    other: t('其他'),
  }[part.kind];

  return (
    <div className='mb-2'>
      {label ? (
        <div className='mb-1'>
          <Tag size='small' type='light' color='white'>
            {label}
          </Tag>
          {part.name ? (
            <Text code size='small' className='ml-1'>
              {part.name}
            </Text>
          ) : null}
        </div>
      ) : null}
      <pre
        style={{
          ...PART_TEXT_STYLE,
          color:
            part.kind === 'reasoning'
              ? 'var(--semi-color-text-2)'
              : 'var(--semi-color-text-0)',
          fontStyle: part.kind === 'reasoning' ? 'italic' : 'normal',
          fontFamily:
            part.kind === 'tool_call' || part.kind === 'tool_result'
              ? 'var(--semi-font-family-mono, monospace)'
              : 'inherit',
        }}
      >
        {part.text}
      </pre>
    </div>
  );
};

const MessageItem = React.forwardRef(({ item, defaultExpanded, t }, ref) => {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const meta = ROLE_META[item.role] ?? { color: 'grey', label: item.role };
  const chars = item.parts.reduce((sum, part) => sum + (part.text?.length ?? 0), 0);
  const collapsible = chars > COLLAPSE_CHARS;
  const collapsed = collapsible && !expanded;

  if (item.role === 'gap') {
    return (
      <div ref={ref}>
        {item.parts.map((part, index) => (
          <PartView key={index} part={part} t={t} />
        ))}
      </div>
    );
  }

  return (
    <div
      ref={ref}
      className='mb-2'
      style={{
        border: '1px solid var(--semi-color-border)',
        borderRadius: 6,
        padding: '8px 10px',
        background: 'var(--semi-color-bg-1)',
      }}
    >
      <div className='flex items-center justify-between mb-1'>
        <Tag color={meta.color} size='small' type='light'>
          {t(meta.label)}
          {item.inferred ? t('（推断）') : ''}
        </Tag>
        <Text type='tertiary' size='small'>
          {t('{{count}} 字符', { count: chars })}
        </Text>
      </div>
      <div
        style={
          collapsed
            ? {
                maxHeight: COLLAPSED_HEIGHT,
                overflow: 'hidden',
                WebkitMaskImage:
                  'linear-gradient(to bottom, #000 70%, transparent)',
                maskImage: 'linear-gradient(to bottom, #000 70%, transparent)',
              }
            : undefined
        }
      >
        {item.parts.map((part, index) => (
          <PartView key={index} part={part} t={t} />
        ))}
      </div>
      {collapsible ? (
        <Text
          type='primary'
          size='small'
          style={{ cursor: 'pointer' }}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? t('收起') : t('展开全部')}
        </Text>
      ) : null}
    </div>
  );
});
MessageItem.displayName = 'MessageItem';

/**
 * 对话视图：按消息列出角色与文本。
 * 请求默认只展开最后一条用户消息，并滚动到它；响应只有一条助手消息，直接全部展开。
 */
const ConversationView = ({ conversation, t }) => {
  const containerRef = useRef(null);
  const anchorRef = useRef(null);
  const { items, tools, toolsOmittedBytes, footer, direction } = conversation;

  // 锚点是最后一条「人写的」用户消息：只含 tool_result 或注入标签的 user 轮次不算。
  let anchorIndex = -1;
  if (direction === 'request') {
    const isHumanTurn = (item) =>
      item.role === 'user' &&
      item.parts.some(
        (part) => part.kind === 'text' && stripInjectedTags(part.text).text,
      );
    for (let i = items.length - 1; i >= 0; i -= 1) {
      if (isHumanTurn(items[i])) {
        anchorIndex = i;
        break;
      }
    }
  }

  useEffect(() => {
    const container = containerRef.current;
    const anchor = anchorRef.current;
    if (container && anchor) {
      // 容器是 position:relative，anchor.offsetTop 已经相对容器顶部；
      // 再减 container.offsetTop（容器相对弹窗的位置）会少滚一截。
      container.scrollTop = anchor.offsetTop - 8;
    }
  }, [conversation]);

  return (
    <div
      ref={containerRef}
      className='payload-body-scroll'
      style={{
        flex: 1,
        minHeight: 0,
        overflowY: 'auto',
        position: 'relative',
        background: 'var(--semi-color-fill-0)',
        padding: 8,
        borderRadius: 6,
      }}
    >
      {tools.length > 0 ? (
        <div className='mb-2'>
          <Text type='tertiary' size='small'>
            {t('可用工具 {{count}} 个：{{names}}', {
              count: tools.length,
              names: tools.join(', '),
            })}
            {toolsOmittedBytes > 0
              ? t('（另有工具定义 {{bytes}} 已省略）', {
                  bytes: formatBytes(toolsOmittedBytes),
                })
              : ''}
          </Text>
        </div>
      ) : null}
      {items.map((item, index) => (
        <MessageItem
          key={index}
          ref={index === anchorIndex ? anchorRef : undefined}
          item={item}
          defaultExpanded={direction === 'response' || index === anchorIndex}
          t={t}
        />
      ))}
      {footer ? (
        <Text type='tertiary' size='small'>
          {footer}
        </Text>
      ) : null}
    </div>
  );
};

export default ConversationView;
