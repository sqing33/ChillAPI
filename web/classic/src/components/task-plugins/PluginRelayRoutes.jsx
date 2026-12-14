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

import { Tag, Typography } from '@douyinfe/semi-ui';
import { useTranslation } from 'react-i18next';

const { Text } = Typography;

const converterLabel = (converter, t) => {
  const value = (converter || '').trim();
  if (!value || value === 'none') return t('原生转发');
  if (value === 'plugin') return t('由插件转换');
  return value;
};

const PluginRelayRoutes = ({ routes }) => {
  const { t } = useTranslation();
  if (!Array.isArray(routes) || routes.length === 0) return null;

  return (
    <div className='space-y-2'>
      <p className='text-xs font-medium text-gray-400'>{t('转发路由')}</p>
      <ul className='divide-y rounded-md border'>
        {routes.map((route, index) => (
          <li
            key={`${route.incoming_path}-${index}`}
            className='space-y-1.5 p-3 text-xs'
          >
            <div className='flex flex-wrap items-center gap-x-2 gap-y-1'>
              <span className='text-gray-400'>{t('入口路径')}</span>
              <Text className='break-all font-mono'>
                {route.incoming_path}
              </Text>
            </div>
            <div className='flex flex-wrap items-center gap-x-2 gap-y-1'>
              <span className='text-gray-400'>{t('上游路径')}</span>
              <Text className='break-all font-mono'>{route.upstream_path}</Text>
            </div>
            <div className='flex flex-wrap items-center gap-1.5'>
              <span className='text-gray-400'>{t('转换方式')}</span>
              <Tag size='small' shape='circle' color='grey'>
                {converterLabel(route.converter, t)}
              </Tag>
              {route.models?.length ? (
                <span className='text-gray-400'>
                  {t('模型范围')}: {route.models.join(', ')}
                </span>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default PluginRelayRoutes;
