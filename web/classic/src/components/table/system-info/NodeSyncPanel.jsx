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
import { Popover, Tag, Typography } from '@douyinfe/semi-ui';
import { useTranslation } from 'react-i18next';

const TOPIC_LABELS = {
  options: '站点设置',
  channels: '渠道配置',
  authz: '权限策略',
  plugins: '插件',
  oauth_providers: '登录提供商',
  models: '模型',
  subscription_plans: '订阅套餐',
};

const topicLabel = (topic, t) => {
  const label = TOPIC_LABELS[topic];
  return label ? t(label) : topic;
};

const nodeState = (node, topics) => {
  let state = 'synced';
  for (const topic of topics) {
    const entry = node.topics?.[topic];
    if (entry?.error || Object.keys(entry?.errors || {}).length > 0) {
      return 'failed';
    }
    if (!entry?.synced) state = 'updating';
  }
  return state;
};

const NodeSyncPanel = ({ nodeSync }) => {
  const { t } = useTranslation();
  if (!nodeSync) return null;
  const nodes = nodeSync.nodes || [];
  const topics = (nodeSync.topics || []).map((item) => item.topic);
  if (nodes.length === 0) return null;
  const online = nodes.filter((node) => node.online);
  const states = online.map((node) => ({
    node,
    state: nodeState(node, topics),
  }));
  const failed = states.filter((item) => item.state === 'failed').length;
  const updating = states.filter((item) => item.state === 'updating').length;
  let summary = t('{{count}} 个节点全部已同步', { count: online.length });
  let color = 'green';
  if (failed > 0) {
    summary = t('{{count}} 个节点同步失败', { count: failed });
    color = 'red';
  } else if (updating > 0) {
    summary = t('{{count}} 个节点同步中', { count: updating });
    color = 'orange';
  }

  const content = (
    <div className='flex max-h-80 w-80 flex-col gap-2 overflow-auto'>
      {nodes.map((node) => {
        const state = nodeState(node, topics);
        const stateTag =
          !node.online
            ? { color: 'grey', label: t('离线') }
            : state === 'failed'
              ? { color: 'red', label: t('同步失败') }
              : state === 'updating'
                ? { color: 'orange', label: t('同步中') }
                : { color: 'green', label: t('已同步') };
        const errors = [];
        topics.forEach((topic) => {
          const entry = node.topics?.[topic];
          if (entry?.error) errors.push(`${topicLabel(topic, t)}: ${entry.error}`);
          Object.entries(entry?.errors || {}).forEach(([key, message]) => {
            errors.push(`${topicLabel(topic, t)} / ${key}: ${message}`);
          });
          if (entry && !entry.synced && !entry.error) {
            errors.push(`${topicLabel(topic, t)}: ${t('等待同步')}`);
          }
        });
        return (
          <div key={node.node_name}>
            <div className='flex items-center justify-between gap-2'>
              <span className='truncate font-medium'>{node.node_name}</span>
              <Tag size='small' color={stateTag.color}>
                {stateTag.label}
              </Tag>
            </div>
            {errors.length > 0 && (
              <ul className='mt-1 list-disc pl-4 text-xs text-gray-500'>
                {errors.slice(0, 6).map((line, index) => (
                  <li key={index}>{line}</li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );

  return (
    <Popover content={content} position='bottomLeft'>
      <Tag color={color} size='large' className='cursor-pointer'>
        {t('节点同步')}: {summary}
        {nodes.length > online.length
          ? `（${t('共')} ${nodes.length} ${t('个节点')}）`
          : ''}
      </Tag>
    </Popover>
  );
};

export default NodeSyncPanel;
