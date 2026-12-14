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
import { useNavigate } from 'react-router-dom';

// 定价页通过 useModelPricingData 解析 URL 查询参数（model/vendor/group/tag/endpoint），
// 跳转时带上对应筛选条件即可直接筛到目标模型或供应商。
const usePricingNavigation = (buildSearch) => {
  const navigate = useNavigate();
  return (event) => {
    if (event) event.stopPropagation();
    const query = buildSearch();
    navigate(query ? `/pricing?${query}` : '/pricing');
  };
};

export const ModelLink = ({ modelName, children, className = '', title }) => {
  const goPricing = usePricingNavigation(() =>
    modelName ? `model=${encodeURIComponent(modelName)}` : '',
  );
  return (
    <button
      type='button'
      className={`bg-transparent border-0 p-0 text-left cursor-pointer underline decoration-1 underline-offset-4 hover:opacity-80 transition-opacity ${className}`}
      style={{ color: 'var(--semi-color-primary)' }}
      onClick={goPricing}
      title={title || modelName}
    >
      {children ?? modelName}
    </button>
  );
};

export const VendorLink = ({ vendor, children, className = '', title }) => {
  const goPricing = usePricingNavigation(() =>
    vendor ? `vendor=${encodeURIComponent(vendor)}` : '',
  );
  return (
    <button
      type='button'
      className={`bg-transparent border-0 p-0 text-left cursor-pointer underline decoration-1 underline-offset-2 hover:opacity-80 transition-opacity ${className}`}
      style={{ color: 'var(--semi-color-primary)' }}
      onClick={goPricing}
      title={title || vendor}
    >
      {children ?? vendor}
    </button>
  );
};
