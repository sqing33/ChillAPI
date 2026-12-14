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

import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { API, showError, showSuccess } from '../../helpers';
import { ITEMS_PER_PAGE } from '../../constants';
import { useTableCompactMode } from '../common/useTableCompactMode';
import { useSecurityProof } from '../common/useSecurityProof';
import { secureProofHeaders } from '../../services/securityProof';

// 用户页使用独立的分页存储键，避免与 /channel、/log 共用的 page-size 互相串扰
const USER_PAGE_SIZE_KEY = 'user-page-size';
// 列设置持久化键
const USERS_COLUMNS_STORAGE_KEY = 'users-table-columns';

const USER_COLUMN_KEYS = {
  ID: 'id',
  USERNAME: 'username',
  AVATAR: 'avatar',
  INFO: 'info',
  QUOTA_USAGE: 'quota_usage',
  GROUP: 'group',
  CONCURRENCY: 'current_concurrency',
  ROLE: 'role',
  INVITE: 'invite',
  CREATED_AT: 'created_at',
  LAST_LOGIN_AT: 'last_login_at',
  OPERATE: 'operate',
};

// 默认展示的列；邀请信息与创建时间信息量较低，默认隐藏
const getDefaultUserColumnVisibility = () => ({
  [USER_COLUMN_KEYS.ID]: false,
  [USER_COLUMN_KEYS.USERNAME]: true,
  [USER_COLUMN_KEYS.AVATAR]: true,
  [USER_COLUMN_KEYS.INFO]: true,
  [USER_COLUMN_KEYS.QUOTA_USAGE]: true,
  [USER_COLUMN_KEYS.GROUP]: true,
  [USER_COLUMN_KEYS.CONCURRENCY]: true,
  [USER_COLUMN_KEYS.ROLE]: true,
  [USER_COLUMN_KEYS.INVITE]: false,
  [USER_COLUMN_KEYS.CREATED_AT]: false,
  [USER_COLUMN_KEYS.LAST_LOGIN_AT]: true,
  [USER_COLUMN_KEYS.OPERATE]: true,
});

export const useUsersData = () => {
  const { t } = useTranslation();
  const [compactMode, setCompactMode] = useTableCompactMode('users');

  // 管理员用户管理操作（封禁/升降级/删除/重置 Passkey/2FA）需要 step-up 证明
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

  const requireAdminProof = async ({ scope, context, title, onSuccess }) => {
    try {
      await requireProof({ scope, context, title, onSuccess });
    } catch (error) {
      showError(error?.message || t('操作失败'));
    }
  };

  // State management
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activePage, setActivePage] = useState(1);
  const [pageSize, setPageSize] = useState(
    () => parseInt(localStorage.getItem(USER_PAGE_SIZE_KEY)) || ITEMS_PER_PAGE,
  );
  // Column visibility
  const [showColumnSelector, setShowColumnSelector] = useState(false);
  const [visibleColumns, setVisibleColumns] = useState(() => {
    const defaults = getDefaultUserColumnVisibility();
    try {
      const saved = localStorage.getItem(USERS_COLUMNS_STORAGE_KEY);
      // 用默认值兜底，新增列在旧存档里缺失时仍能获得默认值
      if (saved) return { ...defaults, ...JSON.parse(saved) };
    } catch (_) {}
    return defaults;
  });

  useEffect(() => {
    if (Object.keys(visibleColumns).length > 0) {
      localStorage.setItem(
        USERS_COLUMNS_STORAGE_KEY,
        JSON.stringify(visibleColumns),
      );
    }
  }, [visibleColumns]);

  const handleColumnVisibilityChange = (columnKey, checked) => {
    // 操作列不允许隐藏，否则管理员无法编辑或删除用户
    if (columnKey === USER_COLUMN_KEYS.OPERATE) return;
    setVisibleColumns((prev) => ({ ...prev, [columnKey]: checked }));
  };

  const handleSelectAllColumns = (checked) => {
    const next = {};
    Object.keys(USER_COLUMN_KEYS).forEach((k) => {
      const key = USER_COLUMN_KEYS[k];
      next[key] = key === USER_COLUMN_KEYS.OPERATE ? true : checked;
    });
    setVisibleColumns(next);
  };

  const initDefaultColumns = () => {
    setVisibleColumns(getDefaultUserColumnVisibility());
  };

  // 列表固定按并发降序、并发相同再按最后登录时间降序
  const buildUserSortParam = () => '&sort_by=concurrency';
  const [searching, setSearching] = useState(false);
  const [groupOptions, setGroupOptions] = useState([]);
  const [userCount, setUserCount] = useState(0);

  // Modal states
  const [showAddUser, setShowAddUser] = useState(false);
  const [showEditUser, setShowEditUser] = useState(false);
  const [editingUser, setEditingUser] = useState({
    id: undefined,
  });

  // Form initial values
  const formInitValues = {
    searchKeyword: '',
    searchGroup: '',
    searchStatus: '',
    searchRole: '',
  };

  // Form API reference
  const [formApi, setFormApi] = useState(null);

  // Get form values helper function
  const getFormValues = () => {
    const formValues = formApi ? formApi.getValues() : {};
    return {
      searchKeyword: formValues.searchKeyword || '',
      searchGroup: formValues.searchGroup || '',
      searchStatus: formValues.searchStatus || '',
      searchRole: formValues.searchRole || '',
    };
  };

  // Set user format with key field
  const setUserFormat = (users) => {
    for (let i = 0; i < users.length; i++) {
      users[i].key = users[i].id;
    }
    setUsers(users);
  };

  // Load users data
  const loadUsers = async (startIdx, pageSize) => {
    setLoading(true);
    const res = await API.get(
      `/api/user/?p=${startIdx}&page_size=${pageSize}${buildUserSortParam()}`,
    );
    const { success, message, data } = res.data;
    if (success) {
      const newPageData = data.items;
      setActivePage(data.page);
      setUserCount(data.total);
      setUserFormat(newPageData);
    } else {
      showError(message);
    }
    setLoading(false);
  };

  // Search users with keyword, group, status and role
  const searchUsers = async (
    startIdx,
    pageSize,
    searchKeyword = null,
    searchGroup = null,
    searchStatus = null,
    searchRole = null,
  ) => {
    // If no parameters passed, get values from form
    if (
      searchKeyword === null ||
      searchGroup === null ||
      searchStatus === null ||
      searchRole === null
    ) {
      const formValues = getFormValues();
      searchKeyword = formValues.searchKeyword;
      searchGroup = formValues.searchGroup;
      searchStatus = formValues.searchStatus;
      searchRole = formValues.searchRole;
    }

    if (!searchKeyword && !searchGroup && !searchStatus && !searchRole) {
      // If no filter is set, load users instead
      await loadUsers(startIdx, pageSize);
      return;
    }
    setSearching(true);
    const query = new URLSearchParams({
      keyword: searchKeyword || '',
      group: searchGroup || '',
      status: searchStatus || '',
      role: searchRole || '',
      p: String(startIdx),
      page_size: String(pageSize),
    });
    const res = await API.get(
      `/api/user/search?${query.toString()}${buildUserSortParam()}`,
    );
    const { success, message, data } = res.data;
    if (success) {
      const newPageData = data.items;
      setActivePage(data.page);
      setUserCount(data.total);
      setUserFormat(newPageData);
    } else {
      showError(message);
    }
    setSearching(false);
  };

  // Manage user operations (promote, demote, enable, disable, delete)
  const manageUser = async (userId, action) => {
    const isDelete = action === 'delete';
    const performManage = async (proof) => {
      // Trigger loading state to force table re-render
      setLoading(true);
      try {
        const res = await API.post(
          '/api/user/manage',
          { id: userId, action },
          { headers: secureProofHeaders(proof) },
        );

        const { success, message } = res.data;
        if (success) {
          showSuccess(t('操作成功完成！'));
          const user = res.data.data;

          // Create a new array and new object to ensure React detects changes
          const newUsers = users.map((u) => {
            if (u.id === userId) {
              if (isDelete) {
                return { ...u, DeletedAt: new Date() };
              }
              return { ...u, status: user.status, role: user.role };
            }
            return u;
          });

          setUsers(newUsers);
        } else {
          showError(message);
        }
      } finally {
        setLoading(false);
      }
    };

    await requireAdminProof({
      scope: isDelete ? 'admin.user.delete' : 'admin.user.manage',
      context: isDelete ? { user_id: userId } : { user_id: userId, action },
      title: t('管理员安全验证'),
      onSuccess: performManage,
    });
  };

  const resetUserPasskey = async (user) => {
    if (!user) {
      return;
    }
    await requireAdminProof({
      scope: 'admin.user.passkey.reset',
      context: { user_id: user.id },
      title: t('管理员安全验证'),
      onSuccess: async (proof) => {
        try {
          const res = await API.delete(`/api/user/${user.id}/reset_passkey`, {
            headers: secureProofHeaders(proof),
          });
          const { success, message } = res.data;
          if (success) {
            showSuccess(t('Passkey 已重置'));
          } else {
            showError(message || t('操作失败，请重试'));
          }
        } catch (error) {
          showError(t('操作失败，请重试'));
        }
      },
    });
  };

  const resetUserTwoFA = async (user) => {
    if (!user) {
      return;
    }
    await requireAdminProof({
      scope: 'admin.user.2fa.disable',
      context: { user_id: user.id },
      title: t('管理员安全验证'),
      onSuccess: async (proof) => {
        try {
          const res = await API.delete(`/api/user/${user.id}/2fa`, {
            headers: secureProofHeaders(proof),
          });
          const { success, message } = res.data;
          if (success) {
            showSuccess(t('二步验证已重置'));
          } else {
            showError(message || t('操作失败，请重试'));
          }
        } catch (error) {
          showError(t('操作失败，请重试'));
        }
      },
    });
  };

  // Handle page change
  const handlePageChange = (page) => {
    setActivePage(page);
    const { searchKeyword, searchGroup, searchStatus, searchRole } =
      getFormValues();
    if (
      searchKeyword === '' &&
      searchGroup === '' &&
      searchStatus === '' &&
      searchRole === ''
    ) {
      loadUsers(page, pageSize).then();
    } else {
      searchUsers(
        page,
        pageSize,
        searchKeyword,
        searchGroup,
        searchStatus,
        searchRole,
      ).then();
    }
  };

  // Handle page size change
  const handlePageSizeChange = async (size) => {
    localStorage.setItem(USER_PAGE_SIZE_KEY, size + '');
    setPageSize(size);
    setActivePage(1);
    // 改分页后回到第一页，这里传 startIdx=0 而不是旧的 activePage
    loadUsers(0, size)
      .then()
      .catch((reason) => {
        showError(reason);
      });
  };

  // Handle table row styling for disabled/deleted users
  const handleRow = (record, index) => {
    if (record.DeletedAt !== null || record.status !== 1) {
      return {
        style: {
          background: 'var(--semi-color-disabled-border)',
        },
      };
    } else {
      return {};
    }
  };

  // Refresh data
  const refresh = async (page = activePage) => {
    const { searchKeyword, searchGroup, searchStatus, searchRole } =
      getFormValues();
    if (
      searchKeyword === '' &&
      searchGroup === '' &&
      searchStatus === '' &&
      searchRole === ''
    ) {
      await loadUsers(page, pageSize);
    } else {
      await searchUsers(
        page,
        pageSize,
        searchKeyword,
        searchGroup,
        searchStatus,
        searchRole,
      );
    }
  };

  // Fetch groups data
  const fetchGroups = async () => {
    try {
      let res = await API.get(`/api/group/`);
      if (res === undefined) {
        return;
      }
      setGroupOptions(
        res.data.data.map((group) => ({
          label: group,
          value: group,
        })),
      );
    } catch (error) {
      showError(error.message);
    }
  };

  // Modal control functions
  const closeAddUser = () => {
    setShowAddUser(false);
  };

  const closeEditUser = () => {
    setShowEditUser(false);
    setEditingUser({
      id: undefined,
    });
  };

  // Initialize data on component mount
  useEffect(() => {
    // 首个请求直接用回读的 pageSize，避免后端按默认值回传把状态打回去
    const localPageSize =
      parseInt(localStorage.getItem(USER_PAGE_SIZE_KEY)) || ITEMS_PER_PAGE;
    setPageSize(localPageSize);
    loadUsers(0, localPageSize)
      .then()
      .catch((reason) => {
        showError(reason);
      });
    fetchGroups().then();
  }, []);

  return {
    // Data state
    users,
    loading,
    activePage,
    pageSize,
    USER_COLUMN_KEYS,
    showColumnSelector,
    setShowColumnSelector,
    visibleColumns,
    handleColumnVisibilityChange,
    handleSelectAllColumns,
    initDefaultColumns,
    userCount,
    searching,
    groupOptions,

    // Modal state
    showAddUser,
    showEditUser,
    editingUser,
    setShowAddUser,
    setShowEditUser,
    setEditingUser,

    // Form state
    formInitValues,
    formApi,
    setFormApi,

    // UI state
    compactMode,
    setCompactMode,

    // Actions
    loadUsers,
    searchUsers,
    manageUser,
    resetUserPasskey,
    resetUserTwoFA,
    handlePageChange,
    handlePageSizeChange,
    handleRow,
    refresh,
    closeAddUser,
    closeEditUser,
    getFormValues,

    // 管理员 step-up 证明弹窗状态
    proofState,
    submitProof,
    cancelProof,
    selectProofMethod,
    setProofCode,
    setProofPassword,
    setProofProvider,

    // Translation
    t,
  };
};
