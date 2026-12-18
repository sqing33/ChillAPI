package console_setting

import (
	"slices"
	"strings"

	"github.com/QuantumNous/new-api/common"
)

// defaultDashboardChartTabs 是数据看板「模型数据分析」默认展示的图表。
// 2/3/4（调用趋势、调用次数分布、调用次数排行）默认隐藏，可在运营设置中勾选开启。
var defaultDashboardChartTabs = []string{"7", "8", "9", "1", "5", "6"}

// dashboardChartTabKeys 与前端 constants/dashboard.constants.js 中的图表 key 保持一致。
var dashboardChartTabKeys = map[string]struct{}{
	"1": {}, "2": {}, "3": {}, "4": {}, "5": {}, "6": {}, "7": {}, "8": {}, "9": {},
}

// GetDashboardChartTabs 返回当前生效的图表 tab 列表。未配置或配置损坏时回退到默认值。
func GetDashboardChartTabs() []string {
	raw := strings.TrimSpace(consoleSetting.DashboardChartTabs)
	if raw == "" {
		return slices.Clone(defaultDashboardChartTabs)
	}
	var tabs []string
	if err := common.UnmarshalJsonStr(raw, &tabs); err != nil || tabs == nil {
		return slices.Clone(defaultDashboardChartTabs)
	}
	result := make([]string, 0, len(tabs))
	seen := make(map[string]struct{}, len(tabs))
	for _, key := range tabs {
		if _, ok := dashboardChartTabKeys[key]; !ok {
			continue
		}
		if _, dup := seen[key]; dup {
			continue
		}
		seen[key] = struct{}{}
		result = append(result, key)
	}
	return result
}

// ValidateDashboardChartTabs 校验选项值必须是合法的图表 key 数组字符串。
func ValidateDashboardChartTabs(raw string) error {
	if strings.TrimSpace(raw) == "" {
		return nil
	}
	var tabs []string
	if err := common.UnmarshalJsonStr(raw, &tabs); err != nil {
		return common.NewMessage("Invalid dashboard chart tabs format: {{error}}", map[string]any{"error": err.Error()})
	}
	for _, key := range tabs {
		if _, ok := dashboardChartTabKeys[key]; !ok {
			return common.NewMessage("Unknown dashboard chart tab: {{key}}", map[string]any{"key": key})
		}
	}
	return nil
}
