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

import React, { useEffect, useState } from 'react';
import {
  Button,
  Card,
  Checkbox,
  Form,
  Spin,
  Typography,
} from '@douyinfe/semi-ui';
import { useTranslation } from 'react-i18next';
import { API, showError, showSuccess } from '../../../helpers';
import {
  DASHBOARD_CHART_TABS,
  DEFAULT_DASHBOARD_CHART_TABS,
  resolveDashboardChartTabs,
} from '../../../constants/dashboard.constants';

const { Text } = Typography;

export default function SettingsDashboardCharts(props) {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState([...DEFAULT_DASHBOARD_CHART_TABS]);

  useEffect(() => {
    setSelected(
      resolveDashboardChartTabs(
        props.options?.['console_setting.dashboard_chart_tabs'],
      ),
    );
  }, [props.options]);

  const toggle = (key, checked) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (checked) {
        next.add(key);
      } else {
        next.delete(key);
      }
      return DASHBOARD_CHART_TABS.map((tab) => tab.key).filter((tabKey) =>
        next.has(tabKey),
      );
    });
  };

  async function onSubmit() {
    setLoading(true);
    try {
      const res = await API.put('/api/option/', {
        key: 'console_setting.dashboard_chart_tabs',
        value: JSON.stringify(selected),
      });
      const { success, message } = res.data;
      if (success) {
        showSuccess(t('保存成功'));
        if (props.refresh) {
          await props.refresh();
        }
      } else {
        showError(message);
      }
    } catch (error) {
      showError(t('保存失败，请重试'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card>
      <Spin spinning={loading}>
        <Form.Section
          text={t('模型数据分析图表')}
          extraText={t('勾选要在模型数据分析区域展示的图表')}
        >
          <div
            className='flex flex-wrap items-center gap-x-6 gap-y-3'
            style={{ marginBottom: 16 }}
          >
            {DASHBOARD_CHART_TABS.map((tab) => (
              <Checkbox
                key={tab.key}
                checked={selected.includes(tab.key)}
                onChange={(event) => toggle(tab.key, event.target.checked)}
              >
                {t(tab.label)}
                {tab.adminOnly && (
                  <Text type='tertiary' size='small' style={{ marginLeft: 4 }}>
                    ({t('仅管理员可见')})
                  </Text>
                )}
              </Checkbox>
            ))}
          </div>
          <Button onClick={onSubmit}>{t('保存图表设置')}</Button>
        </Form.Section>
      </Spin>
    </Card>
  );
}
