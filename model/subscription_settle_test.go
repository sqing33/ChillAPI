package model

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestSettleUserSubscriptionDeltaCapsPositiveCharge(t *testing.T) {
	truncateTables(t)
	finite := UserSubscription{UserId: 1, PlanId: 1, AmountTotal: 100, AmountUsed: 90, Status: "active"}
	require.NoError(t, DB.Create(&finite).Error)

	applied, err := SettleUserSubscriptionDelta(finite.Id, 50)
	require.NoError(t, err)
	assert.Equal(t, int64(10), applied)
	var reloaded UserSubscription
	require.NoError(t, DB.First(&reloaded, finite.Id).Error)
	assert.Equal(t, int64(100), reloaded.AmountUsed)

	applied, err = SettleUserSubscriptionDelta(finite.Id, 50)
	require.NoError(t, err)
	assert.Zero(t, applied)

	applied, err = SettleUserSubscriptionDelta(finite.Id, -30)
	require.NoError(t, err)
	assert.Equal(t, int64(-30), applied)
	require.NoError(t, DB.First(&reloaded, finite.Id).Error)
	assert.Equal(t, int64(70), reloaded.AmountUsed)

	_, err = SettleUserSubscriptionDelta(0, 1)
	assert.Error(t, err)
}

func TestSettleUserSubscriptionDeltaUnlimitedPlan(t *testing.T) {
	truncateTables(t)
	unlimited := UserSubscription{UserId: 2, PlanId: 2, AmountTotal: 0, AmountUsed: 5, Status: "active"}
	require.NoError(t, DB.Create(&unlimited).Error)

	applied, err := SettleUserSubscriptionDelta(unlimited.Id, 100)
	require.NoError(t, err)
	assert.Equal(t, int64(100), applied)
	var reloaded UserSubscription
	require.NoError(t, DB.First(&reloaded, unlimited.Id).Error)
	assert.Equal(t, int64(105), reloaded.AmountUsed)
}
