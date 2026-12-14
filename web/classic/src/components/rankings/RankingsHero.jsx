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
import { Trophy } from 'lucide-react';
import PeriodTabs from './PeriodTabs';

const RankingsHero = ({
  period,
  onPeriodChange,
  periods,
  labels,
  t,
}) => {
  return (
    <section
      className='relative overflow-hidden rounded-2xl border px-5 py-6 sm:px-7 sm:py-7'
      style={{
        borderColor: 'var(--semi-color-border)',
        background: 'var(--semi-color-bg-1)',
      }}
    >
      <div
        aria-hidden='true'
        className='pointer-events-none absolute inset-0'
        style={{
          background:
            'radial-gradient(ellipse 60% 85% at 12% 0%, rgba(59, 130, 246, 0.16) 0%, transparent 65%), radial-gradient(ellipse 50% 75% at 88% 8%, rgba(20, 184, 166, 0.14) 0%, transparent 65%), radial-gradient(ellipse 45% 60% at 55% 100%, rgba(139, 92, 246, 0.10) 0%, transparent 70%)',
        }}
      />
      <div className='relative flex flex-col gap-2.5'>
        <div
          className='flex items-center gap-1.5 text-xs font-medium'
          style={{ color: 'var(--semi-color-text-2)' }}
        >
          <Trophy size={14} aria-hidden='true' />
          {t('平台用量排行')}
        </div>
        <h1
          className='text-2xl sm:text-4xl font-bold tracking-tight leading-tight m-0'
          style={{ color: 'var(--semi-color-text-0)' }}
        >
          {t('排行榜')}
        </h1>
        <p
          className='max-w-2xl text-sm m-0'
          style={{ color: 'var(--semi-color-text-2)' }}
        >
          {t(
            '发现平台上最常用的模型与上升中的供应商，数据基于实时用量更新。',
          )}
        </p>
        <div className='flex flex-wrap items-center justify-between gap-3 pt-2'>
          <PeriodTabs
            periods={periods}
            labels={labels}
            active={period}
            onChange={onPeriodChange}
            t={t}
          />
          <span
            className='text-xs'
            style={{ color: 'var(--semi-color-text-3)' }}
          >
            {t('数据来自平台实时调用统计')}
          </span>
        </div>
      </div>
    </section>
  );
};

export default RankingsHero;
