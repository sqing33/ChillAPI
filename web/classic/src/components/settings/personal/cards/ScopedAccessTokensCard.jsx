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

import React, { useCallback, useEffect, useState } from 'react';
import {
  Banner,
  Button,
  Card,
  Checkbox,
  Input,
  InputNumber,
  Modal,
  Table,
  Tag,
  Typography,
} from '@douyinfe/semi-ui';
import { useTranslation } from 'react-i18next';
import { API, showError, showSuccess } from '../../../../helpers';
import { useSecurityProof } from '../../../../hooks/common/useSecurityProof';
import { secureProofHeaders } from '../../../../services/securityProof';
import SecurityProofModal from '../../../common/modals/SecurityProofModal';
import { timestamp2string } from '../../../../helpers';

const copyText = async (text) => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (error) {
    return false;
  }
};

const ScopedAccessTokensCard = () => {
  const { t } = useTranslation();
  const [tokens, setTokens] = useState([]);
  const [legacy, setLegacy] = useState(null);
  const [catalog, setCatalog] = useState([]);
  const [maxTokens, setMaxTokens] = useState(0);
  const [defaultExpiryDays, setDefaultExpiryDays] = useState(0);
  const [loading, setLoading] = useState(false);
  const [createVisible, setCreateVisible] = useState(false);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [expiryDays, setExpiryDays] = useState(30);
  const [selectedScopes, setSelectedScopes] = useState([]);
  const [createdToken, setCreatedToken] = useState(null);
  const [renameTarget, setRenameTarget] = useState(null);
  const [renameValue, setRenameValue] = useState('');

  const {
    proofState,
    requireProof,
    submitProof,
    cancelProof,
    selectProofMethod,
    setProofCode,
    setProofPassword,
    setProofProvider,
  } = useSecurityProof();

  const loadTokens = useCallback(async () => {
    try {
      setLoading(true);
      const res = await API.get('/api/user/access_tokens', {
        skipErrorHandler: true,
      });
      if (res?.data?.success) {
        setTokens(res.data.data?.items || []);
        setLegacy(res.data.data?.legacy || null);
      }
    } catch (error) {
      // 旧后端或权限不足时不阻塞个人设置页
    } finally {
      setLoading(false);
    }
  }, []);

  const loadCatalog = useCallback(async () => {
    try {
      const res = await API.get('/api/user/access_tokens/catalog', {
        skipErrorHandler: true,
      });
      if (res?.data?.success) {
        setCatalog(res.data.data?.groups || []);
        setMaxTokens(res.data.data?.max_tokens || 0);
        const days = Number(res.data.data?.default_expiry_days) || 0;
        setDefaultExpiryDays(days);
        setExpiryDays(days);
      }
    } catch (error) {
      // 忽略
    }
  }, []);

  useEffect(() => {
    loadTokens();
    loadCatalog();
  }, [loadTokens, loadCatalog]);

  const openCreate = () => {
    setName('');
    setExpiryDays(defaultExpiryDays);
    const defaults = [];
    catalog.forEach((group) => {
      group.resources?.forEach((resource) => {
        resource.actions?.forEach((action) => {
          if (action.action === 'read') {
            defaults.push(`${resource.resource}:${action.action}`);
          }
        });
      });
    });
    setSelectedScopes(defaults);
    setCreateVisible(true);
  };

  const toggleScope = (scope) => {
    setSelectedScopes((prev) =>
      prev.includes(scope)
        ? prev.filter((item) => item !== scope)
        : [...prev, scope],
    );
  };

  const handleCreate = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      showError(t('请输入令牌名称'));
      return;
    }
    const scopes = [...selectedScopes].sort();
    if (scopes.length === 0) {
      showError(t('至少选择一个权限'));
      return;
    }
    const days = Number(expiryDays) || 0;
    const expiresAt =
      days > 0 ? Math.floor(Date.now() / 1000) + days * 86400 : 0;
    setCreateVisible(false);
    try {
      await requireProof({
        scope: 'access_token.generate',
        context: { scopes, expires_at: expiresAt },
        title: t('创建访问令牌'),
        onSuccess: async (proof) => {
          setCreating(true);
          try {
            const res = await API.post(
              '/api/user/access_tokens',
              { name: trimmed, scopes, expires_at: expiresAt },
              { headers: secureProofHeaders(proof) },
            );
            if (res?.data?.success) {
              setCreatedToken(res.data.data?.token || '');
              showSuccess(t('访问令牌已创建'));
              await loadTokens();
            } else {
              showError(res?.data?.message || t('创建失败'));
            }
          } finally {
            setCreating(false);
          }
        },
      });
    } catch (error) {
      showError(error?.message || t('操作失败，请重试'));
    }
  };

  const handleDelete = async (record) => {
    try {
      await requireProof({
        scope: 'access_token.revoke',
        context: { token_id: record.id },
        title: t('吊销访问令牌'),
        onSuccess: async (proof) => {
          const res = await API.delete(`/api/user/access_tokens/${record.id}`, {
            headers: secureProofHeaders(proof),
          });
          if (res?.data?.success) {
            showSuccess(t('访问令牌已吊销'));
            await loadTokens();
          } else {
            showError(res?.data?.message || t('操作失败'));
          }
        },
      });
    } catch (error) {
      showError(error?.message || t('操作失败，请重试'));
    }
  };

  const handleRevokeLegacy = async () => {
    try {
      await requireProof({
        scope: 'access_token.revoke',
        context: { legacy: true },
        title: t('吊销旧版访问令牌'),
        onSuccess: async (proof) => {
          const res = await API.delete('/api/user/access_tokens/legacy', {
            headers: secureProofHeaders(proof),
          });
          if (res?.data?.success) {
            showSuccess(t('旧版访问令牌已吊销'));
            await loadTokens();
          } else {
            showError(res?.data?.message || t('操作失败'));
          }
        },
      });
    } catch (error) {
      showError(error?.message || t('操作失败，请重试'));
    }
  };

  const handleRename = async () => {
    if (!renameTarget) return;
    const trimmed = renameValue.trim();
    if (!trimmed) {
      showError(t('请输入令牌名称'));
      return;
    }
    const res = await API.patch(`/api/user/access_tokens/${renameTarget.id}`, {
      name: trimmed,
    });
    if (res?.data?.success) {
      showSuccess(t('重命名成功'));
      setRenameTarget(null);
      await loadTokens();
    } else {
      showError(res?.data?.message || t('重命名失败'));
    }
  };

  const columns = [
    { title: t('名称'), dataIndex: 'name' },
    {
      title: t('令牌'),
      dataIndex: 'token_hint',
      render: (hint) => <code>{hint ? `${hint}...` : '-'}</code>,
    },
    {
      title: t('权限'),
      dataIndex: 'scopes',
      render: (scopes) => (
        <div className='flex max-w-[280px] flex-wrap gap-1'>
          {(scopes || []).map((scope) => (
            <Tag key={scope} size='small'>
              {scope}
            </Tag>
          ))}
        </div>
      ),
    },
    {
      title: t('过期时间'),
      dataIndex: 'expires_at',
      render: (value) => (value ? timestamp2string(value) : t('永不过期')),
    },
    {
      title: t('最近使用'),
      dataIndex: 'last_used_at',
      render: (value, record) =>
        value
          ? `${timestamp2string(value)}${record.last_used_ip ? ` (${record.last_used_ip})` : ''}`
          : t('从未使用'),
    },
    {
      title: t('操作'),
      dataIndex: 'operate',
      render: (_, record) => (
        <div className='flex gap-2'>
          <Button
            size='small'
            type='tertiary'
            onClick={() => {
              setRenameTarget(record);
              setRenameValue(record.name || '');
            }}
          >
            {t('重命名')}
          </Button>
          <Button
            size='small'
            type='danger'
            onClick={() => handleDelete(record)}
          >
            {t('吊销')}
          </Button>
        </div>
      ),
    },
  ];

  const atLimit = maxTokens > 0 && tokens.length >= maxTokens;

  return (
    <Card className='!rounded-2xl shadow-sm border-0 w-full'>
      <div className='flex flex-wrap items-center justify-between gap-2 mb-3'>
        <Typography.Title heading={6} className='!mb-0'>
          {t('作用域访问令牌')}
        </Typography.Title>
        <Button
          theme='solid'
          size='small'
          loading={creating}
          disabled={atLimit}
          onClick={openCreate}
        >
          {t('新建访问令牌')}
        </Button>
      </div>
      <Typography.Text type='tertiary' size='small' className='block mb-3'>
        {t(
          '作用域访问令牌用于脚本或第三方工具访问接口，可分别授予最小权限；旧的单个系统访问令牌入口继续保留，但将逐步退役。',
        )}
      </Typography.Text>
      {legacy && (
        <Banner
          type='warning'
          closeIcon={null}
          className='mb-3 rounded-lg'
          description={
            <div className='flex flex-col gap-2'>
              <span>
                {t('检测到旧版系统访问令牌')}
                {legacy.token_hint ? `（${legacy.token_hint}...）` : ''}
                {legacy.retire_at
                  ? `，${t('计划退役时间')}：${timestamp2string(legacy.retire_at)}`
                  : ''}
                。{t('建议迁移到作用域访问令牌后吊销旧令牌。')}
              </span>
              <div>
                <Button
                  size='small'
                  type='danger'
                  onClick={handleRevokeLegacy}
                >
                  {t('吊销旧版访问令牌')}
                </Button>
              </div>
            </div>
          }
        />
      )}
      {createdToken && (
        <Banner
          type='success'
          closeIcon={null}
          className='mb-3 rounded-lg'
          description={
            <div className='flex flex-col gap-2'>
              <span>{t('请立即复制保存，令牌仅显示一次：')}</span>
              <code className='break-all'>{createdToken}</code>
              <div className='flex gap-2'>
                <Button
                  size='small'
                  onClick={async () => {
                    const ok = await copyText(createdToken);
                    if (ok) showSuccess(t('已复制到剪贴板'));
                    else showError(t('复制失败，请手动复制'));
                  }}
                >
                  {t('复制令牌')}
                </Button>
                <Button
                  size='small'
                  type='tertiary'
                  onClick={() => setCreatedToken(null)}
                >
                  {t('我已保存')}
                </Button>
              </div>
            </div>
          }
        />
      )}
      {tokens.length === 0 ? (
        <Typography.Text type='tertiary' size='small'>
          {t('暂无作用域访问令牌')}
        </Typography.Text>
      ) : (
        <Table
          size='small'
          loading={loading}
          columns={columns}
          dataSource={tokens.map((item) => ({ ...item, key: item.id }))}
          pagination={false}
        />
      )}

      <Modal
        title={t('新建访问令牌')}
        visible={createVisible}
        onCancel={() => setCreateVisible(false)}
        onOk={handleCreate}
        okText={t('创建')}
        cancelText={t('取消')}
        width={640}
      >
        <div className='flex flex-col gap-3'>
          <div>
            <div className='mb-1 text-sm font-medium'>{t('令牌名称')}</div>
            <Input
              value={name}
              placeholder={t('例如：CI 脚本')}
              onChange={setName}
              maxLength={64}
            />
          </div>
          <div>
            <div className='mb-1 text-sm font-medium'>{t('有效期（天）')}</div>
            <InputNumber
              value={expiryDays}
              min={0}
              precision={0}
              onChange={(value) => setExpiryDays(Number(value) || 0)}
            />
            <Typography.Text type='tertiary' size='small' className='block'>
              {t('0 表示永不过期')}
            </Typography.Text>
          </div>
          <div>
            <div className='mb-1 text-sm font-medium'>{t('权限')}</div>
            <div className='flex max-h-72 flex-col gap-3 overflow-auto'>
              {catalog.map((group) => (
                <div key={group.group}>
                  <div className='mb-1 text-xs font-medium text-gray-500'>
                    {group.group}
                  </div>
                  {group.resources?.map((resource) => (
                    <div key={resource.resource} className='mb-2'>
                      <div className='text-sm'>
                        {resource.label_key || resource.resource}
                      </div>
                      <div className='mt-1 flex flex-wrap gap-3'>
                        {resource.actions?.map((action) => {
                          const scope = `${resource.resource}:${action.action}`;
                          return (
                            <Checkbox
                              key={scope}
                              checked={selectedScopes.includes(scope)}
                              onChange={() => toggleScope(scope)}
                            >
                              {action.action}
                            </Checkbox>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </Modal>

      <Modal
        title={t('重命名访问令牌')}
        visible={!!renameTarget}
        onCancel={() => setRenameTarget(null)}
        onOk={handleRename}
        okText={t('保存')}
        cancelText={t('取消')}
      >
        <Input
          value={renameValue}
          onChange={setRenameValue}
          maxLength={64}
        />
      </Modal>

      <SecurityProofModal
        proofState={proofState}
        submitProof={submitProof}
        cancelProof={cancelProof}
        selectProofMethod={selectProofMethod}
        setProofCode={setProofCode}
        setProofPassword={setProofPassword}
        setProofProvider={setProofProvider}
        t={t}
      />
    </Card>
  );
};

export default ScopedAccessTokensCard;
