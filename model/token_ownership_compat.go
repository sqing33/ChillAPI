package model

// 本地补丁：令牌归属批量查询（上游 model/token.go 未保留）。
// 性能指标等历史数据比令牌活得久，查询包含已软删除的令牌。
type TokenOwnership struct {
	Id     int
	UserId int
	Name   string
	// TokenGroup 是用户给令牌打的标签（组织分组），用于同名令牌的区分。
	TokenGroup string
	// OwnerName 是归属用户的用户名；用户被删除后为空。
	OwnerName string
}

func GetTokenOwnerships(ids []int) (map[int]TokenOwnership, error) {
	result := make(map[int]TokenOwnership, len(ids))
	if len(ids) == 0 {
		return result, nil
	}
	var rows []struct {
		Id         int
		UserId     int
		Name       string
		TokenGroup string
		OwnerName  *string
	}
	if err := DB.Unscoped().
		Table("tokens").
		Select("tokens.id, tokens.user_id, tokens.name, tokens.token_group, users.username AS owner_name").
		Joins("LEFT JOIN users ON users.id = tokens.user_id").
		Where("tokens.id IN ?", ids).
		Scan(&rows).Error; err != nil {
		return nil, err
	}
	for _, row := range rows {
		ownership := TokenOwnership{Id: row.Id, UserId: row.UserId, Name: row.Name, TokenGroup: row.TokenGroup}
		if row.OwnerName != nil {
			ownership.OwnerName = *row.OwnerName
		}
		result[row.Id] = ownership
	}
	return result, nil
}
