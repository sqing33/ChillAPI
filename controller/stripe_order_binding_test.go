package controller

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/stripe/stripe-go/v81"
)

func stripeTestEvent(object map[string]interface{}) stripe.Event {
	return stripe.Event{Data: &stripe.EventData{Object: object}}
}

// 订单号必须来自服务端创建的 Checkout Session，付款方填写的
// client_reference_id 不能被当成订单凭据。
func TestStripeEventTradeNoIgnoresClientReferenceID(t *testing.T) {
	spoofed := "ref_spoofed_order"
	event := stripeTestEvent(map[string]interface{}{
		"id":                  "cs_test_authoritative",
		"client_reference_id": spoofed,
	})

	tradeNo := stripeEventTradeNo(event)
	require.NotEmpty(t, tradeNo)
	assert.NotEqual(t, spoofed, tradeNo)
	// 同一笔 Session 的重复事件必须落回同一个本地订单
	assert.Equal(t, tradeNo, stripeEventTradeNo(event))

	// 换一个 Session 就是另一笔订单，哪怕 client_reference_id 相同
	other := stripeTestEvent(map[string]interface{}{
		"id":                  "cs_test_other",
		"client_reference_id": spoofed,
	})
	assert.NotEqual(t, tradeNo, stripeEventTradeNo(other))

	assert.Empty(t, stripeEventTradeNo(stripe.Event{}))
	assert.Empty(t, stripeEventTradeNo(stripeTestEvent(map[string]interface{}{})))
}

func TestStripeTradeNoIsStableAndBounded(t *testing.T) {
	first := stripeTradeNo("cs_test_0123456789")
	assert.Equal(t, first, stripeTradeNo("cs_test_0123456789"))
	// 账单里展示的订单号不暴露原始 Session ID，长度固定便于列表排版
	assert.Len(t, first, len("stripe_")+32)
	assert.Contains(t, first, "stripe_")
	assert.NotContains(t, first, "cs_test_0123456789")
	assert.Empty(t, stripeTradeNo(""))
}
