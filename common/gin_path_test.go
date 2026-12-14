package common_test

import (
	"net/http/httptest"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/relaykit/dto"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
)

func TestNormalizeRelayPath(t *testing.T) {
	assert.Equal(t, "/v1/chat/completions", common.NormalizeRelayPath("/pg/chat/completions"))
	assert.Equal(t, "/v1/", common.NormalizeRelayPath("/pg/"))
	assert.Equal(t, "/v1/chat/completions", common.NormalizeRelayPath("/v1/chat/completions"))
	assert.Equal(t, "/api/channel", common.NormalizeRelayPath("/api/channel"))
}

func TestUpstreamAddressesIncludesConfiguredChannelAndProxy(t *testing.T) {
	c, _ := gin.CreateTestContext(httptest.NewRecorder())
	c.Set(string(constant.ContextKeyChannelBaseUrl), "https://api.custom.example")
	c.Set(string(constant.ContextKeyChannelSetting), dto.ChannelSettings{Proxy: "http://proxy.internal:8080"})
	c.Set(string(constant.ContextKeyUpstreamRequestOrigin), "https://route.custom.example")

	addresses := common.UpstreamAddresses(c)
	assert.Contains(t, addresses, "https://api.custom.example")
	assert.Contains(t, addresses, "http://proxy.internal:8080")
	assert.Contains(t, addresses, "https://route.custom.example")

	preset, _ := gin.CreateTestContext(httptest.NewRecorder())
	preset.Set(string(constant.ContextKeyChannelBaseUrl), "https://api.openai.com")
	assert.NotContains(t, common.UpstreamAddresses(preset), "https://api.openai.com")
}
