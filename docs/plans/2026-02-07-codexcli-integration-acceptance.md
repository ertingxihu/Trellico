# Trellico 接入 Codex CLI 全流程改造与验收标准

> **文档目的**：将“搞糟清单（反模式）+ 改造实施清单 + 验收测试标准 + 通过要求 + 发布门禁”整合为单一执行文档。  
> **适用范围**：Trellico 在现有 Claude Code / Amp 双 Provider 基础上新增 Codex CLI Provider。  
> **版本**：v1.0  
> **日期**：2026-02-07

---

## 1. 背景与目标

当前项目已对接：
- Claude Code
- Amp CLI

本次目标：
1. 新增 Codex CLI Provider（可选择、可执行、可续会话、可回放）。
2. 不破坏既有 Claude/Amp 主流程。
3. 具备完整错误可观测性与可恢复性。
4. 形成可复用、可签收、可审计的验收标准。

---

## 2. 范围定义（Scope）

### 2.1 在范围内
- Provider 枚举与序列化扩展（`codex`）。
- Codex 命令构造（新会话、续会话）。
- Codex 可用性与登录检测。
- Codex JSONL 事件流解析与 UI 映射。
- 会话落库、历史回放、继续会话。
- 停止能力与错误恢复。
- 回归测试（Claude/Amp 不退化）。

### 2.2 不在范围内（本期不做）
- 改造 Ralph prompt 业务语义。
- 新增远程执行平台。
- 大规模 UI 重构（仅 Provider 接入相关最小必要改动）。

---

## 3. 搞糟清单（反模式，禁止）

> 任一条命中，都应立即中止合并并返工。

- [ ] 只加前端下拉选项，不改解析器。
- [ ] 把 Codex `thread_id` 当 Claude `session_id` 处理。
- [ ] 续会话仍按 `--resume` 参数拼接（而非 `codex exec resume` 子命令）。
- [ ] 忽略 `error` / `turn.failed` 事件，导致 UI 卡死在 running。
- [ ] 不展示 `command_execution`（至少命令/输出/状态不可丢）。
- [ ] 只改 TS 类型，不改 Rust Provider 枚举与 serde。
- [ ] 不做 provider mismatch 三分支文案（Claude/Amp/Codex）。
- [ ] 不做 Codex 登录检测，靠运行时报错兜底。
- [ ] 不补单测，靠手工点点点“感觉可用”。

---

## 4. 实施清单（全过程）

## 阶段 A：契约与样本固定

- [ ] 采集 Codex JSONL 样本（至少 3 类）：
  1. 成功回复
  2. 含 command_execution
  3. 失败（invalid model / 未登录 / 网络中断）
- [ ] 样本落盘并加入测试夹（用于解析回归）。
- [ ] 明确会话主键：`thread.started.thread_id`。

## 阶段 B：后端 Provider 扩展（Rust）

- [ ] 在 Provider 枚举新增 `Codex`，并保证 serde 为 `"codex"`。
- [ ] 新会话命令构造：`codex exec --json <prompt>`。
- [ ] 续会话命令构造：`codex exec --json resume <thread_id> <prompt>`。
- [ ] 增加 binary 探测候选路径（含 `which codex` fallback）。
- [ ] 增加登录检测：`codex login status`。
- [ ] 增加 auth/error 关键字识别（未登录、模型无效等）。

## 阶段 C：前端类型与 UI

- [ ] 扩展 `Provider` 类型为 `"claude_code" | "amp" | "codex"`。
- [ ] ProviderSelector 增加 Codex 选项与图标。
- [ ] provider mismatch 文案扩展为三分支。

## 阶段 D：流式解析与状态机

- [ ] 在 `useAISession` 中接入 Codex 事件分流。
- [ ] 识别 `thread.started` 并完成：
  - setLiveSessionId
  - db_create_session
  - 序列号初始化
- [ ] 将 `item.completed` 映射到现有 `AIMessage` 结构：
  - `agent_message`
  - `reasoning`（按现有策略显示或忽略）
  - `command_execution`
- [ ] 处理 `error` 与 `turn.failed`：
  - 展示错误
  - endProcess
  - 清理 process map
  - UI 恢复可提交

## 阶段 E：回归与发布门禁

- [ ] 跑自动化（typecheck/lint/build/test）。
- [ ] 执行手工用例（Codex + Claude + Amp）。
- [ ] 记录测试证据（日志、截图、命令输出摘要）。

---

## 5. 验收测试标准（功能）

### F-01 Provider 可见与可持久化
**前置**：应用正常启动。  
**步骤**：切换 Provider 为 Codex，重启应用再进入同 folder。  
**预期**：仍显示 Codex；切回 Claude/Amp 同样正常。

### F-02 Codex 新会话
**步骤**：选择 Codex，发送简单 prompt。  
**预期**：
- 进程启动成功。
- 有流式输出。
- 收到 thread id 后会话落库。
- 会话结束后状态收敛（不残留 running）。

### F-03 Codex 续会话
**步骤**：在已有 Codex 会话继续提问。  
**预期**：
- 复用同一 thread/session（ID 不变）。
- 消息正确追加。
- 历史加载一致。

### F-04 Command Execution 可视化
**步骤**：prompt 要求执行 `pwd`。  
**预期**：可见命令、聚合输出、完成状态（至少核心信息可见）。

### F-05 错误恢复
**步骤**：制造失败（如 invalid model）。  
**预期**：
- 明确错误弹窗/提示。
- 进程清理完整。
- 输入区恢复可再次提交。

### F-06 停止能力
**步骤**：长任务执行中点击 Stop。  
**预期**：
- 任务停止。
- 不再追加新消息。
- UI 从 running 恢复。

---

## 6. 回归标准（旧能力不退化）

### R-01 Claude 回归
- 新会话、续会话、停止，全部通过。

### R-02 Amp 回归
- 新会话、续会话、停止，全部通过。

### R-03 Plan / Ralph 回归
- plan 生成、PRD 生成、iteration 流程通过。
- folder 切换、历史加载、会话管理（重命名/删除）通过。

---

## 7. 数据一致性标准

- [ ] `sessions`：Codex provider 写入正确。
- [ ] `messages`：sequence 连续，无重复唯一键冲突。
- [ ] `session_links`：plan/prd 关联不被破坏。
- [ ] `ralph_iterations`：状态迁移逻辑不受影响。
- [ ] 应用重启后历史可回放且可继续。

---

## 8. 非功能标准（量化）

- 稳定性：连续 20 次 Codex 新会话 + 20 次续会话，0 崩溃、0 卡死。
- 首条可见输出时延：<= 10 秒（本地网络正常）。
- 进程健康：会话结束后无明显僵尸进程。
- 可维护性：新增分支含单元测试（serde/args/error 判定）。

---

## 9. 自动化测试通过要求（硬门禁）

以下命令必须全部成功（退出码 0）：

```bash
pnpm typecheck
pnpm lint
pnpm build
cd src-tauri && cargo test
```

### 建议新增自动化断言
- Rust：
  - `Provider::Codex` 序列化/反序列化
  - `build_args`（new/resume）
  - auth/error 识别
- TS：
  - Codex JSONL -> `AIMessage` 映射（成功/command/失败三类 fixture）

---

## 10. 手工测试用例矩阵（最小集）

- [ ] TC-CX-001 Provider 显示与切换
- [ ] TC-CX-002 Codex 新会话成功
- [ ] TC-CX-003 Codex 续会话成功
- [ ] TC-CX-004 Codex command execution 展示
- [ ] TC-CX-005 Codex 错误提示与恢复
- [ ] TC-CX-006 Codex Stop 行为
- [ ] TC-RG-001 Claude 回归
- [ ] TC-RG-002 Amp 回归
- [ ] TC-RG-003 Plan/Ralph 回归

> 判定规则：P0/P1 测试通过率必须 100%。

---

## 11. 发布阻断条件（任何一条命中即禁止合并）

- Codex 新会话或续会话失败。
- 发生错误后 UI 卡 running。
- Claude/Amp 任一主路径回归失败。
- DB 出现会话或消息异常写入。
- 自动化命令任一失败。

---

## 12. 最终签收（Definition of Done）

同时满足以下全部条件方可签收：

1. 功能验收全部通过（第 5 节）。
2. 回归验收全部通过（第 6 节）。
3. 数据一致性全部通过（第 7 节）。
4. 非功能量化指标达标（第 8 节）。
5. 自动化硬门禁全绿（第 9 节）。
6. 测试证据齐全（日志/截图/命令输出摘要）。

---

## 13. 测试执行记录模板（可复用）

```markdown
# 执行记录 - [日期]

## 环境
- OS:
- Node / pnpm:
- Rust / cargo:
- codex version:

## 自动化结果
- [ ] pnpm typecheck (pass/fail)
- [ ] pnpm lint (pass/fail)
- [ ] pnpm build (pass/fail)
- [ ] cargo test (pass/fail)

## 手工用例
- [ ] TC-CX-001: 结果 + 证据链接
- [ ] TC-CX-002: 结果 + 证据链接
- [ ] TC-CX-003: 结果 + 证据链接
- [ ] TC-CX-004: 结果 + 证据链接
- [ ] TC-CX-005: 结果 + 证据链接
- [ ] TC-CX-006: 结果 + 证据链接
- [ ] TC-RG-001: 结果 + 证据链接
- [ ] TC-RG-002: 结果 + 证据链接
- [ ] TC-RG-003: 结果 + 证据链接

## 缺陷与处置
- 缺陷编号:
- 严重级别:
- 是否阻断:
- 处置结论:

## 签字
- 测试:
- 开发:
- 评审:
```

### 执行记录（2026-02-08）

- 环境
  - OS: macOS (Conductor workspace)
  - Node / pnpm: `pnpm 10.27.0`
  - Rust / cargo: `cargo 1.93.0 (083ac5135 2025-12-15)`
  - codex version: `codex-cli 0.47.0`
- 自动化结果
  - [x] `pnpm typecheck` (pass)
  - [x] `pnpm lint` (pass)
  - [x] `pnpm build` (pass)
  - [x] `cargo test` (pass)
- 证据日志
  - `/Users/dunbin/conductor/workspaces/Trellico/florence/.context/ralph-codexcli/at-000-004-env.log`
  - `/Users/dunbin/conductor/workspaces/Trellico/florence/.context/ralph-codexcli/at-005-typecheck.log`
  - `/Users/dunbin/conductor/workspaces/Trellico/florence/.context/ralph-codexcli/at-006-lint.log`
  - `/Users/dunbin/conductor/workspaces/Trellico/florence/.context/ralph-codexcli/at-007-build.log`
  - `/Users/dunbin/conductor/workspaces/Trellico/florence/.context/ralph-codexcli/at-008-cargo-test.log`


---

## 14. 原子任务拆解（可执行、可勾选）

> 说明：每个任务只做一个动作；完成后立即勾选。建议按顺序执行，除非标注“可并行”。

### 阶段 0：环境与基线（阻断前置）

- [x] AT-000 在项目根目录执行 `pwd`，确认目录为 `.../Trellico/florence`。
- [x] AT-001 执行 `codex --version`，记录版本到测试记录。
- [x] AT-002 执行 `codex login status`，确认已登录。
- [x] AT-003 执行 `pnpm -v`，确认前端构建工具可用。
- [x] AT-004 执行 `cargo -V`，确认 Rust 工具链可用。
- [x] AT-005 运行基线检查：`pnpm typecheck`。
- [x] AT-006 运行基线检查：`pnpm lint`。
- [x] AT-007 运行基线检查：`pnpm build`。
- [x] AT-008 运行基线检查：`cd src-tauri && cargo test`。
- [x] AT-009 将 AT-005 ~ AT-008 结果写入“测试执行记录模板”。

### 阶段 1：Codex 事件契约样本固定

- [x] AT-010 新建目录：`mkdir -p tests/fixtures/codex-events`。
- [x] AT-011 生成成功样本：执行 `codex exec --json "Reply OK" > tests/fixtures/codex-events/success.jsonl`。
- [x] AT-012 检查 `success.jsonl` 包含 `thread.started`。
- [x] AT-013 检查 `success.jsonl` 包含 `item.completed` 且类型含 `agent_message`。
- [x] AT-014 生成命令样本：执行 `codex exec --json "Run pwd and output only it." > tests/fixtures/codex-events/command.jsonl`。
- [x] AT-015 检查 `command.jsonl` 包含 `command_execution` 事件。
- [x] AT-016 生成失败样本：执行 `codex exec --json -m definitely_invalid_model "Reply OK" > tests/fixtures/codex-events/failure.jsonl || true`。
- [x] AT-017 检查 `failure.jsonl` 包含 `turn.failed` 或 `error`。
- [x] AT-018 在文档中明确会话主键：`thread.started.thread_id`。

### 阶段 2：Rust Provider 扩展（codex）

- [x] AT-020 在 `src-tauri/src/providers/mod.rs` 的 `Provider` 枚举新增 `Codex`。
- [x] AT-021 在 `binary_name()` 中新增 `Codex => "codex"`。
- [x] AT-022 在 `find_binary()` 添加 codex 常见路径候选与 `which` fallback。
- [x] AT-023 在 `display_name()` 新增 `Codex` 分支。
- [x] AT-024 在 `install_url()` 新增 Codex 官方链接。
- [x] AT-025 在 `not_logged_in_message()` 新增 Codex 登录提示。
- [x] AT-026 在 `auth_instructions()` 新增 Codex 登录指引。
- [x] AT-027 在 `check_authenticated()` 中新增 Codex 检测逻辑（`codex login status`）。
- [x] AT-028 在 `is_auth_error()` 增加 Codex 错误关键字识别。
- [x] AT-029 在 `build_args()` 新增 Codex 新会话参数：`exec --json <prompt>`。
- [x] AT-030 在 `build_args()` 新增 Codex 续会话参数：`exec --json resume <thread_id> <prompt>`。
- [x] AT-031 为 `Provider` serde 测试新增 `"codex"` 断言。
- [x] AT-032 为 `build_args` 新增 Codex new/resume 单测。

### 阶段 3：Rust 可用性检测与命令桥接

- [ ] AT-040 在 `src-tauri/src/commands/provider.rs` 验证 Codex `--version` 分支可通过。
- [ ] AT-041 确认 `check_provider_available` 对 Codex 未登录返回 `not_logged_in`。
- [ ] AT-042 确认 `check_provider_available` 对 Codex 不存在返回 `not_installed`。
- [x] AT-043 校验 `run_provider_process` 传递的参数顺序满足 Codex resume 语法。
- [ ] AT-044 本地手测：通过 Tauri invoke 启动 Codex，确认能收到 `ai-output`。

### 阶段 4：前端类型与 UI

- [x] AT-050 修改 `src/types/index.ts`：`Provider` 联合类型加入 `"codex"`。
- [x] AT-051 修改 `src/components/ProviderSelector.tsx`：新增 Codex 选项。
- [x] AT-052 添加 Codex 图标文件到 `public/logos/`（若已有可复用则跳过）。
- [x] AT-053 在 ProviderSelector 引用 Codex 图标路径。
- [x] AT-054 修改 `src/App.tsx` provider mismatch 文案，支持 Claude/Amp/Codex 三分支显示。
- [ ] AT-055 手测：切换 Codex 后重启应用，确认 provider 持久化。

### 阶段 5：Codex 事件解析与消息映射

- [x] AT-060 在 `src/hooks/useAISession.ts` 增加 Codex 事件识别入口（区分 Claude/Amp/Codex）。
- [x] AT-061 解析 `thread.started`，提取 `thread_id`。
- [x] AT-062 在收到 `thread_id` 后执行 `setLiveSessionId(thread_id, process_id)`。
- [x] AT-063 在收到 `thread_id` 后执行 `db_create_session`。
- [x] AT-064 将 `item.completed(type=agent_message)` 映射为 assistant 消息并入库。
- [x] AT-065 将 `item.completed(type=reasoning)` 映射为可展示或可忽略的内部消息（保持不崩溃）。
- [x] AT-066 将 `command_execution` 映射为可渲染消息（含 command/output/status）。
- [x] AT-067 处理 `error` 事件：展示错误并触发 `onAIError`。
- [x] AT-068 处理 `turn.failed`：结束 process，清理内存映射。
- [x] AT-069 校验 sequence 计数在 Codex 会话下连续递增。

### 阶段 6：渲染与交互回归

- [ ] AT-070 在 `src/components/MessageItem.tsx` 补齐 Codex command 消息渲染（若当前结构不足则扩展）。
- [ ] AT-071 手测 Codex 成功消息显示，确认无空白条目。
- [ ] AT-072 手测 Codex command 输出显示，确认长文本可折叠。
- [ ] AT-073 手测 Codex 错误显示，确认 ErrorDialog 可关闭。
- [ ] AT-074 手测 Stop，确认停止后不再追加消息且可再次提交。

### 阶段 7：自动化与门禁

- [x] AT-080 执行 `pnpm typecheck` 并记录结果。
- [x] AT-081 执行 `pnpm lint` 并记录结果。
- [x] AT-082 执行 `pnpm build` 并记录结果。
- [x] AT-083 执行 `cd src-tauri && cargo test` 并记录结果。
- [x] AT-084 若任一失败，修复后重跑直到四项全绿。

### 阶段 8：手工用例签收（P0/P1）

- [ ] AT-090 执行 TC-CX-001（Provider 显示与切换）。
- [ ] AT-091 执行 TC-CX-002（Codex 新会话成功）。
- [ ] AT-092 执行 TC-CX-003（Codex 续会话成功）。
- [ ] AT-093 执行 TC-CX-004（Codex command execution 展示）。
- [ ] AT-094 执行 TC-CX-005（错误提示与恢复）。
- [ ] AT-095 执行 TC-CX-006（Stop 行为）。
- [ ] AT-096 执行 TC-RG-001（Claude 回归）。
- [ ] AT-097 执行 TC-RG-002（Amp 回归）。
- [ ] AT-098 执行 TC-RG-003（Plan/Ralph 回归）。
- [ ] AT-099 计算通过率，确认 P0/P1 = 100%。

### 阶段 9：数据一致性核验

- [ ] AT-100 检查 `sessions` 表有 codex provider 新记录。
- [ ] AT-101 检查 `messages` 表 sequence 连续且无唯一键冲突。
- [ ] AT-102 检查 `session_links` 未被破坏。
- [ ] AT-103 检查 `ralph_iterations` 状态迁移正常。
- [ ] AT-104 重启应用后回放 Codex 历史，确认可继续会话。

### 阶段 10：发布前最终门禁

- [ ] AT-110 对照“发布阻断条件”逐条复核，确认 0 命中。
- [ ] AT-111 完成“测试执行记录模板”全部字段。
- [ ] AT-112 附证据（命令输出、截图、日志文件路径）。
- [ ] AT-113 开发/测试/评审三方签字确认。

### 原子任务完成判定（统一规则）

- 任一 AT 任务仅在“产物存在 + 可复验 + 已记录”三条件同时满足时，才可勾选。
- 任一阻断项触发时，必须回退到对应阶段首任务重跑。
- 没有证据链接的勾选视为无效勾选。


---

## 15. 继续执行：原子任务编排（依赖/并行/角色）

> 本节用于把第 14 节原子任务直接变成“可排班、可并行、可追踪”的执行方案。

### 15.1 依赖图（必须遵守）

- 串行主链：
  - 阶段 0 -> 阶段 1 -> 阶段 2 -> 阶段 3 -> 阶段 4 -> 阶段 5 -> 阶段 6 -> 阶段 7 -> 阶段 8 -> 阶段 9 -> 阶段 10
- 强依赖说明：
  - 未完成阶段 1（样本固定）不得开始阶段 5（解析映射）。
  - 未完成阶段 2（Rust Provider）不得开始阶段 4（前端 Provider UI）。
  - 未完成阶段 7（自动化全绿）不得进入阶段 10（发布门禁）。

### 15.2 可并行包（建议并行）

- 并行包 A（后端）：AT-020 ~ AT-032
- 并行包 B（前端）：AT-050 ~ AT-055
- 并行包 C（解析映射）：AT-060 ~ AT-069
- 并行包 D（渲染交互）：AT-070 ~ AT-074

> 并行约束：并行包 B/C/D 的合并前提是阶段 2 至少完成到 AT-030。

### 15.3 角色泳道（RACI 简化）

- Dev-Backend（主责）：AT-020~AT-044
- Dev-Frontend（主责）：AT-050~AT-074
- QA（主责）：AT-090~AT-104
- Tech Lead/Reviewer（主责）：AT-110~AT-113

### 15.4 执行节奏（建议 T+2）

- Day 1 AM：阶段 0 + 阶段 1
- Day 1 PM：阶段 2 + 阶段 4（并行）
- Day 2 AM：阶段 5 + 阶段 6
- Day 2 PM：阶段 7 + 阶段 8 + 阶段 9 + 阶段 10

### 15.5 里程碑与退出标准

- M1（接口完成）：AT-018、AT-030 完成
- M2（功能完成）：AT-069、AT-074 完成
- M3（质量完成）：AT-084、AT-099 完成
- M4（发布就绪）：AT-113 完成

### 15.6 每日站会检查清单（5分钟）

- [ ] 昨日完成 AT 编号：
- [ ] 今日计划 AT 编号：
- [ ] 当前阻塞项（含负责人）：
- [ ] 是否命中发布阻断条件：
- [ ] 证据是否已补齐链接：

### 15.7 风险与应急预案

- 风险 R1：Codex 事件结构漂移
  - 预案：先更新 fixtures（AT-011/014/016），再修映射；禁止直接“猜字段”。
- 风险 R2：Provider 参数构造错误导致续会话失败
  - 预案：优先修复 AT-030 单测，单测通过前禁止手工回归。
- 风险 R3：错误处理分支遗漏导致 UI 卡死
  - 预案：强制执行 AT-067/068/073，必须保留失败截图和日志。
- 风险 R4：改造引入 Claude/Amp 回归
  - 预案：TC-RG-001/002/003 设为 P0，任一失败立刻停止发布。

### 15.8 完成定义补充（文档证据）

除第 12 节 DoD 外，新增硬要求：

- [ ] 每个阶段至少 1 条证据（命令输出或截图）
- [ ] 每个失败用例至少 1 条恢复证据
- [ ] 每次修复后必须附“复测通过”证据
