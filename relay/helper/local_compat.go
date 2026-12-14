package helper

import (
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
)

// ExtendWriteDeadline 本地补丁：每次流式写入前把连接写超时往后推。
// 尽力而为，不支持 deadline 的 writer（如 httptest recorder）直接忽略。
func ExtendWriteDeadline(c *gin.Context) {
	if c == nil || c.Writer == nil {
		return
	}
	_ = http.NewResponseController(c.Writer).SetWriteDeadline(time.Now().Add(streamWriteTimeout))
}
