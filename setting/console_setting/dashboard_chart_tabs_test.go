package console_setting

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestDashboardChartTabsDefaultAndParsing(t *testing.T) {
	previous := consoleSetting.DashboardChartTabs
	t.Cleanup(func() { consoleSetting.DashboardChartTabs = previous })

	consoleSetting.DashboardChartTabs = ""
	assert.Equal(t, []string{"7", "8", "9", "1", "5", "6"}, GetDashboardChartTabs())

	consoleSetting.DashboardChartTabs = `["1","3","unknown","1"]`
	assert.Equal(t, []string{"1", "3"}, GetDashboardChartTabs())

	consoleSetting.DashboardChartTabs = "[]"
	assert.Empty(t, GetDashboardChartTabs())

	consoleSetting.DashboardChartTabs = "not-json"
	assert.Equal(t, []string{"7", "8", "9", "1", "5", "6"}, GetDashboardChartTabs())
}

func TestValidateDashboardChartTabs(t *testing.T) {
	require.NoError(t, ValidateDashboardChartTabs(""))
	require.NoError(t, ValidateDashboardChartTabs(`["2","9"]`))
	require.Error(t, ValidateDashboardChartTabs(`["unknown"]`))
	require.Error(t, ValidateDashboardChartTabs("not-json"))
}
