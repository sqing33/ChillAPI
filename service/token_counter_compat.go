package service

import "github.com/QuantumNous/new-api/common"

// CountTextToken 本地补丁：沿用本地口径——OpenAI 文本模型走 tiktoken 精确计数，
// 其它模型走估算，避免为了一个兜底估算引入额外分词开销。
func CountTextToken(text string, model string) int {
	if text == "" {
		return 0
	}
	if common.IsOpenAITextModel(model) {
		tokenEncoder := getTokenEncoder(model)
		return getTokenNum(tokenEncoder, text)
	}
	return EstimateTokenByModel(model, text)
}
