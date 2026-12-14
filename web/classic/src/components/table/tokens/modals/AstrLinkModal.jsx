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

import React, { useContext, useEffect, useRef, useState } from 'react';
import {
  Button,
  Modal,
  Space,
  Spin,
  TextArea,
} from '@douyinfe/semi-ui';
import { Copy, ExternalLink } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { API, copy, showSuccess } from '../../../../helpers';
import { getServerAddress } from '../../../../helpers/token';
import { StatusContext } from '../../../../context/Status';
import { UserContext } from '../../../../context/User';
import {
  buildAstrLinkImportUrl,
  getAstrLinkModelGroups,
} from '../lib/astrlink';

const AstrLinkModal = ({ visible, token, fetchTokenKey, onClose }) => {
  const { t } = useTranslation();
  const [statusState] = useContext(StatusContext);
  const [userState] = useContext(UserContext);
  const [link, setLink] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const tokenRef = useRef(token);
  tokenRef.current = token;
  const fetchTokenKeyRef = useRef(fetchTokenKey);
  fetchTokenKeyRef.current = fetchTokenKey;
  const tRef = useRef(t);
  tRef.current = t;

  const status = statusState?.status;
  const serverAddress =
    (typeof status?.server_address === 'string' &&
      status.server_address.trim()) ||
    getServerAddress();
  const systemName =
    (typeof status?.system_name === 'string' && status.system_name) ||
    (typeof status?.data?.system_name === 'string' &&
      status.data.system_name) ||
    '';
  const userGroup = userState?.user?.group || '';
  const tokenId = token?.id;

  useEffect(() => {
    if (!visible || !tokenId) return undefined;
    const currentToken = tokenRef.current;
    if (!currentToken) return undefined;
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setLink('');
      setError('');
      try {
        const hasExplicitLimits =
          currentToken.model_limits_enabled &&
          Boolean(
            currentToken.model_limits
              ?.split(',')
              .some((item) => item.trim()),
          );

        let modelsPromise;
        if (hasExplicitLimits) {
          modelsPromise = Promise.resolve([]);
        } else {
          const groups = getAstrLinkModelGroups({
            tokenGroup: currentToken.group,
            autoGroups: currentToken.auto_groups,
            userGroup,
          });
          const request =
            groups === null
              ? API.get('/api/user/models', {
                  skipErrorHandler: true,
                }).then((res) => [res])
              : Promise.all(
                  groups.map((group) =>
                    API.get(
                      `/api/user/models?group=${encodeURIComponent(group)}`,
                      { skipErrorHandler: true },
                    ),
                  ),
                );
          modelsPromise = request
            .then((results) =>
              results.flatMap((res) =>
                res.data?.success && Array.isArray(res.data.data)
                  ? res.data.data
                  : [],
              ),
            )
            .catch(() => []);
        }

        const [realKey, fetchedModels] = await Promise.all([
          fetchTokenKeyRef.current(currentToken, { suppressError: true }),
          modelsPromise,
        ]);
        if (cancelled) return;

        const url = buildAstrLinkImportUrl({
          serverAddress,
          apiKey: realKey,
          systemName,
          tokenName: currentToken.name,
          models: fetchedModels,
          modelLimitsEnabled: currentToken.model_limits_enabled,
          modelLimits: currentToken.model_limits,
          fallbackOrigin:
            typeof window !== 'undefined' ? window.location.origin : undefined,
        });
        if (!url) {
          setError(tRef.current('无效的 AstrLink 导入链接，请联系管理员'));
          return;
        }
        setLink(url);
      } catch (err) {
        if (!cancelled) {
          setError(
            err?.message || tRef.current('生成 AstrLink 导入链接失败'),
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [visible, tokenId, serverAddress, systemName, userGroup]);

  const handleCopy = async () => {
    if (!link) return;
    if (await copy(link)) {
      showSuccess(t('已复制到剪贴板！'));
    } else {
      Modal.error({
        title: t('无法复制到剪贴板，请手动复制'),
        content: link,
        size: 'large',
      });
    }
  };

  const handleOpen = () => {
    if (!link) return;
    try {
      window.open(link, '_blank', 'noopener');
    } catch (_) {
      window.location.href = link;
    }
  };

  return (
    <Modal
      title={t('填入 AstrLink')}
      visible={visible}
      onCancel={onClose}
      onMaskClick={onClose}
      maskClosable={false}
      width={560}
      footer={
        <Space>
          <Button type='tertiary' onClick={onClose}>
            {t('关闭')}
          </Button>
          <Button
            disabled={!link || loading}
            icon={<ExternalLink size={14} />}
            onClick={handleOpen}
          >
            {t('打开')}
          </Button>
          <Button
            type='primary'
            disabled={!link || loading}
            icon={<Copy size={14} />}
            onClick={handleCopy}
          >
            {t('复制链接')}
          </Button>
        </Space>
      }
    >
      <div className='space-y-3'>
        <p className='text-sm text-gray-400'>
          {t('生成 AstrLink 一键导入链接，包含服务地址、密钥与可用模型。')}
        </p>
        {loading && (
          <div className='flex items-center gap-2 text-sm'>
            <Spin size='small' />
            {t('正在生成导入链接...')}
          </div>
        )}
        {error && <p className='text-sm text-red-500'>{error}</p>}
        {link && (
          <TextArea
            readOnly
            value={link}
            autosize={{ minRows: 3, maxRows: 6 }}
            className='font-mono text-xs'
          />
        )}
      </div>
    </Modal>
  );
};

export default AstrLinkModal;
