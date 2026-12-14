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

import React, { useEffect, useState, useRef } from 'react';
import { Banner, Button, Form, Row, Col, Spin } from '@douyinfe/semi-ui';
import {
  API,
  removeTrailingSlash,
  showError,
  showSuccess,
} from '../../../helpers';
import { useTranslation } from 'react-i18next';
import { Info } from 'lucide-react';

export default function SettingsPaymentGateway(props) {
  const { t } = useTranslation();
  const sectionTitle = props.hideSectionTitle ? undefined : t('易支付设置');
  const [loading, setLoading] = useState(false);
  const [inputs, setInputs] = useState({
    PayAddress: '',
    EpayId: '',
    EpayKey: '',
    EpaySignType: 'MD5',
    EpayMerchantPrivateKey: '',
    EpayPlatformPublicKey: '',
    Price: 7.3,
    MinTopUp: 1,
  });
  const initialRef = useRef({});
  const formApiRef = useRef(null);

  useEffect(() => {
    if (props.options && formApiRef.current) {
      const currentInputs = {
        PayAddress: props.options.PayAddress || '',
        EpayId: props.options.EpayId || '',
        EpayKey: props.options.EpayKey || '',
        EpaySignType:
          props.options['payment_setting.epay_sign_type'] || 'MD5',
        EpayMerchantPrivateKey: '',
        EpayPlatformPublicKey:
          props.options['payment_setting.epay_platform_public_key'] || '',
        Price:
          props.options.Price !== undefined
            ? parseFloat(props.options.Price)
            : 7.3,
        MinTopUp:
          props.options.MinTopUp !== undefined
            ? parseFloat(props.options.MinTopUp)
            : 1,
      };
      initialRef.current = {
        EpaySignType: currentInputs.EpaySignType,
        EpayPlatformPublicKey: currentInputs.EpayPlatformPublicKey,
      };

      setInputs(currentInputs);
      formApiRef.current.setValues(currentInputs);
    }
  }, [props.options]);

  const handleFormChange = (values) => {
    setInputs(values);
  };

  const submitPayAddress = async () => {
    if (props.options.ServerAddress === '') {
      showError(t('请先填写服务器地址'));
      return;
    }

    setLoading(true);
    try {
      const options = [];

      // 先保存 RSA 密钥，再切换签名方式：后端仅在密钥可用时允许启用 RSA。
      if (
        inputs.EpaySignType === 'RSA' &&
        inputs.EpayMerchantPrivateKey &&
        inputs.EpayMerchantPrivateKey.trim() !== ''
      ) {
        options.push({
          key: 'payment_setting.epay_merchant_private_key',
          value: inputs.EpayMerchantPrivateKey.trim(),
        });
      }
      if (
        inputs.EpaySignType === 'RSA' &&
        inputs.EpayPlatformPublicKey &&
        inputs.EpayPlatformPublicKey.trim() !== '' &&
        inputs.EpayPlatformPublicKey.trim() !==
          initialRef.current.EpayPlatformPublicKey
      ) {
        options.push({
          key: 'payment_setting.epay_platform_public_key',
          value: inputs.EpayPlatformPublicKey.trim(),
        });
      }
      if (inputs.EpaySignType !== initialRef.current.EpaySignType) {
        options.push({
          key: 'payment_setting.epay_sign_type',
          value: inputs.EpaySignType,
        });
      }

      options.push({
        key: 'PayAddress',
        value: removeTrailingSlash(inputs.PayAddress),
      });

      if (inputs.EpayId !== '') {
        options.push({ key: 'EpayId', value: inputs.EpayId });
      }
      if (inputs.EpayKey !== undefined && inputs.EpayKey !== '') {
        options.push({ key: 'EpayKey', value: inputs.EpayKey });
      }
      if (inputs.Price !== '') {
        options.push({ key: 'Price', value: inputs.Price.toString() });
      }
      if (inputs.MinTopUp !== '') {
        options.push({ key: 'MinTopUp', value: inputs.MinTopUp.toString() });
      }

      const requestQueue = options.map((opt) =>
        API.put('/api/option/', {
          key: opt.key,
          value: opt.value,
        }),
      );

      const results = await Promise.all(requestQueue);

      const errorResults = results.filter((res) => !res.data.success);
      if (errorResults.length > 0) {
        errorResults.forEach((res) => {
          showError(res.data.message);
        });
      } else {
        showSuccess(t('更新成功'));
        props.refresh && props.refresh();
      }
    } catch (error) {
      showError(t('更新失败'));
    }
    setLoading(false);
  };

  return (
    <Spin spinning={loading}>
      <Form
        initValues={inputs}
        onValueChange={handleFormChange}
        getFormApi={(api) => (formApiRef.current = api)}
      >
        <Form.Section text={sectionTitle}>
          <Banner
            type='info'
            icon={<Info size={16} />}
            description={t(
              '当前仅支持易支付接口，回调地址请在通用设置中配置。',
            )}
            style={{ marginBottom: 16 }}
          />
          <Row gutter={{ xs: 8, sm: 16, md: 24, lg: 24, xl: 24, xxl: 24 }}>
            <Col xs={24} sm={24} md={8} lg={8} xl={8}>
              <Form.Input
                field='PayAddress'
                label={t('支付地址')}
                placeholder={t('例如：https://yourdomain.com')}
              />
            </Col>
            <Col xs={24} sm={24} md={8} lg={8} xl={8}>
              <Form.Input
                field='EpayId'
                label={t('商户 ID')}
                placeholder={t('例如：0001')}
              />
            </Col>
            <Col xs={24} sm={24} md={8} lg={8} xl={8}>
              <Form.Input
                field='EpayKey'
                label={t('API 密钥')}
                placeholder={t('敏感信息不会发送到前端显示')}
                type='password'
              />
            </Col>
            <Col xs={24} sm={24} md={8} lg={8} xl={8}>
              <Form.Select
                field='EpaySignType'
                label={t('签名类型')}
                style={{ width: '100%' }}
                optionList={[
                  { value: 'MD5', label: 'MD5' },
                  { value: 'RSA', label: 'RSA' },
                ]}
                extraText={t('与易支付商户后台配置的签名方式保持一致')}
              />
            </Col>
          </Row>
          {inputs.EpaySignType === 'RSA' && (
            <Row
              gutter={{ xs: 8, sm: 16, md: 24, lg: 24, xl: 24, xxl: 24 }}
              style={{ marginTop: 16 }}
            >
              <Col xs={24} sm={24} md={12} lg={12} xl={12}>
                <Form.TextArea
                  field='EpayMerchantPrivateKey'
                  label={t('商户私钥')}
                  placeholder='MIIEvQIBADANBgkqhkiG9w0BAQEFAASC...'
                  rows={4}
                  autosize
                  extraText={t('留空则保留现有私钥')}
                />
              </Col>
              <Col xs={24} sm={24} md={12} lg={12} xl={12}>
                <Form.TextArea
                  field='EpayPlatformPublicKey'
                  label={t('平台公钥')}
                  placeholder='MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8A...'
                  rows={4}
                  autosize
                  extraText={t('用于验证易支付回调签名')}
                />
              </Col>
            </Row>
          )}
          <Row
            gutter={{ xs: 8, sm: 16, md: 24, lg: 24, xl: 24, xxl: 24 }}
            style={{ marginTop: 16 }}
          >
            <Col xs={24} sm={24} md={12} lg={12} xl={12}>
              <Form.InputNumber
                field='Price'
                precision={2}
                label={t('充值价格（x元/美金）')}
                placeholder={t('例如：7，就是7元/美金')}
              />
            </Col>
            <Col xs={24} sm={24} md={12} lg={12} xl={12}>
              <Form.InputNumber
                field='MinTopUp'
                label={t('最低充值美元数量')}
                placeholder={t('例如：2，就是最低充值2$')}
              />
            </Col>
          </Row>
          <Button onClick={submitPayAddress} style={{ marginTop: 16 }}>
            {t('更新易支付设置')}
          </Button>
        </Form.Section>
      </Form>
    </Spin>
  );
}
