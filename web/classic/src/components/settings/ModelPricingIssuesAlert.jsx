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

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Banner, Collapse, Tag, Typography } from '@douyinfe/semi-ui';
import { useTranslation } from 'react-i18next';
import { API, showError } from '../../helpers';

export const PRICING_ISSUE_REASONS = {
  unconfigured: '未设置价格',
  incompatible: '价格使用了插件不再提供的用量',
  stale: '插件不再提供该模型',
};

const PRICING_ISSUE_GUIDANCE = {
  unconfigured: '在下方选择该插件，为该模型设置价格后保存。',
  incompatible: '在下方选择该插件，使用当前计费字段重新配置价格后保存。',
  stale: '在下方选择该插件，移除已保存的价格后保存。',
};

export default function ModelPricingIssuesAlert() {
  const { t } = useTranslation();
  const [issues, setIssues] = useState([]);
  const [loading, setLoading] = useState(false);

  const loadIssues = useCallback(async () => {
    try {
      setLoading(true);
      const res = await API.get('/api/option/model_pricing/issues', {
        skipErrorHandler: true,
      });
      if (res?.data?.success) {
        setIssues(Array.isArray(res.data.data) ? res.data.data : []);
      }
    } catch (error) {
      // 无权限或接口不可用时静默隐藏，不影响主页面使用
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadIssues();
  }, [loadIssues]);

  const modelCount = useMemo(
    () => new Set(issues.map((issue) => issue.model_name)).size,
    [issues],
  );

  if (!loading && modelCount === 0) return null;

  return (
    <Banner
      fullMode={false}
      type='warning'
      className='mb-4 rounded-xl'
      title={t('需要更新价格的模型：{{count}}', { count: modelCount })}
      description={
        <div className='flex flex-col gap-2'>
          <Typography.Text size='small'>
            {t('这些模型缺少插件价格或价格已过期，展开查看具体原因与修复指引。')}
          </Typography.Text>
          <Collapse>
            <Collapse.Panel header={t('查看问题详情')} itemKey='issues'>
              <div className='flex flex-col gap-3'>
                {issues.map((issue, index) => (
                  <div key={`${issue.model_name}-${issue.plugin_key}-${index}`}>
                    <div className='flex flex-wrap items-center gap-2'>
                      <Tag size='small' color='orange'>
                        {issue.model_name}
                      </Tag>
                      <span className='text-sm font-medium'>
                        {issue.plugin_name || issue.plugin_key}
                      </span>
                      <span className='text-xs text-gray-500'>
                        {t(PRICING_ISSUE_REASONS[issue.reason] || issue.reason)}
                      </span>
                    </div>
                    <div className='mt-1 text-xs text-gray-500'>
                      {t(
                        PRICING_ISSUE_GUIDANCE[issue.reason] ||
                          '请检查该模型的插件定价配置。',
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </Collapse.Panel>
          </Collapse>
        </div>
      }
    />
  );
}
