package jsplugin

import (
	"maps"
	"slices"

	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/pluginkit"
)

// GetByChannelType 本地补丁：上游 byChannelType 为列表，这里沿用本地“取首个”语义。
func (g *RoutingGeneration) GetByChannelType(channelType int) (*LoadedPlugin, bool) {
	if g == nil || channelType == 0 || channelType == constant.ChannelTypeTaskPlugin {
		return nil, false
	}
	list := g.byChannelType[channelType]
	if len(list) == 0 {
		return nil, false
	}
	return list[0], true
}

// hostProtocolPathAliases maps an ingress path onto the host-protocol path it
// speaks. The Playground video endpoint (/pg/videos) is a session-authenticated
// alias of the OpenAI video protocol (/v1/videos): it carries the same request
// body and must resolve to the same plugin binding. It cannot be declared in
// hostProtocols because SetTaskPluginProtocolRouter registers a route for every
// operation path, which would collide with the playground route.
var hostProtocolPathAliases = map[string]string{
	"/pg/videos": "/v1/videos",
}

// ResolveHostProtocolPath returns the host-protocol path an ingress path speaks,
// following hostProtocolPathAliases. Paths without an alias are returned unchanged.
func ResolveHostProtocolPath(path string) string {
	if aliased, ok := hostProtocolPathAliases[path]; ok {
		return aliased
	}
	return path
}

// EndpointBindingsForChannelTypes 本地补丁：按渠道类型挑出可承载该模型端点的插件绑定。
// 绑定按插件 key 去重并升序返回，与 LookupEndpointCandidates 一致；没有插件认领该
// 协议操作时返回空，表示没有插件能驱动这个模型。
func (g *RoutingGeneration) EndpointBindingsForChannelTypes(method, path, model string, channelTypes []int) []ProtocolBinding {
	if g == nil || model == "" || len(channelTypes) == 0 {
		return nil
	}
	normalizedMethod, err := pluginkit.NormalizeRouteMethod(method)
	if err != nil {
		return nil
	}
	candidates := make(map[string]ProtocolBinding)
	for _, channelType := range channelTypes {
		plugin, ok := g.GetByChannelType(channelType)
		if !ok || plugin == nil {
			continue
		}
		if _, duplicate := candidates[plugin.Meta.Key]; duplicate {
			continue
		}
		for _, claim := range plugin.Meta.Protocols {
			definition, known := HostProtocol(claim.Name)
			if !known {
				continue
			}
			for _, operation := range definition.Operations {
				if operation.Path != path || operation.ModelField == "" {
					continue
				}
				if !slices.Contains(operation.Methods, normalizedMethod) {
					continue
				}
				candidates[plugin.Meta.Key] = ProtocolBinding{
					Plugin:    plugin,
					Protocol:  claim.Name,
					Operation: operation,
					Model:     model,
				}
			}
		}
	}
	if len(candidates) == 0 {
		return nil
	}
	keys := slices.Sorted(maps.Keys(candidates))
	bindings := make([]ProtocolBinding, 0, len(keys))
	for _, key := range keys {
		bindings = append(bindings, candidates[key])
	}
	return bindings
}
