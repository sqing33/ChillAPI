package router

import "path"

// 本地补丁：与 gin 的路由路径拼接保持一致（保留相对路径的尾斜杠），
// 供路由键与 c.FullPath() 对齐。
func joinPaths(absolutePath, relativePath string) string {
	if relativePath == "" {
		return absolutePath
	}
	finalPath := path.Join(absolutePath, relativePath)
	if relativePath[len(relativePath)-1] == '/' && finalPath[len(finalPath)-1] != '/' {
		return finalPath + "/"
	}
	return finalPath
}
