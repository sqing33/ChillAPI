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

import { Tag } from '@douyinfe/semi-ui';
import { useTranslation } from 'react-i18next';

const PluginPartsBadges = ({ task, provider, login, transform }) => {
  const { t } = useTranslation();
  const items = [];
  if (task) items.push(t('任务'));
  if (provider) items.push(t('渠道'));
  if (login) items.push(t('账号登录'));
  if (transform) items.push(t('请求处理'));

  if (items.length === 0) return null;

  return (
    <div className='flex flex-wrap items-center gap-1.5'>
      {items.map((label) => (
        <Tag key={label} size='small' shape='circle' color='white'>
          {label}
        </Tag>
      ))}
    </div>
  );
};

export default PluginPartsBadges;
