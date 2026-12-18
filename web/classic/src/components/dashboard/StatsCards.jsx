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
import { Card, Avatar, Skeleton, Tag } from '@douyinfe/semi-ui';
import { VChart } from '@visactor/react-vchart';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

const StatsCards = ({
  groupedStatsData,
  loading,
  getTrendSpec,
  CARD_PROPS,
  CHART_CONFIG,
}) => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  return (
    <div className='mb-4'>
      {/* flex-auto 让四张卡片按内容宽度分配空间，而不是强制等宽 */}
      <div className='flex flex-col md:flex-row gap-4'>
        {groupedStatsData.map((group, idx) => {
          const gridMode = group.columns === 2;
          return (
            <div key={idx} className='flex-auto min-w-0'>
              <Card
                {...CARD_PROPS}
                className={`${group.color} border-0 !rounded-2xl w-full h-full`}
                title={group.title}
              >
                <div
                  className={
                    gridMode ? 'grid grid-cols-2 gap-x-4 gap-y-3' : 'space-y-4'
                  }
                >
                  {group.items.map((item, itemIdx) => (
                    <div
                      key={itemIdx}
                      className='flex items-center justify-between cursor-pointer min-w-0'
                      onClick={item.onClick}
                    >
                      <div className='flex items-center min-w-0'>
                        <Avatar
                          className='mr-3 shrink-0'
                          size='small'
                          color={item.avatarColor}
                        >
                          {item.icon}
                        </Avatar>
                        <div className='min-w-0'>
                          <div className='text-xs text-gray-500 truncate'>
                            {item.title}
                          </div>
                          <div className='text-lg font-semibold truncate'>
                            <Skeleton
                              loading={loading}
                              active
                              placeholder={
                                <Skeleton.Paragraph
                                  active
                                  rows={1}
                                  style={{
                                    width: '65px',
                                    height: '24px',
                                    marginTop: '4px',
                                  }}
                                />
                              }
                            >
                              {item.value}
                            </Skeleton>
                          </div>
                        </div>
                      </div>
                      {item.title === t('当前余额') ? (
                        <Tag
                          color='white'
                          shape='circle'
                          size='large'
                          className='shrink-0'
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate('/topup');
                          }}
                        >
                          {t('充值')}
                        </Tag>
                      ) : (
                        (loading ||
                          (item.trendData && item.trendData.length > 0)) && (
                          <div className='dashboard-trend-chart-surface w-24 h-10 shrink-0'>
                            <VChart
                              className='dashboard-vchart dashboard-trend-chart'
                              style={{ background: 'transparent' }}
                              spec={getTrendSpec(
                                item.trendData,
                                item.trendColor,
                              )}
                              option={CHART_CONFIG}
                            />
                          </div>
                        )
                      )}
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default StatsCards;
