package model

import (
	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/setting/ratio_setting"
)

// 本地补丁：判断用户钱包是否处于无限额度状态（上游 model/user.go 未保留）。
// 判定依据：用户分组被标记为无限额度分组，或钱包余额已被置为无限额度值。
// 无限额度钱包余额固定不变：充值、退款、扣费都是空操作，只统计消耗。
func isUnlimitedQuotaWallet(userId int) bool {
	cache, err := GetUserCache(userId)
	if err != nil {
		// 缓存不可用时退回数据库，避免判定失效导致无限额度用户被扣费。
		var user User
		if dbErr := DB.Select("group", "quota").First(&user, userId).Error; dbErr != nil {
			return false
		}
		return ratio_setting.IsGroupUnlimited(user.Group) || common.IsUnlimitedQuota(user.Quota)
	}
	if ratio_setting.IsGroupUnlimited(cache.Group) {
		return true
	}
	return common.IsUnlimitedQuota(cache.Quota)
}
