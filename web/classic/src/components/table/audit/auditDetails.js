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

import { timestamp2string } from '../../../helpers';

export const AUDIT_CATEGORY_LABEL_KEYS = {
  login: '登录',
  security: '安全',
  operation: '管理操作',
  access_token: '访问令牌',
};

const AUDIT_ROLE_LABELS = {
  0: '访客',
  1: '普通用户',
  10: '管理员',
  100: '超级管理员',
};

const SCOPE_LABEL_KEYS = {
  View: '查看',
  Edit: '编辑',
  'Reveal full keys': '查看完整密钥',
  'Read channels': '读取渠道',
  'Operate channels': '操作渠道',
  'Edit channel routing': '编辑渠道路由',
  'Edit sensitive channel settings': '编辑渠道敏感设置',
  'View channel secrets': '查看渠道密钥',
  'Bind task plugins': '绑定任务插件',
  "View other accounts' audit logs": '查看其他账号的审计日志',
  Profile: '个人资料',
  'API keys': 'API 密钥',
  Usage: '用量',
  Wallet: '钱包',
  'Account security': '账户安全',
  Users: '用户',
  'Billing management': '计费管理',
  Models: '模型',
  Deployments: '部署',
  Logs: '日志',
  'Redemption codes': '兑换码',
  Groups: '分组',
  'System settings': '系统设置',
  'Task plugins': '任务插件',
  Operations: '运维',
  'Channel Management': '渠道管理',
  'Audit Logs': '审计日志',
  'Task Plugin': '任务插件',
};

const TOKEN_FAILURE_REASON_KEYS = {
  expired: '访问令牌已过期',
  scope_denied: '访问令牌缺少所需权限',
  route_undeclared: '访问令牌无法使用此功能',
  session_required: '此功能需要登录控制台',
};

export const isAuditDetailObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

export const parseAuditOther = (raw) => {
  if (raw === null || raw === undefined || raw === '') {
    return { metadata: null, unavailable: false };
  }
  let parsed = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return { metadata: null, unavailable: true };
    }
  }
  if (!isAuditDetailObject(parsed)) {
    return { metadata: null, unavailable: true };
  }
  return { metadata: parsed, unavailable: false };
};

export function auditFieldLabel(key, t) {
  switch (key) {
    case 'status':
      return t('状态');
    case 'role':
      return t('角色');
    case 'changed_fields':
      return t('修改字段');
    case 'changed':
      return t('状态已变更');
    case 'count':
      return t('数量');
    case 'total':
      return t('总计');
    case 'requested_redemption_ids':
      return t('请求的兑换码 ID');
    case 'requested_ids':
      return t('请求的令牌 ID');
    case 'returned_ids':
      return t('返回的令牌 ID');
    case 'requested_ids_truncated':
      return t('请求的令牌 ID 已截断');
    case 'expired_time':
      return t('过期时间');
    case 'remain_quota':
      return t('剩余额度');
    case 'unlimited_quota':
      return t('无限额度');
    case 'model_limits_enabled':
      return t('模型限制已启用');
    case 'model_limits':
      return t('模型限制');
    case 'allow_ips':
      return t('IP 白名单（支持 CIDR）');
    case 'allow_user_quota_query':
      return t('允许查询用户额度');
    case 'auto_groups':
      return t('自动分组链');
    case 'cross_group_retry':
      return t('跨分组重试');
    case 'sourceId':
      return t('源 ID');
    case 'id':
      return 'ID';
    case 'name':
      return t('名称');
    case 'username':
      return t('用户名');
    case 'target_user_id':
      return t('用户 ID');
    case 'plan_id':
      return t('套餐 ID');
    case 'plan_title':
      return t('套餐名称');
    case 'reset_count':
      return t('重置次数');
    case 'user_count':
      return t('用户数');
    case 'advance_reset_time':
      return t('提前重置时间');
    case 'bindingType':
      return t('绑定类型');
    case 'from':
      return t('原值');
    case 'to':
      return t('新值');
    case 'action':
      return t('操作');
    case 'method':
      return t('验证方式');
    case 'key':
      return t('键');
    case 'tag':
      return t('标签');
    case 'group':
      return t('分组');
    case 'models':
      return t('模型');
    case 'type':
      return t('类型');
    case 'base_url':
      return t('基础 URL');
    case 'quota':
      return t('额度');
    case 'admin_info':
      return t('操作管理员');
    case 'audit_info':
      return t('请求信息');
    case 'token_id':
      return t('令牌 ID');
    case 'token_ref':
      return t('令牌标识');
    case 'scopes':
      return t('令牌权限');
    case 'previous_scopes':
      return t('之前的权限');
    case 'expires_at':
      return t('过期时间');
    case 'required_scope':
      return t('所需权限');
    case 'failure_reason':
      return t('失败原因');
    case 'legacy':
      return t('旧版令牌');
    case 'revoked_access_tokens':
      return t('已撤销的访问令牌');
    case 'verification_method':
      return t('验证方式');
    case 'password_reset':
      return t('重置密码');
    case 'admin_permissions_updated':
      return t('管理员权限已更新');
    case 'provider_id':
      return t('提供商 ID');
    case 'root_info':
      return t('Root 信息');
    default:
      return key;
  }
}

export function loginMethodLabel(method, t) {
  const normalized =
    typeof method === 'string' ? method.trim().toLowerCase() : '';
  switch (normalized) {
    case 'password':
      return t('密码');
    case '2fa':
      return t('两步验证');
    case 'passkey':
      return t('通行密钥');
    case 'wechat':
      return t('微信');
    case 'telegram':
      return 'Telegram';
    case 'oauth':
      return 'OAuth';
    case 'unknown':
    case '':
      return t('未知');
    default:
      break;
  }
  if (!normalized.startsWith('oauth:')) return method;
  const provider = normalized.slice('oauth:'.length);
  const providerNames = {
    discord: 'Discord',
    github: 'GitHub',
    linuxdo: 'LinuxDO',
    oidc: 'OIDC',
  };
  return `OAuth · ${providerNames[provider] || provider}`;
}

const translateScopeLabel = (labelKey, t) => {
  const chineseKey = SCOPE_LABEL_KEYS[labelKey];
  return chineseKey ? t(chineseKey) : labelKey;
};

const describeAccessTokenScopes = (scopes, resources, t) => {
  const granted = new Set(scopes);
  if (!Array.isArray(resources) || resources.length === 0) {
    return t('{{count}} 项权限', { count: granted.size });
  }
  const matched = new Set();
  const rows = {};
  for (const resource of resources) {
    const labels = [];
    for (const action of resource.actions || []) {
      const scope = `${resource.resource}:${action.action}`;
      if (!granted.has(scope) || matched.has(scope)) continue;
      matched.add(scope);
      labels.push(translateScopeLabel(action.label_key, t));
    }
    if (labels.length) {
      rows[translateScopeLabel(resource.label_key, t)] = labels.join(', ');
    }
  }
  const unavailable = granted.size - matched.size;
  if (!unavailable) return rows;
  const note = t('{{count}} 项权限已不可用', { count: unavailable });
  if (!matched.size) return note;
  rows[t('其他')] = note;
  return rows;
};

const formatActorRole = (role, t) => {
  if (Object.prototype.hasOwnProperty.call(AUDIT_ROLE_LABELS, role)) {
    return t(AUDIT_ROLE_LABELS[role]);
  }
  return '';
};

export function buildAuditDetails(entry, t, options = {}) {
  const { metadata, unavailable } = parseAuditOther(entry?.other);
  const meta = metadata || {};
  const op = isAuditDetailObject(meta.op) ? meta.op : {};
  const action =
    typeof op.action === 'string' && op.action
      ? op.action
      : entry?.action || '';
  const params = isAuditDetailObject(op.params) ? { ...op.params } : {};
  const admin = isAuditDetailObject(meta.admin_info) ? meta.admin_info : {};
  const auditInfo = isAuditDetailObject(meta.audit_info) ? meta.audit_info : {};

  const actorName =
    typeof admin.admin_username === 'string' && admin.admin_username
      ? admin.admin_username
      : entry?.username || '';
  const actorId =
    admin.admin_id !== undefined &&
    admin.admin_id !== null &&
    admin.admin_id !== ''
      ? admin.admin_id
      : entry?.user_id;
  let actor = actorName;
  if (actorId) {
    actor = actorName ? `${actorName} (ID: ${actorId})` : `ID: ${actorId}`;
  }
  const actorRole = formatActorRole(entry?.actor_role, t);

  const rawAuthMethod =
    entry?.auth_method ||
    (typeof admin.auth_method === 'string' ? admin.auth_method : '');
  let authentication = rawAuthMethod;
  if (rawAuthMethod === 'session') authentication = t('会话');
  else if (rawAuthMethod === 'access_token') authentication = t('访问令牌');
  else if (rawAuthMethod) authentication = loginMethodLabel(rawAuthMethod, t);

  let targetName = '';
  if (typeof params.name === 'string') targetName = params.name;
  else if (typeof params.username === 'string') targetName = params.username;
  const targetId =
    typeof params.id === 'number' || typeof params.id === 'string'
      ? params.id
      : undefined;
  let target = targetName;
  if (targetId !== undefined && targetId !== '') {
    target = targetName ? `${targetName} (ID: ${targetId})` : `ID: ${targetId}`;
  }
  if (target) {
    delete params.id;
    delete params.name;
    delete params.username;
  }

  const fields = [];
  if (
    Array.isArray(params.changed_fields) &&
    params.changed_fields.every((field) => typeof field === 'string')
  ) {
    let changes = t('字段变更未记录');
    if (params.changed_fields.length) {
      changes = params.changed_fields
        .map((field) => auditFieldLabel(field, t))
        .join(', ');
    }
    fields.push({ label: t('修改字段'), value: changes });
    delete params.changed_fields;
  }
  if (action.startsWith('channel.') && typeof params.status === 'number') {
    if (params.status === 1) params.status = t('已启用');
    else if (params.status === 2) params.status = t('已禁用');
    else if (params.status === 3) params.status = t('自动禁用');
  }
  if (typeof params.role === 'number' && params.role in AUDIT_ROLE_LABELS) {
    params.role = t(AUDIT_ROLE_LABELS[params.role]);
  }
  if (typeof params.method === 'string') {
    params.method = loginMethodLabel(params.method, t);
  }
  if (typeof params.verification_method === 'string') {
    params.verification_method = loginMethodLabel(
      params.verification_method,
      t,
    );
  }
  for (const key of ['scopes', 'previous_scopes']) {
    const scopes = params[key];
    if (
      !Array.isArray(scopes) ||
      !scopes.every((scope) => typeof scope === 'string')
    ) {
      continue;
    }
    fields.push({
      label: auditFieldLabel(key, t),
      value: describeAccessTokenScopes(scopes, options.scopeResources, t),
    });
    delete params[key];
  }
  if (typeof params.expires_at === 'number') {
    fields.push({
      label: t('过期时间'),
      value: params.expires_at
        ? timestamp2string(params.expires_at)
        : t('永不过期'),
    });
    delete params.expires_at;
  }
  if (
    entry?.category === 'access_token' &&
    typeof params.failure_reason === 'string'
  ) {
    params.failure_reason = TOKEN_FAILURE_REASON_KEYS[params.failure_reason]
      ? t(TOKEN_FAILURE_REASON_KEYS[params.failure_reason])
      : params.failure_reason;
  }
  if (
    action === 'channel.status_update_batch' &&
    typeof params.count === 'number' &&
    typeof params.total === 'number'
  ) {
    fields.push({
      label: t('已变更 / 总计'),
      value: `${params.count} / ${params.total}`,
    });
    delete params.count;
    delete params.total;
  }
  for (const [key, value] of Object.entries(params)) {
    fields.push({ label: auditFieldLabel(key, t), value });
  }
  if (
    typeof meta.login_method === 'string' &&
    meta.login_method &&
    params.method === undefined
  ) {
    fields.push({
      label: t('登录方式'),
      value: loginMethodLabel(meta.login_method, t),
    });
  }

  const extra = { ...meta };
  delete extra.op;
  delete extra.admin_info;
  delete extra.audit_info;
  delete extra.login_method;
  delete extra.user_agent;
  const adminExtra = { ...admin };
  for (const key of [
    'admin_id',
    'admin_username',
    'admin_role',
    'auth_method',
  ]) {
    delete adminExtra[key];
  }
  if (Object.keys(adminExtra).length) extra.admin_info = adminExtra;
  if (isAuditDetailObject(meta.audit_info)) {
    const auditExtra = { ...auditInfo };
    for (const key of ['method', 'route', 'path', 'status', 'success']) {
      delete auditExtra[key];
    }
    if (Object.keys(auditExtra).length) extra.audit_info = auditExtra;
  }

  return {
    action,
    actor,
    actorRole,
    target,
    authentication,
    fields,
    extra,
    metadataUnavailable: unavailable,
  };
}
