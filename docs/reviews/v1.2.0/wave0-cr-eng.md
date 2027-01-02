# 《武侠文字坛（wuxia-mud）》`v1.2.0` Wave 0 前置安全瘦身独立工程审查报告（CR-1）

- **审查角色**：`v120-cr-eng`（独立工程与架构红队审查官，严格只读源码/YAML/测试/工作板）
- **审查对象**：Wave 0 交付（`v120-wave0-slim` #1302，`/ws` 任务 `20270102_v120_wave0_pre_slimming_gate`，分支 `feat/v120` = `feat/v1.2.0-living-jianghu-social-system`，未 `git commit / push`）
- **对照冻结规格**：[v120-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md)（Spec v1.1 §0 / §1.1 / §2 / §6.2）、[v120-data-tables.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-data-tables.md)（Table G）
- **最终签收结论**：**`WAVE0-SIGN-OFF: PASS (P0=0, P1=0)`**（附 2 条非阻塞 P2 观察与 1 条 Wave 1 CI 耗时预警）

---

## 一、全维度一手复验总览

本次审查未采信任何自述数字，已由 `v120-cr-eng` 独立运行静态字节审计、全量 `git diff` 逐字重建比对、Table G.2 正则与占位符 Arity 机检、及全套 WSL 实盘门禁复跑，核验结果如下：

| 审查维度 | 冻结门禁要求 | `v120-cr-eng` 独立一手复测真值 | 结论 |
| :--- | :--- | :--- | :---: |
| **1. 客户端包体 `code_gzip9`** | 硬门禁 `<= 180,800 B`（目标 `<= 180,600 B`） | **`180,588 B`**（`index-BePZoy9T.js = 176,090 B` + `index-DZDU6p6n.css = 4,498 B`，较基线 `183,564 B` 净降 **`-2,976 B`**，距 `184,320 B` 留出 **`+3,732 B`** 裕度） | **PASS** |
| **2. 内容包、SRI、Zod 隔离与 CAP** | `world_gzip9 <= 262,144 B`、`sw_sri = 6/6`、`zod_leaks = 0`、`CAP = 5/0` | `world_gzip9 = 128,124 B`（`wuxia-world.5f91329533f1.json`）、`sw_sri = 6/6 (0 mismatches)`、`zod_leaks = 0`、`CAP = 5/0 (sw_files=0)` | **PASS** |
| **3. `anping-demo` 零 diff 与禁区守恒** | SHA-256 `BBE50409...`、`vite.config.ts` / `TextBlockView.tsx` / `stats.ts` / `save.ts` / 63 测试 `0` 改动 | SHA-256 实算 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（`MATCH=true`）；全部禁区文件与 63 份测试均为 **`0` 改动** | **PASS** |
| **4. `world_copy.x` 续编与逐字保真** | `x[0..137]` 字节原样保留；新增项 `100%` 逐字等价、无错位/越界/孤立项 | `patches.yaml` 前缀与 `HEAD` 100% 字节一致（`deleted lines = 0`）；新增 `306` 条（`x[138..443]`，总长 `444`），**`306/306` 全覆盖引用**（`0` 越界、`0` 冗余、`13` 处复用）；全量 `267` 处 `wcExt` hunk（`244` 单索引 + `16` 组三元索引对 + 多行格式化）逐字重建 **`100%` 等价、零分支翻转** | **PASS** |
| **5. 非 `wcExt` 改动纯净度** | 零隐藏逻辑修改 | 仅 3 处去重：`forge.ts:L46` 导出 `SUFFIX_LABELS`、`PureTextOverlaySheet.tsx:L94` `STAT_ZH = SUFFIX_LABELS`、`ContextQuickTextRow.tsx:L57` `COMPASS_DIR_LABELS = { ...DIR_HINT_ZH, enter: '进', out: '出' }`，键/值与原表 **`100%` 等价** | **PASS** |
| **6. Day-1 铁律（`LAW-120-05` / Table G.2）** | `idx >= 138` 零空串/裸 `'!'`/无汉字/裸 `'{0}'`/Emoji；`cli-runner --bundle demo` 无异常 | 正则与参数个数机检全扫 `idx >= 138` 违规 **`= 0`**；`combat.ts:L1347,L1381` `{target}` 正确透传 `pickFormattedDefenseProse`；独立复跑 `cli-runner --bundle demo` 输出全为可读中文，零乱码零裸 `'!'` | **PASS** |
| **7. 全仓测试、平衡、洁净室与零图形** | `63/63` 零改测全绿、`786/0/0 + M5F 92/0/0`、`cleanroom=0`、`zero-graphics=0` | 独立复跑全部 `exit=0`：**`63/63` 文件 `393/393` 用例全绿**（`content-schema 6/35`、`engine 29/222`、`cli-runner 4/9`、`mobile-web 24/127`）；`balance-check` **`786/0/0 + Gate-M5F 92/0/0`** 逐位零漂移；`cleanroom` 174 文件 `0` 违规；`zero-graphics` 5 manifests + 97 文件 `0` 违规 | **PASS** |
| **8. 文件编码卫生与 `/ws` 合规** | UTF-8 无 BOM + LF + 0 Emoji；`/ws doctor` 0/0 | 全部 `16` 个已改跟踪文件实检 `bom=false, cr=0, emoji=0`；任务 `20270102_v120_wave0_pre_slimming_gate` 状态 `pending_review`，`/ws doctor` **`0 errors, 0 warnings`** | **PASS** |

---

## 二、逐项深度审计实证

### 2.1 改动白名单与禁区边界核验
- `git status --short -uall` 实盘核实仅改动 16 个跟踪文件：
  - 内容表：[content/packs/anping_town/patches.yaml](file:///D:/projects/wuxia-mud/content/packs/anping_town/patches.yaml)（`+306 / -0`，严格追加于 `x[137]` 之后，`ed(11) / es(4) / fp(50) / ui(13) / m(26)` 定长数组零变更）；
  - 引擎侧（11 文件）：[auto.ts](file:///D:/projects/wuxia-mud/packages/engine/src/auto.ts)、[batch.ts](file:///D:/projects/wuxia-mud/packages/engine/src/batch.ts)、[bounty.ts](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts)、[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts)、[conditions.ts](file:///D:/projects/wuxia-mud/packages/engine/src/conditions.ts)、[cultivation.ts](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts)、[effects.ts](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts)、[engine.ts](file:///D:/projects/wuxia-mud/packages/engine/src/engine.ts)、[forge.ts](file:///D:/projects/wuxia-mud/packages/engine/src/forge.ts)、[formatter.ts](file:///D:/projects/wuxia-mud/packages/engine/src/formatter.ts)、[queries.ts](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts)；
  - 前端侧（3 文件）：[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts)、[ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx)、[PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx)；
  - 工作板：[workspace/BOARD.md](file:///D:/projects/wuxia-mud/workspace/BOARD.md) + [20270102_v120_wave0_pre_slimming_gate.json](file:///D:/projects/wuxia-mud/workspace/tasks/active/20270102_v120_wave0_pre_slimming_gate.json)。
- 全部绝对禁区文件（`vite.config.ts`、`pnpm-lock.yaml`、`content/core/**`、`content/packs/anping_demo/**`、`packages/content-schema/dist/anping-demo.bundle.json`、`packages/content-schema/src/**`、`TextBlockView.tsx`、`stats.ts`、`save.ts`、`scripts/check-pwa-artifacts.mjs`、全部 63 份测试文件）均为 **0 diff**。

### 2.2 全量 `wcExt`（`idx >= 138`）逐字重建与占位符 Arity 审计
- 对全部 14 个 TS/TSX 改动文件运行 AST 级括号配对提取 + `world_copy.x[idx]` 占位符 `{0..N}` 展开回填比对：
  - **244 处单索引 hunk** 自动展开后与 `HEAD` 原字面量 **100.00% 逐字符一致**；
  - **16 组三元条件索引对**（`166/167`、`168/169`、`170/171`、`172/173`、`190/189`、`256/257`、`328/329`、`357/358`、`372/373`、`411/412`、`413/414`、`415/416`、`418/419`、`421/422`、`426/427`、`436/437`）逐一核对 `wuxia-world.bundle.json` 中 `world_copy.x` 真值，**32/32 条逐字一致、零真假分支颠倒**；
  - 占位符参数个数校验：`0` 处缺参、`0` 处越界占位符；[combat.ts:L1347](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1347)（`x[240]`）与 [combat.ts:L1381](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1381)（`x[241]`）中的 `{target}` 经读码核实均由 `pickFormattedDefenseProse` 做二次替换，且其短中文兜底（`'{target}避过此招'` / `'{target}架住此招'`）同样合法携带 `{target}`；
  - `COMPASS_DIR_LABELS` 复用 `DIR_HINT_ZH` 时已精确覆写 `enter: '进', out: '出'`（与原 12 方向映射完全一致）；`STAT_ZH` 复用 [forge.ts:L46](file:///D:/projects/wuxia-mud/packages/engine/src/forge.ts#L46) `SUFFIX_LABELS`（5 项属性映射完全一致）。

### 2.3 独立 WSL 全量门禁复跑实证
- `pnpm check:pwa-artifacts -- --all`：`[PWA-ARTIFACTS-OK] code_gzip9=180588 B (< 184320 B; index-BePZoy9T.js=176090B, index-DZDU6p6n.css=4498B); world_gzip9=128124 B (<= 262144 B; wuxia-world.5f91329533f1.json); sw_sri=6/6 sha256 verified (0 mismatches); zod_leaks=0.` + `[CAP-ARTIFACTS-OK] sw_files=0; total_files=5;`；
- `pnpm check:cleanroom`：`174` files, `0` violations；
- `pnpm check:zero-graphics`：`5` manifests + `97` files, `0` violations；
- `pnpm content:balance-check`：`[Gate-M6 Aggregate] bouts=786, draws=0 (0.00%), anomalies=0` + `[Gate-M5F Summary] bouts=92, draws=0, anomalies=0` + `[BALANCE-GATE-OK]`；
- `pnpm --filter @wuxia/cli-runner exec tsx src/cli.ts --non-interactive --bundle demo ...`：全命令流返回可读中文（`此处无法休息。` / `暂不可用` / `尚未习得武学` / `战斗中不可用` / `【今】所在［录］已录` / `临时存放为空`），0 裸 `!`、0 占位符泄露；
- `pnpm -r test`：`content-schema 6/35` + `engine 29/222` + `cli-runner 4/9` + `mobile-web 24/127` = **`63/63` 文件、`393/393` 用例全绿**。

---

## 三、非阻塞 P2 观察与 Wave 1 工程预警（0×P0, 0×P1）

1. **`W0-CR1-P2-01`（3 处三元 UI 调用点共用单兜底串，线上零影响）**：[gameStore.ts:L972](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L972)（`post ? 372 : 373` 共用 `'请选饶命或击杀'`）、[ContextQuickTextRow.tsx:L227](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L227)（`isSparMode ? 415 : 416` 共用 `'暂不可用'`）、[ContextQuickTextRow.tsx:L664](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L664)（`isInit ? 426 : 427` 共用 `'实战经验不足'`）在无 `world_copy` 的极端测试 mock 上虽均为可读中文，但其中一分支语意偏粗略；因生产 Web 端始终加载完整 `wuxia-world`（含全量 `world_copy.x[0..443]`），不阻塞 Wave 0 放行。
2. **`W0-CR1-P2-02`（极细微兜底同义复用）**：[PureTextOverlaySheet.tsx:L307](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L307) 内部未测回落字面由 `'未达条件'` 复用为 `'条件不足'`，语意等价，不影响任何功能与断言。
3. **Wave 1 CI 耗时预警**：本次复跑中 [v111-schema-patches-and-guards.test.ts](file:///D:/projects/wuxia-mud/packages/content-schema/tests/v111-schema-patches-and-guards.test.ts) 单文件耗时已达 `12.58s`（`content-schema` 总耗时 `18.11s`）。Wave 1 开发 `v120-*.test.ts` 时务必严格落实 Spec v1.1 §6.3（负例直测子 Schema、单 `it <= 3` 次全包 `validateContentBundle` + `30_000` 超时），严防 GitHub Actions 2-vCPU 超时。

---

## 四、独立 CR-1 放行签字

- **P0 阻塞数**：`0`
- **P1 高危数**：`0`
- **最终签字**：**`WAVE0-SIGN-OFF: PASS (P0=0, P1=0)`**（同意封口 Wave 0，放行启动 Wave 1 三路并行开发）
