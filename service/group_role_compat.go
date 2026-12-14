package service

import (
	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/setting"
	"github.com/QuantumNous/new-api/setting/ratio_setting"
	"github.com/gin-gonic/gin"
)

// 本地补丁：受保护分组只允许本组成员使用，root 角色豁免。
// 上游 service/group.go 已改为不带角色的可用分组解析，这里保留本地按角色过滤的语义，
// 供 middleware 等本地调用点使用，不影响上游对无角色版本的调用。
func CanUserUseGroup(userGroup string, role int, group string) bool {
	if !ratio_setting.IsGroupProtected(group) {
		return true
	}
	if role >= common.RoleRootUser {
		return true
	}
	return userGroup == group
}

// GetUserUsableGroupsForRole 在上游可用分组基础上按角色过滤受保护分组。
func GetUserUsableGroupsForRole(userGroup string, role int) map[string]string {
	groupsCopy := GetUserUsableGroups(userGroup)
	for group := range groupsCopy {
		if !CanUserUseGroup(userGroup, role, group) {
			delete(groupsCopy, group)
		}
	}
	return groupsCopy
}

func GroupInUserUsableGroupsForRole(userGroup string, role int, groupName string) bool {
	_, ok := GetUserUsableGroupsForRole(userGroup, role)[groupName]
	return ok
}

func IsUserSelectableGroupForRole(userGroup string, role int, groupName string) bool {
	if groupName == "" || groupName == "auto" {
		return false
	}
	return GroupInUserUsableGroupsForRole(userGroup, role, groupName) && ratio_setting.ContainsGroupRatio(groupName)
}

func GetUserAutoGroupForRole(userGroup string, role int) []string {
	autoGroups := make([]string, 0)
	seen := make(map[string]struct{})
	for _, group := range setting.GetAutoGroups() {
		if !IsUserSelectableGroupForRole(userGroup, role, group) {
			continue
		}
		if _, ok := seen[group]; ok {
			continue
		}
		seen[group] = struct{}{}
		autoGroups = append(autoGroups, group)
	}
	return autoGroups
}

func FilterUserTokenAutoGroupsForRole(userGroup string, role int, groups []string) []string {
	maxCount := setting.GetMaxTokenAutoGroups()
	filtered := make([]string, 0, min(len(groups), maxCount))
	seen := make(map[string]struct{})
	for _, group := range groups {
		if !IsUserSelectableGroupForRole(userGroup, role, group) {
			continue
		}
		if _, ok := seen[group]; ok {
			continue
		}
		seen[group] = struct{}{}
		filtered = append(filtered, group)
		if len(filtered) == maxCount {
			break
		}
	}
	return filtered
}

// GetRequestAutoGroupsForRole 解析当前令牌的 Auto 分组：
// 缺少上下文值表示沿用全局 Auto 列表，存在（即使为空）则是令牌自己的快照。
func GetRequestAutoGroupsForRole(c *gin.Context, userGroup string, role int) []string {
	value, ok := common.GetContextKey(c, constant.ContextKeyTokenAutoGroups)
	if !ok {
		return GetUserAutoGroupForRole(userGroup, role)
	}
	groups, ok := value.([]string)
	if !ok {
		return []string{}
	}
	return FilterUserTokenAutoGroupsForRole(userGroup, role, groups)
}
