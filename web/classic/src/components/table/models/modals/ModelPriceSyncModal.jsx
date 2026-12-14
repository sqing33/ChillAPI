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

import { useEffect, useState } from 'react';
import { Modal, Spin } from '@douyinfe/semi-ui';
import { useTranslation } from 'react-i18next';
import { API, showError } from '../../../../helpers';
import { useIsMobile } from '../../../../hooks/common/useIsMobile';
import UpstreamRatioSync from '../../../../pages/Setting/Ratio/UpstreamRatioSync';

const ModelPriceSyncModal = ({ visible, onClose }) => {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const [options, setOptions] = useState(null);
  const [loading, setLoading] = useState(false);

  const loadOptions = async () => {
    setLoading(true);
    try {
      const res = await API.get('/api/option/');
      const { success, message, data } = res.data || {};
      if (success) {
        const next = {};
        (data || []).forEach((item) => {
          next[item.key] = item.value;
        });
        setOptions(next);
      } else {
        showError(message || t('加载定价选项失败'));
      }
    } catch (error) {
      showError(error?.message || t('加载定价选项失败'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (visible) {
      loadOptions();
    }
  }, [visible]);

  return (
    <Modal
      title={t('同步模型价格')}
      visible={visible}
      onCancel={onClose}
      footer={null}
      size={isMobile ? 'full-width' : 'large'}
      width={isMobile ? '100%' : 1180}
      style={{ top: 20 }}
    >
      <div className='text-xs text-[var(--semi-color-text-2)] mb-3'>
        {t('比较上游渠道价格并选择每个模型的来源，不会修改渠道或模型元数据。')}
      </div>
      <div className='max-h-[72vh] overflow-y-auto pr-1'>
        {!options || loading ? (
          <div className='flex justify-center py-12'>
            <Spin size='large' />
          </div>
        ) : (
          <UpstreamRatioSync options={options} refresh={loadOptions} />
        )}
      </div>
    </Modal>
  );
};

export default ModelPriceSyncModal;
