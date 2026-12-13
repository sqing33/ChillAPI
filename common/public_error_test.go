package common

import (
	"errors"
	"fmt"
	"testing"

	"github.com/stretchr/testify/assert"
)

func TestPublicErrorHidesNetworkDetails(t *testing.T) {
	networkErr := fmt.Errorf("Post \"https://api.internal.example/v1/chat\": dial tcp 10.23.47.81:443: connect: connection refused")
	assert.EqualError(t, PublicError(networkErr), "Network connection failed or server not responding")

	domainErr := errors.New("model not found")
	assert.Same(t, domainErr, PublicError(domainErr))
	assert.Nil(t, PublicError(nil))
}

func TestPublicErrorFieldsJSONMasksDiagnosticsOnly(t *testing.T) {
	input := ` {"balance_detail":{"keys":{"0":{"error":"dial tcp \u0031\u0030.0.0.1:6379: i/o timeout"}}},"base_url":"http://10.0.0.1:6379","id":9007199254740993}`
	expected := ` {"balance_detail":{"keys":{"0":{"error":"Network connection failed or server not responding"}}},"base_url":"http://10.0.0.1:6379","id":9007199254740993}`
	assert.Equal(t, expected, PublicErrorFieldsJSON(input))

	assert.Equal(t, `{"error":{"message":"Network connection failed or server not responding","address":null,"port":null},"status":502}`,
		PublicErrorFieldsJSON(`{"error":{"message":"getaddrinfo ENOTFOUND redis.internal","address":"redis.internal","port":6379},"status":502}`))
}
