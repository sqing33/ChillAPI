package perfmetrics

import (
	"time"

	relaycommon "github.com/QuantumNous/new-api/relay/common"
)

// 本地补丁：日志里的输出速率（上游 pkg/perf_metrics 未保留该辅助函数）。
func OutputTokensPerSecond(info *relaycommon.RelayInfo, outputTokens int64) float64 {
	if info == nil || outputTokens <= 0 || info.StartTime.IsZero() {
		return 0
	}
	generationMs := generationDuration(info, time.Now())
	if generationMs <= 0 {
		return 0
	}
	return float64(outputTokens) / (float64(generationMs) / 1000)
}

func generationDuration(info *relaycommon.RelayInfo, now time.Time) int64 {
	latencyMs := now.Sub(info.StartTime).Milliseconds()
	if info.IsStream && info.HasSendResponse() {
		if generationMs := now.Sub(info.FirstResponseTime).Milliseconds(); generationMs > 0 {
			return generationMs
		}
	}
	return latencyMs
}
