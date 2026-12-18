package model

// TokenQuotaData 是数据看板按令牌维度聚合的用量，用于「令牌消耗占比」饼图。
type TokenQuotaData struct {
	TokenID   int    `json:"token_id" gorm:"column:token_id"`
	TokenName string `json:"token_name" gorm:"-"`
	// TokenGroup 是用户给令牌打的标签。同名令牌可以靠标签区分，前端图例用它
	// 代替旧的 #2/#3 序号；令牌没有标签时为空。
	TokenGroup string `json:"token_group" gorm:"-"`
	// OwnerName 是令牌归属的用户名。管理员不带用户名筛选时，同名令牌可能分属
	// 不同用户，前端靠它区分；用户已删除时为空。
	OwnerName string `json:"owner_name" gorm:"-"`
	Count     int    `json:"count" gorm:"column:count"`
	Quota     int    `json:"quota" gorm:"column:quota"`
	TokenUsed int    `json:"token_used" gorm:"column:token_used"`
}

// GetTokenQuotaData 按令牌聚合 quota_data 的用量。
// userID > 0 时只统计该用户（普通用户看自己的令牌）；否则按 username 过滤，
// username 为空则统计全部用户（管理员看全局）。
// 历史行里 token_id 为 0 的记录（早期数据、无令牌的计费）会单独聚成一桶，
// 由前端渲染为「未知令牌」。
func GetTokenQuotaData(startTime int64, endTime int64, username string, userID int) ([]*TokenQuotaData, error) {
	rows := make([]*TokenQuotaData, 0)
	query := DB.Table("quota_data").
		Select("token_id, sum(count) as count, sum(quota) as quota, sum(token_used) as token_used").
		Where("created_at >= ? and created_at <= ?", startTime, endTime)
	if userID > 0 {
		query = query.Where("user_id = ?", userID)
	} else if username != "" {
		query = query.Where("username = ?", username)
	}
	if err := query.Group("token_id").Order("quota DESC").Find(&rows).Error; err != nil {
		return nil, err
	}

	tokenIDs := make([]int, 0, len(rows))
	for _, row := range rows {
		if row.TokenID > 0 {
			tokenIDs = append(tokenIDs, row.TokenID)
		}
	}
	// 用量数据的生命周期比令牌长，令牌被删除后历史行仍需要一个名称，
	// 所以这里包含已软删除的令牌。
	ownerships, err := GetTokenOwnerships(tokenIDs)
	if err != nil {
		return nil, err
	}
	for _, row := range rows {
		if ownership, ok := ownerships[row.TokenID]; ok {
			row.TokenName = ownership.Name
			row.TokenGroup = ownership.TokenGroup
			row.OwnerName = ownership.OwnerName
		}
	}
	return rows, nil
}
