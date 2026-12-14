package model

import (
	"errors"

	"github.com/QuantumNous/new-api/common"
	"gorm.io/gorm"
)

// 本地补丁：旧式「用户级单一访问令牌」写入（上游已改为多访问令牌表）。
func UpdateLegacyUserAccessToken(id int, token string) error {
	if id == 0 {
		return errors.New("id 为空！")
	}
	result := DB.Model(&User{}).Where("id = ?", id).Updates(map[string]any{
		"access_token": token, "access_token_created_at": common.GetTimestamp(),
	})
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

// 本地补丁：写入用户头像地址（空字符串表示清除）。
func UpdateUserAvatar(userId int, avatar string) error {
	if userId == 0 {
		return errors.New("id 为空！")
	}
	return DB.Model(&User{}).Where("id = ?", userId).Update("avatar", avatar).Error
}
