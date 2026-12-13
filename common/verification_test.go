package common

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
)

func TestConsumeCodeWithKeyIsSingleUse(t *testing.T) {
	key := "reset-single-use@example.test"
	code := "single-use-code"
	RegisterVerificationCodeWithKey(key, code, PasswordResetPurpose)
	t.Cleanup(func() { DeleteKey(key, PasswordResetPurpose) })

	assert.True(t, ConsumeCodeWithKey(key, code, PasswordResetPurpose))
	// 同一枚码第二次兑换必须失败，防止链接被重放
	assert.False(t, ConsumeCodeWithKey(key, code, PasswordResetPurpose))
}

func TestConsumeCodeWithKeyKeepsCodeOnWrongInput(t *testing.T) {
	key := "reset-wrong-code@example.test"
	code := "expected-code"
	RegisterVerificationCodeWithKey(key, code, PasswordResetPurpose)
	t.Cleanup(func() { DeleteKey(key, PasswordResetPurpose) })

	assert.False(t, ConsumeCodeWithKey(key, "wrong-code", PasswordResetPurpose))
	// 输错不应作废验证码，用户仍可凭正确的码完成重置
	assert.True(t, ConsumeCodeWithKey(key, code, PasswordResetPurpose))
}

func TestConsumeCodeWithKeyRejectsExpiredCode(t *testing.T) {
	key := "reset-expired@example.test"
	code := "expired-code"
	previousValidMinutes := VerificationValidMinutes
	VerificationValidMinutes = 0
	t.Cleanup(func() {
		VerificationValidMinutes = previousValidMinutes
		DeleteKey(key, PasswordResetPurpose)
	})

	RegisterVerificationCodeWithKey(key, code, PasswordResetPurpose)
	time.Sleep(time.Millisecond)
	assert.False(t, ConsumeCodeWithKey(key, code, PasswordResetPurpose))
	// 过期码应当被清除，不能因为时钟回拨等原因重新生效
	assert.False(t, VerifyCodeWithKey(key, code, PasswordResetPurpose))
}
