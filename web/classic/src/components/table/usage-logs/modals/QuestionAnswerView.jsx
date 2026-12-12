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

import React, { useCallback, useMemo, useState } from 'react';
import { Tag, Typography } from '@douyinfe/semi-ui';
import { copy, showError, showSuccess } from '../../../../helpers';
import { PartView } from './ConversationView';
import { extractInlineImages, formatBytes } from './inlineImages';
import {
  errorMessageOf,
  extractModelReply,
  extractUserInput,
} from './qaExtract';

const { Text } = Typography;

const TEXT_STYLE = {
  whiteSpace: 'pre-wrap',
  wordBreak: 'break-word',
  fontSize: 13,
  lineHeight: 1.7,
  margin: 0,
  fontFamily: 'inherit',
  color: 'var(--semi-color-text-0)',
};

// 用户输入可能很长（粘贴整份文件），限高内部滚动，不把「模型回复」挤出视野。
const USER_TEXT_MAX_HEIGHT = 260;

const QaBlock = ({ title, tag, copyText, t, children }) => {
  const handleCopy = useCallback(async () => {
    if (!copyText) {
      return;
    }
    if (await copy(copyText)) {
      showSuccess(t('已复制'));
      return;
    }
    showError(t('无法复制到剪贴板，请手动复制'));
  }, [copyText, t]);

  return (
    <div
      className='mb-3'
      style={{
        border: '1px solid var(--semi-color-border)',
        borderRadius: 6,
        padding: '8px 10px',
        background: 'var(--semi-color-bg-1)',
      }}
    >
      <div className='flex items-center justify-between mb-2'>
        <Tag color={tag} size='small' type='light'>
          {title}
        </Tag>
        {copyText ? (
          <Text
            type='primary'
            size='small'
            style={{ cursor: 'pointer' }}
            onClick={handleCopy}
          >
            {t('复制')}
          </Text>
        ) : null}
      </div>
      {children}
    </div>
  );
};

const ToggleLink = ({ open, onToggle, children }) => (
  <Text
    type='primary'
    size='small'
    style={{ cursor: 'pointer', display: 'inline-block', marginTop: 6 }}
    onClick={onToggle}
  >
    {open ? '▾ ' : '▸ '}
    {children}
  </Text>
);

const UserInputBlock = ({ body, bytes, t }) => {
  const input = useMemo(() => extractUserInput(body), [body]);
  const [showInjected, setShowInjected] = useState(false);

  if (input.status === 'missing') {
    const reasons = {
      empty: t('未采集该内容'),
      legacy_truncated: t(
        '请求体过大被截断（原始 {{bytes}}），用户最近一次输入在被省略的部分里，无法定位。可到「客户端请求」查看保留的开头与结尾。',
        { bytes: formatBytes(bytes) },
      ),
      omitted: t(
        '请求体过大已精简（原始 {{bytes}}），保留下来的部分里没有用户输入，较早的消息已被省略。',
        { bytes: formatBytes(bytes) },
      ),
      no_human_input: t('请求里没有用户输入的文本（只有工具结果等内容）。'),
      unrecognized: t('无法识别请求格式，请到「客户端请求」查看原文。'),
    };
    return (
      <QaBlock title={t('用户发送')} tag='blue' t={t}>
        <Text type='warning' size='small'>
          {reasons[input.reason]}
        </Text>
      </QaBlock>
    );
  }

  return (
    <QaBlock title={t('用户发送')} tag='blue' copyText={input.text} t={t}>
      {input.text ? (
        <pre
          className='payload-body-scroll'
          style={{
            ...TEXT_STYLE,
            maxHeight: USER_TEXT_MAX_HEIGHT,
            overflowY: 'auto',
          }}
        >
          {input.text}
        </pre>
      ) : null}
      {input.textTruncatedBytes > 0 ? (
        <Text type='warning' size='small'>
          {t('该文本在采集时被截断，省略了约 {{bytes}}', {
            bytes: formatBytes(input.textTruncatedBytes),
          })}
        </Text>
      ) : null}
      {input.images.length > 0 || input.imageNotes.length > 0 ? (
        <div className='flex flex-wrap gap-2 mt-2'>
          {input.images.map((image, index) => (
            <a
              key={`${image.mime}-${index}`}
              href={image.src}
              target='_blank'
              rel='noreferrer'
              title={`${image.mime} · ${formatBytes(image.bytes)}`}
              style={{ display: 'block', lineHeight: 0 }}
            >
              <img
                src={image.src}
                alt={`${image.mime} ${index + 1}`}
                style={{
                  maxWidth: 160,
                  maxHeight: 120,
                  borderRadius: 6,
                  border: '1px solid var(--semi-color-border)',
                  objectFit: 'contain',
                  background: 'var(--semi-color-fill-0)',
                }}
              />
            </a>
          ))}
          {input.imageNotes.map((note, index) => (
            <Tag key={index} size='small' type='light' color='white'>
              {`${t('图片')} ${note}`}
            </Tag>
          ))}
        </div>
      ) : null}
      {input.injected.length > 0 ? (
        <div>
          <ToggleLink
            open={showInjected}
            onToggle={() => setShowInjected(!showInjected)}
          >
            {t('显示注入的系统提示')}
          </ToggleLink>
          {showInjected ? (
            <pre
              className='payload-body-scroll'
              style={{
                ...TEXT_STYLE,
                fontSize: 12,
                color: 'var(--semi-color-text-2)',
                maxHeight: USER_TEXT_MAX_HEIGHT,
                overflowY: 'auto',
                background: 'var(--semi-color-fill-0)',
                borderRadius: 4,
                padding: 8,
                marginTop: 4,
              }}
            >
              {input.injected.join('\n\n')}
            </pre>
          ) : null}
        </div>
      ) : null}
    </QaBlock>
  );
};

const ModelReplyBlock = ({ body, truncated, bytes, t }) => {
  const reply = useMemo(
    () => extractModelReply(extractInlineImages(body).text),
    [body],
  );
  const [showExtras, setShowExtras] = useState(false);

  if (!reply) {
    const upstreamError = errorMessageOf(body);
    let message = t('无法识别响应格式，请到「上游响应」查看原文。');
    if (!body) {
      message = t('未采集该内容');
    } else if (upstreamError) {
      message = t('上游返回错误：{{message}}', { message: upstreamError });
    }
    return (
      <QaBlock title={t('模型回复')} tag='green' t={t}>
        <Text type={upstreamError ? 'danger' : 'warning'} size='small'>
          {message}
        </Text>
      </QaBlock>
    );
  }

  return (
    <QaBlock
      title={t('模型回复')}
      tag='green'
      copyText={reply.text}
      t={t}
    >
      {reply.text ? (
        <pre style={TEXT_STYLE}>{reply.text}</pre>
      ) : (
        <Text type='tertiary' size='small'>
          {t('本次回复没有文本内容')}
        </Text>
      )}
      {truncated || reply.hasGap ? (
        <div className='mt-1'>
          <Text type='warning' size='small'>
            {t('响应内容被截断（原始 {{bytes}}），上面的回复可能不完整。', {
              bytes: formatBytes(bytes),
            })}
          </Text>
        </div>
      ) : null}
      {reply.extras.length > 0 ? (
        <div>
          <ToggleLink
            open={showExtras}
            onToggle={() => setShowExtras(!showExtras)}
          >
            {t('思考与工具调用')}
            {`（${reply.extras.length}）`}
          </ToggleLink>
          {showExtras ? (
            <div
              className='payload-body-scroll mt-1'
              style={{
                background: 'var(--semi-color-fill-0)',
                borderRadius: 4,
                padding: 8,
              }}
            >
              {reply.extras.map((part, index) => (
                <PartView key={index} part={part} t={t} />
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
      {reply.footer ? (
        <div className='mt-2'>
          <Text type='tertiary' size='small'>
            {reply.footer}
          </Text>
        </div>
      ) : null}
    </QaBlock>
  );
};

/**
 * 本次问答：只展示用户这次发了什么、模型最终回了什么。
 * 工具调用、思考、完整对话等细节在其他标签页。
 */
const QuestionAnswerView = ({ attempt, t }) => (
  <div
    className='payload-body-scroll'
    style={{ flex: 1, minHeight: 0, overflowY: 'auto', paddingRight: 4 }}
  >
    <UserInputBlock
      body={attempt.client_request_body}
      bytes={attempt.client_bytes}
      t={t}
    />
    <ModelReplyBlock
      body={attempt.upstream_response_body}
      truncated={attempt.upstream_resp_truncated}
      bytes={attempt.upstream_resp_bytes}
      t={t}
    />
  </div>
);

export default QuestionAnswerView;
