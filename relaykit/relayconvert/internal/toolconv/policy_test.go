package toolconv

import (
	"testing"

	"github.com/QuantumNous/new-api/relaykit/dto"
	"github.com/QuantumNous/new-api/relaykit/relayconvert/convmeta"
	kitutil "github.com/QuantumNous/new-api/relaykit/relayconvert/kitutil"
	"github.com/QuantumNous/new-api/relaykit/types"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func geminiCodeExecutionRequest(t *testing.T) *dto.GeminiChatRequest {
	t.Helper()
	tools, err := kitutil.Marshal([]map[string]any{{"codeExecution": map[string]any{}}})
	require.NoError(t, err)
	return &dto.GeminiChatRequest{
		Contents: []dto.GeminiChatContent{
			{Role: "user", Parts: []dto.GeminiPart{{Text: "run this"}}},
		},
		Tools: tools,
	}
}

func hasDiagnosticCode(diagnostics []types.ConversionDiagnostic, code string) bool {
	for _, diagnostic := range diagnostics {
		if diagnostic.Code == code {
			return true
		}
	}
	return false
}

func TestDefaultPolicyAllowsGeminiCodeExecutionToOpenAI(t *testing.T) {
	t.Parallel()

	_, set, err := ExtractRequest(types.RelayFormatGemini, geminiCodeExecutionRequest(t))
	require.NoError(t, err)
	target := &dto.GeneralOpenAIRequest{
		Model:    "gpt-4o",
		Messages: []dto.Message{{Role: "user", Content: "run this"}},
	}

	out, diagnostics, err := AttachRequest(types.RelayFormatOpenAI, target, set, &convmeta.Options{})
	require.NoError(t, err)
	require.NotNil(t, out)
	assert.True(t, hasDiagnosticCode(diagnostics, "unsupported_hosted_tool"))
	assert.Equal(t, types.ConversionLossPolicyAllow, (&convmeta.Options{}).EffectiveToolLossPolicy())
}

func TestResponsePhaseNeverRejectsEvenUnderStrictPolicy(t *testing.T) {
	t.Parallel()

	text := "hello"
	resp := &dto.ClaudeResponse{
		Type:       "message",
		Role:       "assistant",
		StopReason: "pause_turn",
		Content: []dto.ClaudeMediaMessage{
			{Type: "redacted_thinking", Data: "secret"},
			{Type: "text", Text: &text},
		},
	}
	diagnostics := InspectResponse(types.RelayFormatClaude, types.RelayFormatOpenAI, resp)
	require.True(t, hasDiagnosticCode(diagnostics, "continuation_state_lost"))
	require.Error(t, types.RejectConversionLoss(types.ConversionLossPolicyStrict, diagnostics))

	_, hosted, err := ExtractHostedResponse(types.RelayFormatClaude, resp)
	require.NoError(t, err)
	out, _, err := AttachHostedResponse(
		types.RelayFormatOpenAI,
		&dto.OpenAITextResponse{},
		hosted,
		&convmeta.Options{ToolLossPolicy: types.ConversionLossPolicyStrict},
	)
	require.NoError(t, err)
	require.NotNil(t, out)
}

func TestSafePolicyRejectsRequestPhaseHostedToolLoss(t *testing.T) {
	t.Parallel()

	_, set, err := ExtractRequest(types.RelayFormatGemini, geminiCodeExecutionRequest(t))
	require.NoError(t, err)
	target := &dto.GeneralOpenAIRequest{
		Model:    "gpt-4o",
		Messages: []dto.Message{{Role: "user", Content: "run this"}},
	}

	_, diagnostics, err := AttachRequest(
		types.RelayFormatOpenAI,
		target,
		set,
		&convmeta.Options{ToolLossPolicy: types.ConversionLossPolicySafe},
	)
	require.Error(t, err)
	var loss *types.ConversionLossError
	require.ErrorAs(t, err, &loss)
	require.NotEmpty(t, loss.Diagnostics)
	assert.True(t, hasDiagnosticCode(loss.Diagnostics, "unsupported_hosted_tool"))
	assert.True(t, hasDiagnosticCode(diagnostics, "unsupported_hosted_tool"))
}

func responsesNamespaceRequest(t *testing.T, tools []map[string]any) *dto.OpenAIResponsesRequest {
	t.Helper()
	raw, err := kitutil.Marshal(tools)
	require.NoError(t, err)
	return &dto.OpenAIResponsesRequest{Model: "gpt-5", Tools: raw}
}

func TestResponsesNamespaceToolsFlattenToFunctions(t *testing.T) {
	t.Parallel()

	request := responsesNamespaceRequest(t, []map[string]any{{
		"type":        "namespace",
		"name":        "collaboration",
		"description": "Agent collaboration tools",
		"tools": []map[string]any{{
			"type":        "function",
			"name":        "spawn_agent",
			"description": "Spawn a subagent",
			"parameters":  map[string]any{"type": "object"},
		}},
	}})

	_, set, err := ExtractRequest(types.RelayFormatOpenAIResponses, request)
	require.NoError(t, err)
	require.Len(t, set.Definitions, 1)

	definition := set.Definitions[0]
	assert.Equal(t, KindFunction, definition.Kind)
	assert.Equal(t, "collaboration", definition.Namespace)
	assert.Equal(t, "collaboration__spawn_agent", definition.Name)
	require.NotNil(t, definition.Function)
	assert.Equal(t, "collaboration__spawn_agent", definition.Function.Name)
	assert.Contains(t, definition.Function.Description, "Agent collaboration tools")
	assert.Contains(t, definition.Function.Description, "Spawn a subagent")
	assert.True(t, hasDiagnosticCode(set.Diagnostics, "tool_namespace_flattened"))

	assert.Equal(t, map[string]string{"collaboration__spawn_agent": "collaboration"}, ResponsesToolNamespaces(set))
}

func TestResponsesDefaultNamespaceKeepsBareNames(t *testing.T) {
	t.Parallel()

	request := responsesNamespaceRequest(t, []map[string]any{{
		"type": "namespace",
		"name": convmeta.DefaultResponsesToolNamespace,
		"tools": []map[string]any{{
			"type": "function",
			"name": "shell",
		}},
	}})

	_, set, err := ExtractRequest(types.RelayFormatOpenAIResponses, request)
	require.NoError(t, err)
	require.Len(t, set.Definitions, 1)
	assert.Equal(t, "shell", set.Definitions[0].Name)
	assert.Nil(t, ResponsesToolNamespaces(set))
}

func TestResponsesNamespaceNameCollisionDropsLaterTool(t *testing.T) {
	t.Parallel()

	request := responsesNamespaceRequest(t, []map[string]any{
		{"type": "function", "name": "collaboration__spawn_agent"},
		{
			"type": "namespace",
			"name": "collaboration",
			"tools": []map[string]any{
				{"type": "function", "name": "spawn_agent"},
			},
		},
	})

	_, set, err := ExtractRequest(types.RelayFormatOpenAIResponses, request)
	require.NoError(t, err)
	require.Len(t, set.Definitions, 1)
	assert.Empty(t, set.Definitions[0].Namespace)
	assert.True(t, hasDiagnosticCode(set.Diagnostics, "namespaced_tool_dropped"))
}

func TestResponsesToolNameRestoresNamespace(t *testing.T) {
	t.Parallel()

	state := &convmeta.ResponsesToolState{
		Namespaces: map[string]string{"collaboration__spawn_agent": "collaboration"},
	}
	namespace, name := state.ResponsesToolName("collaboration__spawn_agent")
	assert.Equal(t, "collaboration", namespace)
	assert.Equal(t, "spawn_agent", name)

	namespace, name = state.ResponsesToolName("shell")
	assert.Empty(t, namespace)
	assert.Equal(t, "shell", name)

	var nilState *convmeta.ResponsesToolState
	namespace, name = nilState.ResponsesToolName("collaboration__spawn_agent")
	assert.Empty(t, namespace)
	assert.Equal(t, "collaboration__spawn_agent", name)
}
