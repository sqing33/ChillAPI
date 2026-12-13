package claude

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestFunctionParametersToInputSchemaFlattensTopLevelOneOf(t *testing.T) {
	parameters := map[string]any{
		"type": "object",
		"oneOf": []any{
			map[string]any{"properties": map[string]any{"a": map[string]any{"type": "string"}}, "required": []any{"a"}},
			map[string]any{"properties": map[string]any{"b": map[string]any{"type": "integer"}, "c": map[string]any{"type": "boolean"}}, "required": []any{"b"}},
		},
		"required": []any{"top"},
	}
	schema := FunctionParametersToInputSchema(parameters)
	assert.Equal(t, "object", schema["type"])
	_, hasOneOf := schema["oneOf"]
	assert.False(t, hasOneOf)
	properties, ok := schema["properties"].(map[string]any)
	require.True(t, ok)
	assert.Len(t, properties, 3)
	assert.Contains(t, properties, "a")
	assert.Contains(t, properties, "b")
	assert.Contains(t, properties, "c")
	assert.Equal(t, []string{"top"}, schema["required"])
}

func TestFunctionParametersToInputSchemaUsesNestedAnyOfForDifferentProperties(t *testing.T) {
	parameters := map[string]any{
		"anyOf": []any{
			map[string]any{"properties": map[string]any{"value": map[string]any{"type": "string"}}},
			map[string]any{"properties": map[string]any{"value": map[string]any{"type": "integer"}}},
		},
	}
	schema := FunctionParametersToInputSchema(parameters)
	properties := schema["properties"].(map[string]any)
	value := properties["value"].(map[string]any)
	variants, ok := value["anyOf"].([]any)
	require.True(t, ok)
	assert.Len(t, variants, 2)
}

func TestFunctionParametersToInputSchemaKeepsPlainSchema(t *testing.T) {
	parameters := map[string]any{
		"type":       "object",
		"properties": map[string]any{"prompt": map[string]any{"type": "string"}},
		"required":   []any{"prompt"},
	}
	schema := FunctionParametersToInputSchema(parameters)
	assert.Equal(t, parameters, schema)
}

func TestFunctionParametersToInputSchemaFlattensAllOfRequiredUnion(t *testing.T) {
	parameters := map[string]any{
		"allOf": []any{
			map[string]any{"properties": map[string]any{"a": map[string]any{"type": "string"}}, "required": []any{"a"}},
			map[string]any{"properties": map[string]any{"b": map[string]any{"type": "string"}}, "required": []any{"b"}},
		},
	}
	schema := FunctionParametersToInputSchema(parameters)
	assert.ElementsMatch(t, []string{"a", "b"}, schema["required"])
}
