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

import React, { useContext } from 'react';
import { Button, Popover } from '@douyinfe/semi-ui';
import { Copy, Globe } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { StatusContext } from '../../../context/Status';
import { copy, showSuccess } from '../../../helpers';

const ApiAddressPopover = () => {
  const { t } = useTranslation();
  const [statusState] = useContext(StatusContext);
  const status = statusState?.status;

  const apiInfoEnabled = status?.api_info_enabled !== false;
  const configured = Array.isArray(status?.api_info) ? status.api_info : [];
  const apiInfoItems = apiInfoEnabled
    ? configured.filter(
        (item) => item && typeof item.url === 'string' && item.url.trim(),
      )
    : [];
  const serverAddress =
    (typeof status?.server_address === 'string' &&
      status.server_address.trim()) ||
    '';
  const addresses =
    apiInfoItems.length > 0
      ? apiInfoItems
      : [
          {
            url: serverAddress || window.location.origin,
            route: serverAddress ? t('默认 API 地址') : t('当前域名'),
            description: '',
          },
        ];

  const handleCopy = async (url) => {
    if (await copy(url)) {
      showSuccess(t('复制成功'));
    }
  };

  const content = (
    <div className='w-80 max-w-[calc(100vw-2rem)] space-y-2 p-1'>
      <p className='text-sm font-medium'>{t('API 地址')}</p>
      <div className='max-h-80 space-y-2 overflow-y-auto'>
        {addresses.map((address) => (
          <div
            key={address.url}
            className='flex items-start gap-2 rounded-md border p-2'
          >
            <div className='min-w-0 flex-1 space-y-0.5'>
              {address.route && (
                <div className='break-all text-sm font-medium'>
                  {address.route}
                </div>
              )}
              <code className='block break-all text-xs'>{address.url}</code>
              {address.description && (
                <div className='break-words text-xs text-gray-400'>
                  {address.description}
                </div>
              )}
            </div>
            <Button
              theme='borderless'
              type='tertiary'
              size='small'
              icon={<Copy size={14} />}
              aria-label={`${t('复制 API 地址')}: ${address.url}`}
              onClick={() => handleCopy(address.url)}
            />
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <Popover content={content} trigger='click' position='bottomRight'>
      <Button size='small' type='tertiary' icon={<Globe size={14} />}>
        {t('API 地址')}
      </Button>
    </Popover>
  );
};

export default ApiAddressPopover;
