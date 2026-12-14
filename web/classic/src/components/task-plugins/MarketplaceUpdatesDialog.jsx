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

import {
  Banner,
  Button,
  Modal,
  Progress,
  Space,
  Spin,
  Typography,
} from '@douyinfe/semi-ui';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  ListRestart,
  ShieldAlert,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { API } from '../../helpers';
import PluginIcon from './PluginIcon';
import {
  getMarketplaceUpdates,
  parseMarketplaceIndex,
  resolvePluginSourceUrl,
} from './lib/marketplace';
import {
  computeSourceSha256,
  fetchPluginSourceText,
  PluginSourceFetchError,
} from './lib/pluginUrl';

const getErrorMessage = (error, fallback) =>
  error?.response?.data?.message || error?.message || fallback;

const sameHash = (left, right) =>
  (left || '').toLowerCase() === (right || '').toLowerCase();

// 审查时的更新快照在执行前仍与服务端一致，才允许替换
const matchesReviewedUpdate = (reviewed, fresh) =>
  fresh &&
  !fresh.skip &&
  fresh.installed?.meta?.version === reviewed.installed?.meta?.version &&
  sameHash(fresh.installed?.source_hash, reviewed.installed?.source_hash) &&
  fresh.target?.version === reviewed.target?.version &&
  sameHash(fresh.target?.sha256, reviewed.target?.sha256);

const MarketplaceUpdatesDialog = ({
  source,
  updates,
  uploadPlugin,
  reloadPlugins,
  refreshIndex,
  onClose,
}) => {
  const { t } = useTranslation();
  const [results, setResults] = useState(new Map());
  const [skippedOpen, setSkippedOpen] = useState(
    () => updates.filter((item) => !item.skip).length === 0,
  );
  const [currentKey, setCurrentKey] = useState('');
  const [running, setRunning] = useState(false);
  const [finished, setFinished] = useState(false);
  const [runError, setRunError] = useState('');

  const ready = updates.filter((item) => !item.skip);
  const skipped = updates.filter((item) => item.skip);
  const skipLabels = {
    disabled: t('插件已被禁用'),
    revoked: t('该版本已撤回'),
    unverified: t('版本缺少可验证的 SHA-256 哈希'),
    modified: t('已安装代码与发布版本不一致'),
    changed: t('审查后已安装插件或市场版本发生变化'),
  };

  const handleClose = () => {
    if (!running) onClose();
  };

  const recordResult = (key, result) => {
    setResults((previous) => new Map(previous).set(key, result));
  };

  const runUpdates = async () => {
    setRunning(true);
    setFinished(false);
    setRunError('');
    try {
      // 版本可能在弹窗打开后被撤回或禁用：只应用管理员审查过的版本与哈希
      const [indexResponse, installedResponse] = await Promise.all([
        fetch(source.index_url, { cache: 'no-cache' }),
        API.get('/api/plugin/task', {
          skipErrorHandler: true,
          disableDuplicate: true,
        }),
      ]);
      if (!indexResponse.ok) {
        throw new Error(
          t('索引请求返回 HTTP {{status}}', {
            status: indexResponse.status,
          }),
        );
      }
      const freshIndex = parseMarketplaceIndex(await indexResponse.json());
      if (!installedResponse.data?.success) {
        throw new Error(
          installedResponse.data?.message || t('加载任务插件失败'),
        );
      }
      const freshInstalled = Array.isArray(installedResponse.data.data)
        ? installedResponse.data.data
        : [];
      const freshByKey = new Map(
        getMarketplaceUpdates(freshIndex, freshInstalled).map((item) => [
          item.plugin.key,
          item,
        ]),
      );

      for (const item of ready) {
        const key = item.plugin.key;
        const fresh = freshByKey.get(key);
        if (!matchesReviewedUpdate(item, fresh)) {
          recordResult(key, {
            status: 'skipped',
            reason: fresh?.skip || 'changed',
          });
          continue;
        }
        setCurrentKey(key);
        let result;
        try {
          const url = resolvePluginSourceUrl(
            source.index_url,
            fresh.target.path,
          );
          if (!url) {
            throw new Error(t('该插件路径无法解析到索引所在 origin 内。'));
          }
          let sourceText;
          try {
            sourceText = await fetchPluginSourceText(url);
          } catch (err) {
            if (err instanceof PluginSourceFetchError) {
              throw new Error(
                err.reason === 'too_large'
                  ? t('插件源码超过 1 MiB 上限。')
                  : t('浏览器无法抓取插件源码。托管站点可能屏蔽跨域请求或不可达。'),
              );
            }
            throw err;
          }
          const digest = await computeSourceSha256(sourceText);
          if (
            fresh.target.sha256 &&
            digest &&
            !sameHash(fresh.target.sha256, digest)
          ) {
            throw new Error(t('完整性校验失败'));
          }
          const uploadResult = await uploadPlugin({
            source: sourceText,
            remark: t('来自市场：{{name}}', { name: fresh.plugin.name }),
            enabledFlag: true,
            sourceSha256: fresh.target.sha256,
            silent: true,
          });
          if (!uploadResult?.success) {
            result = {
              status: 'failed',
              message: uploadResult?.message || t('上传失败'),
            };
          } else if (uploadResult.active === false) {
            try {
              const activateResponse = await API.post(
                `/api/plugin/task/${encodeURIComponent(key)}/activate`,
                { version: fresh.target.version },
                { skipErrorHandler: true },
              );
              if (activateResponse.data?.success) {
                result = { status: 'updated' };
              } else {
                result = {
                  status: 'activation-failed',
                  message: activateResponse.data?.message || t('操作失败'),
                };
              }
            } catch (err) {
              result = {
                status: 'activation-failed',
                message: getErrorMessage(err, t('操作失败')),
              };
            }
          } else {
            result = { status: 'updated' };
          }
        } catch (err) {
          result = {
            status: 'failed',
            message: getErrorMessage(err, t('更新失败')),
          };
        }
        recordResult(key, result);
      }
      setCurrentKey('');
      setFinished(true);
    } catch (err) {
      setRunError(getErrorMessage(err, t('更新失败')));
    } finally {
      setRunning(false);
      if (reloadPlugins) {
        reloadPlugins(true);
      }
      if (refreshIndex) {
        refreshIndex();
      }
    }
  };

  const outcomes = [...results.values()];
  const updatedCount = outcomes.filter(
    (item) => item.status === 'updated',
  ).length;
  const skippedAfterReview = outcomes.filter(
    (item) => item.status === 'skipped',
  ).length;
  const failedCount = outcomes.length - updatedCount - skippedAfterReview;
  const totalSkipped = skipped.length + skippedAfterReview;

  const renderStatus = (key) => {
    const result = results.get(key);
    if (result?.status === 'updated') {
      return (
        <span className='inline-flex items-center gap-1 text-sm text-green-600'>
          <CheckCircle2 size={14} />
          {t('已成功更新')}
        </span>
      );
    }
    if (result?.status === 'skipped') {
      return <span className='text-sm text-gray-400'>{t('已跳过')}</span>;
    }
    if (result) {
      return (
        <span className='inline-flex items-center gap-1 text-sm text-red-500'>
          <CircleAlert size={14} />
          {t('失败')}
        </span>
      );
    }
    if (running) {
      return currentKey === key ? (
        <span className='inline-flex items-center gap-1 text-sm'>
          <Spin size='small' />
          {t('更新中')}
        </span>
      ) : (
        <span className='text-sm text-gray-400'>{t('排队中')}</span>
      );
    }
    return null;
  };

  const renderResultDetail = (key) => {
    const result = results.get(key);
    if (!result) return null;
    if (result.status === 'skipped') {
      return (
        <p className='mt-1 text-xs text-gray-400'>
          {skipLabels[result.reason] || skipLabels.changed}
        </p>
      );
    }
    if (
      result.status === 'failed' ||
      result.status === 'activation-failed'
    ) {
      return (
        <div className='mt-1 space-y-0.5 text-xs text-red-500'>
          {result.status === 'activation-failed' && (
            <p className='font-medium'>{t('已上传，但启用失败。')}</p>
          )}
          <p className='break-words'>{result.message}</p>
        </div>
      );
    }
    return null;
  };

  const progressPercent =
    ready.length > 0 ? Math.round((results.size / ready.length) * 100) : 0;

  return (
    <Modal
      title={finished ? t('更新结果') : t('更新已安装插件')}
      visible
      onCancel={handleClose}
      onMaskClick={handleClose}
      closable={!running}
      maskClosable={!running}
      width={640}
      footer={
        <Space>
          <Button type='tertiary' disabled={running} onClick={handleClose}>
            {finished || ready.length === 0 ? t('关闭') : t('取消')}
          </Button>
          {!finished && ready.length > 0 && (
            <Button
              type='primary'
              loading={running}
              disabled={running}
              icon={!running ? <ListRestart size={14} /> : undefined}
              onClick={runUpdates}
            >
              {running
                ? t('更新中...')
                : t('更新全部 ({{total}})', { total: ready.length })}
            </Button>
          )}
        </Space>
      }
    >
      <div className='space-y-4'>
        <p className='text-sm text-gray-400'>
          {t('来自 {{source}} 的更新', {
            source: source?.name ? t(source.name) : '',
          })}
        </p>

        {finished && (
          <p role='status' className='text-sm font-medium'>
            {t('{{updated}} 个已更新 · {{failed}} 个失败 · {{skipped}} 个跳过', {
              updated: updatedCount,
              failed: failedCount,
              skipped: totalSkipped,
            })}
          </p>
        )}

        {running && (
          <Progress
            percent={progressPercent}
            aria-label={t('更新中...')}
            showText
          />
        )}

        {runError && (
          <Banner
            type='danger'
            title={t('更新失败')}
            description={runError}
          />
        )}

        {ready.length > 0 && (
          <ul className='divide-y overflow-hidden rounded-lg border'>
            {ready.map((item) => {
              const key = item.plugin.key;
              return (
                <li key={key} className='px-3.5 py-3'>
                  <div className='grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1'>
                    <div className='flex min-w-0 items-center gap-2.5'>
                      <PluginIcon plugin={item.plugin} size={24} />
                      <div className='min-w-0'>
                        <p className='truncate text-sm font-medium'>
                          {item.plugin.name}
                        </p>
                        <p
                          className='truncate font-mono text-xs text-gray-400'
                          title={key}
                        >
                          {key}
                        </p>
                      </div>
                    </div>
                    <div className='text-xs'>{renderStatus(key)}</div>
                  </div>
                  <div className='mt-1.5 flex items-center gap-1.5 pl-8 font-mono text-xs'>
                    <span className='text-gray-400'>
                      v{item.installed.meta?.version}
                    </span>
                    <ArrowRight size={12} className='text-gray-400' />
                    <span className='rounded bg-gray-100 px-1.5 py-0.5'>
                      v{item.target.version}
                    </span>
                  </div>
                  <div className='pl-8'>{renderResultDetail(key)}</div>
                </li>
              );
            })}
          </ul>
        )}

        {skipped.length > 0 && (
          <div>
            <Button
              type='tertiary'
              size='small'
              icon={
                skippedOpen ? (
                  <ChevronDown size={14} />
                ) : (
                  <ChevronRight size={14} />
                )
              }
              onClick={() => setSkippedOpen((open) => !open)}
            >
              {t('已跳过 ({{total}})', { total: skipped.length })}
            </Button>
            {skippedOpen && (
              <ul className='mt-2 space-y-1 rounded-md border px-3 py-2 text-xs'>
                {skipped.map((item) => (
                  <li
                    key={item.plugin.key}
                    className='flex flex-wrap justify-between gap-x-4 gap-y-1'
                  >
                    <span className='break-all font-mono'>
                      {item.plugin.key}
                    </span>
                    <span className='text-gray-400'>
                      {skipLabels[item.skip]}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {!finished && ready.length > 0 && (
          <div className='flex items-start gap-2 text-xs leading-relaxed text-gray-400'>
            <ShieldAlert size={14} className='mt-0.5 shrink-0' />
            <Typography.Text type='tertiary' size='small'>
              {t('插件可以访问渠道凭据。安装前请审查源码与差异。')}
            </Typography.Text>
          </div>
        )}
      </div>
    </Modal>
  );
};

export default MarketplaceUpdatesDialog;
