package middleware

import (
	"net/http"
	"net/http/httptest"

	"github.com/gin-gonic/gin"
)

// middlewareBearerRequest 本地补丁：本地 auth_test.go 未包含该测试辅助函数，
// 这里补一份供 header 导航测试复用（仅测试构建可见）。
func middlewareBearerRequest(router *gin.Engine, path, token string) *httptest.ResponseRecorder {
	recorder := httptest.NewRecorder()
	request, _ := http.NewRequest("GET", path, nil)
	request.Header.Set("Authorization", "Bearer "+token)
	router.ServeHTTP(recorder, request)
	return recorder
}
