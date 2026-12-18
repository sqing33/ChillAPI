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

import React, { useEffect, useMemo } from 'react';
import { Card, Tabs, TabPane, Typography } from '@douyinfe/semi-ui';
import { PieChart } from 'lucide-react';
import { VChart } from '@visactor/react-vchart';
import {
  DASHBOARD_CHART_TABS,
  DEFAULT_DASHBOARD_CHART_TABS,
} from '../../constants/dashboard.constants';

const { Text } = Typography;

const ChartsPanel = ({
  activeChartTab,
  setActiveChartTab,
  visibleChartTabs,
  spec_line,
  spec_tokens_bar,
  spec_tokens_pie,
  spec_token_pie,
  spec_model_line,
  spec_pie,
  spec_rank_bar,
  spec_user_rank,
  spec_user_trend,
  isAdminUser,
  CARD_PROPS,
  CHART_CONFIG,
  FLEX_CENTER_GAP2,
  t,
}) => {
  const allowedKeys = visibleChartTabs ?? DEFAULT_DASHBOARD_CHART_TABS;
  const visibleTabs = useMemo(
    () =>
      DASHBOARD_CHART_TABS.filter(
        (tab) =>
          allowedKeys.includes(tab.key) && (!tab.adminOnly || isAdminUser),
      ),
    [allowedKeys, isAdminUser],
  );

  useEffect(() => {
    if (
      visibleTabs.length > 0 &&
      !visibleTabs.some((tab) => tab.key === activeChartTab)
    ) {
      setActiveChartTab(visibleTabs[0].key);
    }
  }, [visibleTabs, activeChartTab, setActiveChartTab]);

  const specByTab = {
    1: spec_line,
    7: spec_tokens_bar,
    8: spec_tokens_pie,
    9: spec_token_pie,
    2: spec_model_line,
    3: spec_pie,
    4: spec_rank_bar,
    5: spec_user_rank,
    6: spec_user_trend,
  };
  const activeSpec = visibleTabs.some((tab) => tab.key === activeChartTab)
    ? specByTab[activeChartTab]
    : null;

  return (
    <Card
      {...CARD_PROPS}
      className='!rounded-2xl lg:col-span-5'
      title={
        <div className='flex flex-col lg:flex-row lg:items-center lg:justify-between w-full gap-3'>
          <div className={FLEX_CENTER_GAP2}>
            <PieChart size={16} />
            {t('模型数据分析')}
          </div>
          {visibleTabs.length > 0 && (
            <Tabs
              className='dashboard-chart-tabs'
              type='slash'
              activeKey={activeChartTab}
              onChange={setActiveChartTab}
            >
              {visibleTabs.map((tab) => (
                <TabPane
                  key={tab.key}
                  tab={<span>{t(tab.label)}</span>}
                  itemKey={tab.key}
                />
              ))}
            </Tabs>
          )}
        </div>
      }
      bodyStyle={{ padding: 0 }}
    >
      <div className='dashboard-chart-surface h-96 p-2'>
        {activeSpec ? (
          <VChart
            className='dashboard-vchart'
            style={{ background: 'transparent' }}
            spec={activeSpec}
            option={CHART_CONFIG}
          />
        ) : (
          visibleTabs.length === 0 && (
            <div className='flex h-full items-center justify-center'>
              <Text type='secondary'>{t('暂无可展示的图表')}</Text>
            </div>
          )
        )}
      </div>
    </Card>
  );
};

export default ChartsPanel;
