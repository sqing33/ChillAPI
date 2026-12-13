package claude

import (
	"reflect"
)

var topLevelUnionKeys = []string{"oneOf", "anyOf", "allOf"}

// FunctionParametersToInputSchema returns function parameters as a Claude
// input_schema, adding type and properties when they are missing or null.
// A top-level oneOf, anyOf or allOf is flattened into one object schema
// because Claude rejects those keywords at the top level of input_schema.
func FunctionParametersToInputSchema(parameters any) map[string]any {
	params, _ := parameters.(map[string]any)
	schema := make(map[string]any, len(params)+2)
	for key, value := range params {
		schema[key] = value
	}
	flattenTopLevelUnion(schema)
	if schema["type"] == nil {
		schema["type"] = "object"
	}
	if schema["properties"] == nil {
		schema["properties"] = map[string]any{}
	}
	return schema
}

// flattenTopLevelUnion merges the branches of a top-level oneOf, anyOf or
// allOf into one object schema. Properties with differing schemas become a
// nested anyOf; required is the intersection for oneOf/anyOf and the union
// for allOf, plus the top level's own required.
func flattenTopLevelUnion(schema map[string]any) {
	var flattened []string
	for _, key := range topLevelUnionKeys {
		if _, ok := schema[key]; ok {
			flattened = append(flattened, key)
		}
	}
	if len(flattened) == 0 {
		return
	}

	names := make([]string, 0)
	variants := make(map[string][]any)
	addProperties := func(object map[string]any) {
		properties, _ := object["properties"].(map[string]any)
		for name, value := range properties {
			existing, seen := variants[name]
			if !seen {
				names = append(names, name)
			}
			duplicate := false
			for _, other := range existing {
				if reflect.DeepEqual(other, value) {
					duplicate = true
					break
				}
			}
			if !duplicate {
				variants[name] = append(existing, value)
			}
		}
	}

	required := stringSlice(schema["required"])
	addProperties(schema)
	for _, key := range flattened {
		branches, _ := schema[key].([]any)
		var branchRequired []string
		first := true
		for _, branchValue := range branches {
			branch, ok := branchValue.(map[string]any)
			if !ok {
				continue
			}
			addProperties(branch)
			branchNames := stringSlice(branch["required"])
			if key == "allOf" {
				branchRequired = appendMissing(branchRequired, branchNames...)
			} else if first {
				branchRequired = branchNames
			} else {
				kept := branchRequired[:0]
				for _, name := range branchRequired {
					if containsString(branchNames, name) {
						kept = append(kept, name)
					}
				}
				branchRequired = kept
			}
			first = false
		}
		required = appendMissing(required, branchRequired...)
	}

	properties := make(map[string]any, len(names))
	for _, name := range names {
		if schemas := variants[name]; len(schemas) == 1 {
			properties[name] = schemas[0]
		} else {
			properties[name] = map[string]any{"anyOf": schemas}
		}
	}
	for _, key := range flattened {
		delete(schema, key)
	}
	schema["type"] = "object"
	schema["properties"] = properties
	if len(required) == 0 {
		delete(schema, "required")
	} else {
		schema["required"] = required
	}
}

func stringSlice(value any) []string {
	values, _ := value.([]any)
	out := make([]string, 0, len(values))
	for _, item := range values {
		if text, ok := item.(string); ok && !containsString(out, text) {
			out = append(out, text)
		}
	}
	return out
}

func appendMissing(values []string, items ...string) []string {
	for _, item := range items {
		if !containsString(values, item) {
			values = append(values, item)
		}
	}
	return values
}

func containsString(values []string, item string) bool {
	for _, value := range values {
		if value == item {
			return true
		}
	}
	return false
}
