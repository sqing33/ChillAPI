<p align="center">
  <a href="https://github.com/QuantumNous/new-api">
    <img align="middle" src=".github/readme/new-api-logo.png" width="104" height="104" alt="New API" />
  </a>
  <strong> × </strong>
  <img align="middle" src=".github/readme/chill-api-icon.png" width="104" height="104" alt="Chill API" />
</p>

<h1 align="center">New API · Chill API 二开说明</h1>

Chill API 是 [QuantumNous/new-api](https://github.com/QuantumNous/new-api) 的二次开发版本，遵循其开源许可（AGPLv3）。

上游项目提供了完整的 AI API 网关能力：聚合 40+ 上游供应商、统一 API、用户管理、计费、限流与管理后台。**本仓库保留上游的全部核心能力**，在此基础上增加了下列改动。

完整的项目介绍、功能特性、模型与渠道支持、部署文档，请查阅上游：

- 上游仓库：https://github.com/QuantumNous/new-api
- 上游文档：https://docs.newapi.ai/

仓库内也保留了上游的 README 快照，供参考：

- [README.upstream.md](README.upstream.md)（英文）
- [README.upstream.zh_CN.md](README.upstream.zh_CN.md)（简体中文）
- [README.upstream.zh_TW.md](README.upstream.zh_TW.md)、[README.upstream.fr.md](README.upstream.fr.md)、[README.upstream.ja.md](README.upstream.ja.md)

> 这些快照对应上游 2026-08-31 的版本，未包含上游此后的 README 改版（新增 Screenshots、Capabilities 等章节）。上游当前版本的 README 请以上游仓库为准。

本文件只描述**本仓库相对上游的差异**。

---

## 与上游的关系

| 项目 | 说明 |
|---|---|
| 上游 | [QuantumNous/new-api](https://github.com/QuantumNous/new-api) |
| 许可 | AGPLv3，保留上游的 `LICENSE` 与 `NOTICE` |
| 前端 | 使用 `web/classic/`（classic UI），不采用上游的新 UI |
| 同步策略 | 按需 cherry-pick 上游的单个修复，不做整体合并 |

本仓库的改动集中在 `web/classic/` 与中继/转换层。上游的新 UI（`web/src/`）在本仓库不构建、不提供服务。

---

## 本仓库的改动

### 协议转换

- **Responses 工具 namespace 摊平**：Codex 以 `type: "namespace"` 声明工具，此前转换层不识别该类型，工具会被整个丢弃、模型无法调用。现在展开为 `<namespace>__<name>` 扁平函数，并在响应侧还原 `name` + `namespace` 两段式；扁平名冲突的工具会被丢弃并记录诊断。
- **Claude 思维链保留**：Claude 的 thinking 块在转成 Chat 请求时保留为 `reasoning_content`。
- **移除自研 Responses→Chat 兼容层**，完全采用上游实现。

### 渠道与上游适配

- **MiniMax**：修复 TTS `output_format` 映射；新增 ASR（语音转文字）支持；修复 HTTP 200 业务错误被吞掉导致空响应并计费；图生图适配，`edits` 路由映射到同一 `image_generation` 接口。
- **多密钥渠道**：单密钥可升级为多密钥（保留原密钥）；Key 级严格优先级；多密钥用量聚合；修复自动禁用后无法恢复（恢复判定下沉到 key 级）。
- **上游套餐额度查询**：支持多平台（New API 预设、SenseNova Token Plan 等），渠道表格内联展示额度进度条。
- **按渠道关闭自动测试**。

### 计费与分组

- **无限额度分组**与默认分组改名；修复存量安装缺失分组。
- **受保护分组与用户分组统一折扣**。
- Admin 分组默认与 Free 一样不限额。
- 归一化 Anthropic 语义的输入 token 落库口径。
- 模型定价编辑器支持旧价一键转表达式。

### 令牌与标签

- 组织分组改称**标签**，标签按名称配色，日志页标签并入令牌列。
- 令牌排序优先级；渠道排序改为拖动优先级多级排序（各级使用自己的方向）。
- 令牌指标显示归属用户。

### 日志

- **记录并可查看请求上下文载荷**（三份全量，独立表），请求上下文改为弹窗展示、截断 JSON 缩进。
- 使用日志新增**输出速度列**；令牌列按中线拆成名字与标签两半。
- 生图日志分流（默认排除、纳入生成类模型）；筛选改为可输入多选。
- 修复标签页串联、截断乱码、滚动条、分页条数回弹等问题。

### 性能与并发

- **渠道 / 用户 / 令牌实时并发统计**，并发指标展示为「峰值 / 均值」。
- 仪表盘性能面板：吞吐列、趋势图、令牌用量图；排名图表轴与布局优化。
- 独立的性能页并入仪表盘。

### 管理端 UI

- **分页持久化**（列表页记住每页条数）、**列设置**、表格内容居中与自适应宽度。
- 四个管理页面支持**自动刷新**数据。
- 用户支持上传**自定义头像**（日志与管理端用户列表展示）。
- 模型列表表格新增 TTS / ASR 能力列；模型能力新增单/双接口开关。
- 供应商批量操作对话框（合并 / 删除 / 分配模型，带预览与版本校验）。
- 自定义控制台背景；输出速度列去掉等宽字体，仅保留数字等宽对齐。

### 安全与认证

- 安全验证升级为 proof 契约；新增**访问令牌管理与审计日志页**。
- 会话达到上限时淘汰最久未活跃会话。
- 拒绝已删除用户的 API key（401）。

### 中继稳定性

- **同渠道原地重试**，慢失败提前降档；重试预算按渠道合计，避免降档后重复空转。
- 上游 200 空输出视为可重试失败，避免空响应计费；空响应守卫跳过 embeddings / rerank。
- 请求触发的错误不禁用渠道。

### 任务插件

- 视频模型白名单支持模型管理配置驱动。
- 视频工作室走任务插件 pin 链路，修复 `type=61` 渠道不可达与「无效的令牌」。

### 构建与 CI

- 新增 CircleCI 构建；门禁提速（缓存 GOCACHE，去掉冗余全量编译）。
- 提高前端构建的 Node 堆上限；修复前端构建层缓存导致旧 dist 打进镜像。
- 修复 PostgreSQL 唯一索引未迁移导致性能指标停写。

---

## 维护说明

本文件随改动更新。新增二开功能时，请在对应分类下补充条目。

上游迭代很快，本仓库优先按需 cherry-pick 单个修复，而非整体合并 `upstream/main`。当上游改动涉及新 UI 的前端功能时，需要在 `web/classic/` 中补充等价的功能实现与样式。

---

## 许可与署名

本项目基于 [New API](https://github.com/QuantumNous/new-api)，由 QuantumNous 及贡献者开发，遵循 GNU Affero General Public License v3.0。

- 前端设计与开发由 New API 贡献者完成
- 原项目地址：https://github.com/QuantumNous/new-api
- 本仓库的改动由本仓库维护者负责

详见 [LICENSE](LICENSE) 与 [NOTICE](NOTICE)。
