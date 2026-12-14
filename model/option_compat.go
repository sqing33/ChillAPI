package model

// 本地补丁：导出选项加载入口（本地 option.go 内部实现为小写函数）。
func LoadOptionsFromDatabase() error {
	loadOptionsFromDatabase()
	return nil
}
