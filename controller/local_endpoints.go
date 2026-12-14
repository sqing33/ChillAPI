package controller

import (
	"errors"
	"io"
	"net/http"
	"strconv"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/i18n"
	"github.com/QuantumNous/new-api/middleware"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service"
	"github.com/gin-contrib/sessions"
	"github.com/gin-gonic/gin"
)

// 本地补丁：以下端点在上游已被重构或移除，但本地 classic 前端仍在使用，
// 这里保留原有实现，语义与本地 HEAD 一致。

func Logout(c *gin.Context) {
	session := sessions.Default(c)
	session.Clear()
	if err := session.Save(); err != nil {
		common.ApiErrorI18n(c, i18n.MsgUserSessionSaveFailed)
		return
	}
	AuthLogout(c)
}

func UpdateUserAvatar(c *gin.Context) {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, service.UserAvatarMaxUploadBytes+(1<<20))
	fileHeader, err := c.FormFile("file")
	if err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			common.ApiErrorI18n(c, i18n.MsgUserAvatarTooLarge)
			return
		}
		common.ApiErrorI18n(c, i18n.MsgUserAvatarInvalidFile)
		return
	}
	if fileHeader.Size <= 0 || fileHeader.Size > service.UserAvatarMaxUploadBytes {
		common.ApiErrorI18n(c, i18n.MsgUserAvatarTooLarge)
		return
	}
	file, err := fileHeader.Open()
	if err != nil {
		common.ApiErrorI18n(c, i18n.MsgUserAvatarInvalidFile)
		return
	}
	defer file.Close()

	raw, err := io.ReadAll(io.LimitReader(file, service.UserAvatarMaxUploadBytes+1))
	if err != nil {
		common.ApiErrorI18n(c, i18n.MsgUserAvatarInvalidFile)
		return
	}
	if int64(len(raw)) > service.UserAvatarMaxUploadBytes {
		common.ApiErrorI18n(c, i18n.MsgUserAvatarTooLarge)
		return
	}

	avatar, err := service.ProcessUserAvatarImage(raw)
	if err != nil {
		if errors.Is(err, service.ErrUserAvatarTooLarge) {
			common.ApiErrorI18n(c, i18n.MsgUserAvatarTooLarge)
			return
		}
		common.ApiErrorI18n(c, i18n.MsgUserAvatarInvalidFile)
		return
	}
	if err := model.UpdateUserAvatar(c.GetInt("id"), avatar); err != nil {
		common.ApiError(c, err)
		return
	}
	common.ApiSuccess(c, gin.H{"avatar": avatar})
}

func DeleteUserAvatar(c *gin.Context) {
	if err := model.UpdateUserAvatar(c.GetInt("id"), ""); err != nil {
		common.ApiError(c, err)
		return
	}
	common.ApiSuccessI18n(c, i18n.MsgUpdateSuccess, nil)
}

func DeleteHistoryLogs(c *gin.Context) {
	targetTimestamp, _ := strconv.ParseInt(c.Query("target_timestamp"), 10, 64)
	if targetTimestamp == 0 {
		c.JSON(http.StatusOK, gin.H{
			"success": false,
			"message": "target timestamp is required",
		})
		return
	}
	var count int64
	for {
		n, err := model.DeleteOldLogBatch(c.Request.Context(), targetTimestamp, 1000)
		if err != nil {
			common.ApiError(c, err)
			return
		}
		count += n
		if n < 1000 {
			break
		}
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "",
		"data":    count,
	})
}

func GetAllTokenQuotaDates(c *gin.Context) {
	startTimestamp, endTimestamp, ok := parseFlowQuotaTimeRange(c)
	if !ok {
		return
	}
	dates, err := model.GetTokenQuotaData(startTimestamp, endTimestamp, c.Query("username"), 0)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "", "data": dates})
}

func GetUserTokenQuotaDates(c *gin.Context) {
	startTimestamp, endTimestamp, ok := parseFlowQuotaTimeRange(c)
	if !ok {
		return
	}
	if endTimestamp-startTimestamp > 2592000 {
		c.JSON(http.StatusOK, gin.H{"success": false, "message": "时间跨度不能超过 1 个月"})
		return
	}
	dates, err := model.GetTokenQuotaData(startTimestamp, endTimestamp, "", c.GetInt("id"))
	if err != nil {
		common.ApiError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "", "data": dates})
}

func GenerateAccessToken(c *gin.Context) {
	proofContext, err := common.Marshal(service.AccessTokenLegacyGenerateContext{Legacy: true})
	if err != nil {
		writeSecurityOperationError(c, err)
		return
	}
	if middleware.RequireSecurityProof(c, service.VerificationOperation{Scope: service.VerificationScopeAccessTokenGenerate, Context: proofContext}) == nil {
		return
	}
	id := c.GetInt("id")
	key, err := common.GenerateRandomKey(29 + common.GetRandomInt(4))
	if err != nil {
		writeSecurityOperationError(c, err)
		return
	}
	var existing int64
	if err := model.DB.Model(&model.User{}).Where("access_token = ?", key).Count(&existing).Error; err != nil {
		writeSecurityOperationError(c, err)
		return
	}
	if existing != 0 {
		common.ApiErrorI18n(c, i18n.MsgUuidDuplicate)
		return
	}
	if err := model.UpdateLegacyUserAccessToken(id, key); err != nil {
		writeSecurityOperationError(c, err)
		return
	}
	recordUserSecurityAudit(c, id, "access_token.generate", map[string]any{"token_ref": model.AccessTokenFingerprint(key)})
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "", "data": key})
}

func GetAccessTokenStatus(c *gin.Context) {
	status, err := model.GetUserAccessTokenStatus(c.GetInt("id"))
	if err != nil {
		writeSecurityOperationError(c, err)
		return
	}
	common.ApiSuccess(c, status)
}

func RevokeAccessToken(c *gin.Context) {
	proofContext, err := common.Marshal(service.AccessTokenRevokeContext{Legacy: true})
	if err != nil {
		writeSecurityOperationError(c, err)
		return
	}
	if middleware.RequireSecurityProof(c, service.VerificationOperation{Scope: service.VerificationScopeAccessTokenRevoke, Context: proofContext}) == nil {
		return
	}
	ref, err := model.RevokeUserAccessToken(c.GetInt("id"))
	if err != nil {
		writeSecurityOperationError(c, err)
		return
	}
	if ref != "" {
		recordUserSecurityAudit(c, c.GetInt("id"), "access_token.revoke", map[string]any{"token_ref": ref})
	}
	common.ApiSuccess(c, nil)
}
