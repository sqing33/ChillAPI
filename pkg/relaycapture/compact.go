package relaycapture

import (
	"fmt"
	"regexp"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/tidwall/gjson"
)

// 结构化压缩：请求体超限时，不再按字节做头尾截断，而是识别常见聊天请求形态，
// 在 JSON 结构层面做取舍，保证落库内容仍是合法 JSON，且最新一条用户消息完整。
//
// 为什么需要：编程 Agent 的 /v1/messages、Responses 请求常达 1–2.5MB，头尾字节截断
// 只会留下 system prompt 与首条消息、以及尾部的 tools 与 stream 参数，管理员最想看的
// 「用户最后发了什么」恰好落在被丢弃的中间。
//
// 运行位置：由 boundedBuffer 在 Write 阶段收集（已剥离内联二进制，因此 base64 不会
// 吃掉预算），流结束后在 finishCompact 中压缩；脱敏（redactJSON）发生在入库前，作用于
// 压缩后的合法 JSON，因此仍然生效。收集上限 maxCompactInputBytes，超出则退回原有头尾截断。

const (
	// maxCompactInputBytes 是参与结构化压缩的最大（剥离二进制后）字节数。
	// 超出后改用头尾截断，避免为采集长时间持有超大副本、占用 CPU。
	maxCompactInputBytes = 16 << 20
	// compactSystemMinBytes 是 system/instructions 的最小保底预算。
	compactSystemMinBytes = 256
	// compactPlaceholderReserve 为省略占位元素预留的字节数（最多两个：历史与锚点之后的工具轮次）。
	compactPlaceholderReserve = 192
	// compactOtherStringBytes 是其他非标量字段（metadata 等）里单个字符串的上限。
	compactOtherStringBytes = 256
	// compactTruncateSuffixMin 是截断字符串时最少要省出的字节数，否则不值得截。
	compactTruncateSuffixMin = 32
)

const (
	fieldFixed = iota
	fieldMessages
	fieldSystem
)

type compactField struct {
	key  string // 含引号的原始键
	raw  string // 值的 JSON 文本
	val  gjson.Result
	kind int
}

func isMessagesKey(key string) bool {
	return key == "messages" || key == "input" || key == "contents"
}

func isSystemKey(key string) bool {
	return key == "system" || key == "instructions" || key == "systemInstruction" || key == "system_instruction"
}

// compactChatJSON 对已知聊天形态（OpenAI chat / Claude / Responses / Gemini）的 JSON
// 请求体做结构化压缩，使结果不超过 limit。未知形态、非法 JSON、压缩后仍超限时返回 false，
// 调用方应退回头尾截断。
func compactChatJSON(data []byte, limit int) (out []byte, ok bool) {
	// 采集是旁路，任何意外都不得影响主请求。
	defer func() {
		if recovered := recover(); recovered != nil {
			out, ok = nil, false
		}
	}()
	if limit <= 0 || !gjson.ValidBytes(data) {
		return nil, false
	}
	root := gjson.ParseBytes(data)
	if !root.IsObject() {
		return nil, false
	}

	var fields []compactField
	msgIdx := -1
	var sysIdx []int
	root.ForEach(func(k, v gjson.Result) bool {
		f := compactField{key: k.Raw, raw: v.Raw, val: v}
		switch {
		case msgIdx < 0 && isMessagesKey(k.Str) && (v.IsArray() || (k.Str == "input" && v.Type == gjson.String)):
			f.kind = fieldMessages
			msgIdx = len(fields)
		case isSystemKey(k.Str) && v.Type != gjson.Null:
			f.kind = fieldSystem
			sysIdx = append(sysIdx, len(fields))
		case k.Str == "tools" && v.IsArray():
			names, omitted := compactTools(v)
			f.raw = names
			fields = append(fields, f)
			if omitted > 0 {
				fields = append(fields, compactField{key: `"_capture_tools_omitted_bytes"`, raw: strconv.Itoa(omitted)})
			}
			return true
		case v.IsObject() || v.IsArray():
			f.raw = truncateJSONStrings(v.Raw, compactOtherStringBytes)
		}
		fields = append(fields, f)
		return true
	})
	if msgIdx < 0 {
		return nil, false
	}

	// 固定部分（其余字段 + 键与分隔符开销）与 system 的保底预算先行扣除。
	fixed := 2
	for _, f := range fields {
		fixed += len(f.key) + 2
		if f.kind == fieldFixed {
			fixed += len(f.raw)
		}
	}
	for _, idx := range sysIdx {
		fixed += min(len(fields[idx].raw), compactSystemMinBytes)
	}
	msgBudget := limit - fixed - compactPlaceholderReserve
	if msgBudget <= 0 {
		return nil, false
	}

	msgs := &fields[msgIdx]
	if msgs.val.IsArray() {
		raw, fit := compactMessageArray(msgs.val.Array(), msgBudget)
		if !fit {
			return nil, false
		}
		msgs.raw = raw
	} else {
		raw, fit := shrinkJSONStrings(msgs.raw, msgBudget)
		if !fit {
			return nil, false
		}
		msgs.raw = raw
	}

	// system 只在最近消息保留之后分配剩余预算。
	used := 2
	for _, f := range fields {
		if f.kind != fieldSystem {
			used += len(f.key) + 2 + len(f.raw)
		}
	}
	if len(sysIdx) > 0 {
		share := max((limit-used)/len(sysIdx)-len(fields[sysIdx[0]].key)-2, 64)
		for _, idx := range sysIdx {
			fields[idx].raw, _ = shrinkJSONStrings(fields[idx].raw, share)
		}
	}

	var sb strings.Builder
	sb.WriteByte('{')
	for i, f := range fields {
		if i > 0 {
			sb.WriteByte(',')
		}
		sb.WriteString(f.key)
		sb.WriteByte(':')
		sb.WriteString(f.raw)
	}
	sb.WriteByte('}')
	result := sb.String()
	if len(result) > limit || !gjson.Valid(result) {
		return nil, false
	}
	return []byte(result), true
}

// injectedTags 与前端 qaExtract.js 的 INJECTED_TAGS 保持一致：客户端往用户消息里注入的
// 标签，不算「人写的」文本。修改任一处时必须同步另一处。
var injectedTags = []string{
	"system-reminder", "available-deferred-tools", "user-prompt-submit-hook",
	"local-command-caveat", "local-command-stdout", "local-command-stderr",
	"command-name", "command-message", "command-args",
	"ide_opened_file", "ide_selection", "ide_diagnostics",
	"task-notification", "environment_context", "user_instructions",
	"skills_instructions", "collaboration_mode", "INSTRUCTIONS",
}

// injectedTagPatterns 先剥离成对标签，再剥离被截断而未闭合的标签（直到文本末尾）。
var injectedTagPatterns = func() []*regexp.Regexp {
	patterns := make([]*regexp.Regexp, 0, len(injectedTags)*2)
	for _, tag := range injectedTags {
		quoted := regexp.QuoteMeta(tag)
		patterns = append(patterns, regexp.MustCompile(`(?s)<`+quoted+`(?:\s[^>]*)?>.*?</`+quoted+`>`))
	}
	for _, tag := range injectedTags {
		patterns = append(patterns, regexp.MustCompile(`(?s)<`+regexp.QuoteMeta(tag)+`(?:\s[^>]*)?>.*$`))
	}
	return patterns
}()

// hasHumanText 判断一条消息/元素是否是用户亲手写的文本：role 为 user，且存在剥离注入标签后
// 非空的文本块。tool_result、function_call_output 等不算。Gemini 的内容在 parts 里。
func hasHumanText(elem gjson.Result) bool {
	role := elem.Get("role").String()
	content := elem.Get("content")
	if !content.Exists() {
		content = elem.Get("parts")
	}
	if role != "user" && !(role == "" && elem.Get("parts").Exists()) {
		return false
	}
	if content.Type == gjson.String {
		return strings.TrimSpace(stripInjectedTags(content.String())) != ""
	}
	if !content.IsArray() {
		return false
	}
	found := false
	content.ForEach(func(_, block gjson.Result) bool {
		text := block
		if block.IsObject() {
			if typ := block.Get("type").String(); typ != "" && typ != "text" && typ != "input_text" {
				return true
			}
			text = block.Get("text")
		}
		if text.Type == gjson.String && strings.TrimSpace(stripInjectedTags(text.String())) != "" {
			found = true
			return false
		}
		return true
	})
	return found
}

func stripInjectedTags(text string) string {
	if !strings.Contains(text, "<") {
		return text
	}
	for _, pattern := range injectedTagPatterns {
		text = pattern.ReplaceAllString(text, "")
	}
	return text
}

// findAnchor 返回保留起点：最后一条含人写文本的用户消息；没有时退回最后一条
// role=user，再没有则取最后一个元素。
func findAnchor(elems []gjson.Result) int {
	for i := len(elems) - 1; i >= 0; i-- {
		if hasHumanText(elems[i]) {
			return i
		}
	}
	for i := len(elems) - 1; i >= 0; i-- {
		if elems[i].Get("role").String() == "user" {
			return i
		}
	}
	return len(elems) - 1
}

// compactMessageArray 按优先级分配预算：
//  1. 锚点（最后一条人写的用户消息）完整保留，仅当它自己就放不下时才截断其长字符串；
//  2. 锚点之后的轮次（assistant / tool_result 等）：放不下时先收紧字符串，仍放不下就只留
//     最近的若干条，中间省略；
//  3. 锚点之前的历史：从近到远尽量多保留完整元素，更早的合并为占位元素。
func compactMessageArray(elems []gjson.Result, budget int) (string, bool) {
	n := len(elems)
	if n == 0 {
		return "[]", true
	}
	anchor := findAnchor(elems)

	anchorText, fit := shrinkJSONStrings(elems[anchor].Raw, budget)
	if !fit {
		return "", false
	}
	remaining := budget - len(anchorText)

	// 锚点之后的轮次。
	var after strings.Builder
	afterElems := elems[anchor+1:]
	if len(afterElems) > 0 {
		parts := make([]string, 0, len(afterElems))
		for _, e := range afterElems {
			parts = append(parts, e.Raw)
		}
		joined, fitAfter := shrinkJSONStrings(strings.Join(parts, ","), remaining-1)
		if fitAfter {
			after.WriteString(joined)
		} else {
			keep := len(afterElems)
			cost := 0
			for keep > 0 && cost+len(afterElems[keep-1].Raw)+1 <= remaining-1 {
				cost += len(afterElems[keep-1].Raw) + 1
				keep--
			}
			droppedBytes := 0
			for _, e := range afterElems[:keep] {
				droppedBytes += len(e.Raw)
			}
			fmt.Fprintf(&after, `{"_capture_omitted":{"count":%d,"bytes":%d}}`, keep, droppedBytes)
			for _, e := range afterElems[keep:] {
				after.WriteByte(',')
				after.WriteString(e.Raw)
			}
		}
		remaining -= after.Len() + 1
	}

	start := anchor
	for start > 0 {
		cost := len(elems[start-1].Raw) + 1
		if cost > remaining {
			break
		}
		remaining -= cost
		start--
	}

	var sb strings.Builder
	sb.WriteByte('[')
	if start > 0 {
		droppedBytes := 0
		for _, e := range elems[:start] {
			droppedBytes += len(e.Raw)
		}
		fmt.Fprintf(&sb, `{"_capture_omitted":{"count":%d,"bytes":%d}},`, start, droppedBytes)
	}
	for _, e := range elems[start:anchor] {
		sb.WriteString(e.Raw)
		sb.WriteByte(',')
	}
	sb.WriteString(anchorText)
	if after.Len() > 0 {
		sb.WriteByte(',')
		sb.WriteString(after.String())
	}
	sb.WriteByte(']')
	return sb.String(), true
}

// compactTools 把 tools 数组缩成只含名字的条目，返回新文本与节省的字节数。
// 兼容 OpenAI（function.name）、Claude/Responses（name）、Gemini（functionDeclarations[].name）。
func compactTools(tools gjson.Result) (string, int) {
	var entries []string
	tools.ForEach(func(_, tool gjson.Result) bool {
		if name := tool.Get("function.name"); name.Exists() {
			entries = append(entries, `{"name":`+name.Raw+`}`)
		} else if name := tool.Get("name"); name.Exists() {
			entries = append(entries, `{"name":`+name.Raw+`}`)
		} else if decls := tool.Get("functionDeclarations"); decls.IsArray() {
			decls.ForEach(func(_, d gjson.Result) bool {
				if dn := d.Get("name"); dn.Exists() {
					entries = append(entries, `{"name":`+dn.Raw+`}`)
				}
				return true
			})
		} else if typ := tool.Get("type"); typ.Exists() {
			entries = append(entries, `{"type":`+typ.Raw+`}`)
		} else {
			entries = append(entries, `{}`)
		}
		return true
	})
	compacted := "[" + strings.Join(entries, ",") + "]"
	if saved := len(tools.Raw) - len(compacted); saved > 0 {
		return compacted, saved
	}
	return tools.Raw, 0
}

// shrinkJSONStrings 逐步收紧单个字符串的长度上限，直到文本不超过 budget。
// 返回的文本在未能压进预算时 fit 为 false。
func shrinkJSONStrings(raw string, budget int) (string, bool) {
	if len(raw) <= budget {
		return raw, true
	}
	maxStr := max(budget, 1)
	out := raw
	for range 16 {
		out = truncateJSONStrings(raw, maxStr)
		if len(out) <= budget {
			return out, true
		}
		next := min(maxStr*budget/len(out)*9/10, maxStr-1)
		if next < 16 {
			break
		}
		maxStr = next
	}
	return out, false
}

// truncateJSONStrings 把文本里超过 maxStr 字节的字符串值截断，并追加
// `…[truncated N bytes]`。对象键不动；截断点落在 UTF-8 字符与转义序列边界上，
// 因此对合法 JSON 的结果仍是合法 JSON。只做词法扫描，也可处理逗号拼接的元素列表。
func truncateJSONStrings(raw string, maxStr int) string {
	var sb strings.Builder
	last := 0
	i := 0
	for i < len(raw) {
		if raw[i] != '"' {
			i++
			continue
		}
		start := i + 1
		end := start
		for end < len(raw) && raw[end] != '"' {
			if raw[end] == '\\' {
				end++
			}
			end++
		}
		end = min(end, len(raw))
		i = end + 1
		if end-start <= maxStr || isJSONObjectKey(raw, end+1) {
			continue
		}
		cut := start + safeStringCut(raw[start:end], maxStr)
		removed := end - cut
		if removed < compactTruncateSuffixMin {
			continue
		}
		if last == 0 {
			sb.Grow(len(raw))
		}
		sb.WriteString(raw[last:cut])
		sb.WriteString("…[truncated ")
		sb.WriteString(strconv.Itoa(removed))
		sb.WriteString(" bytes]")
		last = end
	}
	if last == 0 {
		return raw
	}
	sb.WriteString(raw[last:])
	return sb.String()
}

// isJSONObjectKey 判断位置 pos 之后（跳过空白）紧跟冒号，即刚结束的字符串是对象键。
func isJSONObjectKey(raw string, pos int) bool {
	for pos < len(raw) {
		switch raw[pos] {
		case ' ', '\t', '\r', '\n':
			pos++
		default:
			return raw[pos] == ':'
		}
	}
	return false
}

// safeStringCut 返回 s（JSON 字符串内部的原始文本）中不超过 maxBytes 的最大安全切点：
// 不切断 UTF-8 多字节字符、`\x`/`\uXXXX` 转义，也不拆开 UTF-16 代理对。
func safeStringCut(s string, maxBytes int) int {
	i := 0
	for i < len(s) {
		width := 1
		switch {
		case s[i] == '\\':
			width = 2
			if i+1 < len(s) && s[i+1] == 'u' {
				width = 6
				if isHighSurrogateEscape(s[i:]) && strings.HasPrefix(s[i+6:], `\u`) {
					width = 12
				}
			}
		case s[i] >= utf8.RuneSelf:
			_, width = utf8.DecodeRuneInString(s[i:])
		}
		if i+width > maxBytes || i+width > len(s) {
			break
		}
		i += width
	}
	return i
}

// isHighSurrogateEscape 判断 s 是否以 \uD800–\uDBFF 开头。
func isHighSurrogateEscape(s string) bool {
	if len(s) < 6 {
		return false
	}
	code, err := strconv.ParseUint(s[2:6], 16, 32)
	return err == nil && code >= 0xD800 && code <= 0xDBFF
}
