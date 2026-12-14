package model

import "github.com/QuantumNous/new-api/common"

// localLogMessage 本地补丁：本地调用点仍按纯文本记录日志，转成上游的 i18n 消息结构。
// 没有对应翻译时 i18n 原样返回 key，落库内容与本地旧版一致。
func localLogMessage(text string) *common.Message {
	if text == "" {
		return nil
	}
	return common.NewMessage(text)
}
