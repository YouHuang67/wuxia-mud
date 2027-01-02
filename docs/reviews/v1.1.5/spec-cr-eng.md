# `wuxia-mud` `v1.1.5` Spec v1.0 独立工程交叉审查报告（Engineering & Budget CR）

- **审查角色**：`v115-cr-eng`（独立工程架构、Schema、PRNG、包体与测试交叉审查员；严格只读仓库，零产品源码 / YAML / 测试 / `workspace/` 改动）
- **审查对象**：
  - [v115-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-design-spec.md)（Spec v1.0，`#1153`）
  - [v115-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-control-ledger.md)
- **一手基线核验锚点（`main @ 8f2ad2d324cf60075ac05b3dc00564800734137b`）**：
  - `anping-demo.bundle.json` SHA-256：`BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（磁盘实算精确一致，`content/packs/anping_demo/` 仅含 `dialogues.yaml` / `maps.yaml` / `npcs.yaml`，无 `patches.yaml` / `combat_prose`）；
  - `dist-pwa` 线上实测（`scripts/check-pwa-artifacts.mjs --pwa`）：`code_gzip9 = 183,993 B`（`index-lTfSSLM-.js = 179,605 B` + `index-DrUKl5aK.css = 4,388 B`，距 180 KiB 红线 `184,320 B` 余 `327 B`）；`world_gzip9 = 112,056 B`；`sw_sri = 6/6`；`zod_leaks = 0`；
  - `check-zero-graphics = 0`、`check-cleanroom = 0`；全仓 `59` 份测试（`content-schema` 6 + `engine` 27 + `cli-runner` 4 + `mobile-web` 22 含 `viewport-smoke.mjs`）已全量扫描核对。

---

## 一、审查签字结论

**`SPEC-SIGN-OFF: REQUEST CHANGES (P0=1, P1=4, P2=3)`**

**总体定性**：
- **核心架构与 Schema/PRNG 方向成立**：`CombatProseBankDef` 14 键扩展（可选 `hp`/`in`/`ih` + 6 项 `ft`）在 [types.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/types.ts#L774-L797)、[schemas.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts#L129-L188)、[cli.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/cli.ts#L587) 与 [vite.config.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/vite.config.ts#L60-L120) 管线下数学保证 `anping-demo` 严格 `0` diff、`zod_leaks = 0`、`0` 阿拉伯数字 / `0` Emoji / `0` 禁词；引擎改动 `0` PRNG 漂移、`786/0/0` 平衡无风险；`getExternalInjuryShort` 优先查 `combat_prose?.hp` 一处根治 [combat.ts#L1128](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1128) 与 [gameStore.ts#L1215](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1215) 双源头闪词；古屏选择器 `:is(.i-ct, .vs-r, .vs-m, .hpc) .span-accent` 经核对完全不误伤 `.vs-sts > span`；全仓 `59` 份测试拉网确认 **10 份必迁测试的文件集合无遗漏**。
- **阻断签字原因**：一手源码复验与真实 `dist-pwa` `gzip(9)` 1:1 仿真检出 **1 项 P0（包体目标自相矛盾，`+153 ~ +207 B` 击穿 Spec 自身 `<= 183,993 B` 硬红线）** 与 **4 项 P1（`.vs-m > :last-child:first-child` 实装必致 95% 回合内力右跳、漏改 `combat.ts:2252` 毒发危急印章、复用 `.vs-hp` 撞破两处既有回归守卫、3 份测试迁移契约存在事实错误或漏行/四舍五入陷阱）**，须先修订 Spec v1.0 至 Spec v1.1 收口后再开工 Wave 1 / Wave 2，避免实施中途返工或卡死门禁。

---

## 二、问题分级清单（按严重度排序，附精确行号与可直接落地改法）

### P0 阻断项（1 项）

#### `ENG-SPEC-P0-01`：`code_gzip9 <= 183,993 B`（净降 `-30 ~ -80 B`）账本失真，实测端到端反增 `+153 ~ +207 B`（`184,146 ~ 184,200 B`）
- **Spec 位置**：[v115-design-spec.md#L12](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-design-spec.md#L12)（铁律 5）、[v115-design-spec.md#L230](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-design-spec.md#L230)（§四红线 1）、[v115-control-ledger.md#L84-L90](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-control-ledger.md#L84-L90)（`LAW-115-05` / `DEC-115-05` / `DEC-115-06`）。
- **一手实测证据**：在 WSL Node `v22.22.3` 下，直接对 `main @ 8f2ad2d` 真实产物 `dist-pwa/assets/index-lTfSSLM-.js`（`179,605 B` gz9）与 `index-DrUKl5aK.css`（`4,388 B` gz9）按 Spec v1.0 全量替换（严格 `0` 新增中文兜底串），用 `zlib.gzipSync(buf, { level: 9 })` 逐段实测：

| 改动模块 | Spec 原先估算依据 | 实测 `gzip(9)` 增量 | 说明 |
| :--- | :--- | :---: | :--- |
| Wave 1 · `combat.ts:1515`（受击 `己垂危`/`命悬一线`） | 未计入 `#1148` `-38 B` 底座 | **`+16 B`** | 新增 `'己垂危'` 与分支 |
| Wave 1 · `combat.ts:2252`（毒发同步，见 `P1-02`） | 遗漏未计 | **`+15 B`**（共享函数约 `+6 B`） | 补齐后计入 |
| Wave 1 · `combat.ts:1824`（纯自益 0 段架势 2 拍化） | `#1152` 误称「字节不增」 | **`+36 ~ +43 B`** | `hasEnemyEff` 判定 + 2/3 拍条件分支与数组拼接 |
| Wave 1 · `combat.ts:2518`（吸气消费 `partial` + 撞顶） | 未计入 `#1148` `-38 B` 底座 | **`+43 ~ +44 B`** | `partial` + `ih?.[0]` / `ih?.[1]` 4 路分支 |
| Wave 2 · `gameStore.ts` + `PureTextStatusHeader.tsx` | 沿用 Proposal v1.0 旧值 | **`+49 ~ +64 B`** | 删 `bar()` 省 `-117 B`，但 6 导出解析器 + `HP_CLS`/`FP_CLS` + 3 新 `data-testid` + `data-fade`（`+17 B`）净增 |
| Wave 2 · `PureTextOverlaySheet.tsx:253`（人物页 3 阶内伤） | 未计入 `#1148` `-38 B` 底座 | **`+20 ~ +25 B`** | 动态类 + `getInternalInjuryLabel` 调用 |
| Wave 2 · `tokens.css`（删 7 条规则，增 `.vs-m`/`.vs-n`/`:is(...)`/`data-fade`） | 沿用 Proposal v1.0 `-47 B` | **`-24 B`**（`4,388 -> 4,364 B`） | 新增 `:is(.tbk, .vs-r > span)[data-fade="true"]` 双向媒体查询回吃约 `20 B` |
| **端到端合计（`code_gzip9`）** | **声称 `-30 ~ -80 B`（`183,913 ~ 183,963 B`）** | **`+153 ~ +207 B`（`184,146 ~ 184,200 B`）** | **虽低于 `184,320 B`（180 KiB 门禁余 `120~174 B`），但直接击穿 Spec 自身 `<= 183,993 B` 硬红线！** |

- **根因诊断**：`#1148` 的 `-38 B` 基准仅仿真了 Proposal v1.0（纯去条前端改动），之后 Proposal v1.1 与 Spec v1.0 叠加了 Wave 1 引擎 3 项新增逻辑（合计 **`+110 ~ +118 B` gz9** 同样打进前端客户端包）以及前端 `data-fade`（JS `+17 B` + CSS `+20 B`）与 `PureTextOverlaySheet:253`（`+20 B`），但未重跑 `code_gzip9` 合并核算，导致 Spec 自身设定了按当前代码形态不可达的 `<= 183,993 B` 门禁。
- **修订要求（二选一，必须在 Spec v1.1 明确拍板锁死）**：
  - **路径 A（若坚持死守 `code_gzip9 <= 183,993 B` 只减不增铁律）**：须在 Spec 中明确预留 **`>= 180 B` gz9 等价减重方案**（且严格落在白名单文件内）：例如在 `gameStore.ts` / `PureTextStatusHeader.tsx` 合并重复解析调用（单函数返回 `[idx, text]` 替代 6 个分散导出函数）、精简冗余内部变量与 `data-testid` 重复前缀，并在白名单文件中同步做等价无行为变化的代码紧凑化（或在预算紧张时明确降级优先级：`data-fade` `-37 B` / `Overlay:253` `-20 B` / 0 段 2 拍 `-36 B`），确保 Wave 1+2 实测严格 `<= 183,993 B`；
  - **路径 B（若锁定完整保留全部用户已拍板特性且不做额外压榨）**：坦诚在 `LAW-115-05` 与 §四红线 1 中将 `v1.1.5` 门禁校准为 **`code_gzip9 <= 184,220 B < 184,320 B`**（书面说明 Wave 2 去条 CSS `-24 B` + Header `-117 B` 真实有效，净增量系 Wave 1 引擎 `P1-02`/`P1-04`/`DEC-115-06` 新增能力约 `+110 B` 与全端四维解析器所致，仍在 180 KiB 线上红线内留有 `>= 100 B` 安全余量）。

---

### P1 必改项（4 项）

#### `ENG-SPEC-P1-01`：`tokens.css` 拟用 `.vs-m > :last-child:first-child { margin-left: auto; }` 存在严重排版 Bug
- **Spec 位置**：[v115-design-spec.md#L197](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-design-spec.md#L197)（§3.4）。
- **一手代码实证**：按 §3.2 item 4（[v115-design-spec.md#L162-L165](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-design-spec.md#L162-L165)），战斗我方绝大多数回合为**有内力（`showFp = true`）且无内伤（`selfInBand = 0`）**（包括用户 `08:49` 实拍场景），此时 `.vs-m` 内**唯一子节点**是 `<span className="vs-fp" data-testid="combat-self-fp-text">`。该唯一子节点精确命中 `:last-child:first-child`！若实装 `.vs-m > :last-child:first-child { margin-left: auto; }`，**95% 常规战斗回合中 `内力 真气半耗` 会被推至右侧紧贴气血正下方，一旦负内伤又瞬间左跳归位**，直接违背 §3.2「绝不随内伤有无跳位」的核心契约。
- **精准改法**：删除 §3.4 中 `.vs-m > :last-child:first-child` 写法，统一锁死为 **`.vs-m > :not(.vs-fp) { margin-left: auto; }`**（或给内伤节点独占 `.vs-in { margin-left: auto; }`），确保 `.vs-fp` 恒定左对齐、仅内伤节点（含 `!showFp` 新手我方与敌方）恒定右对齐锁死于气血正下方。

#### `ENG-SPEC-P1-02`：引擎遗漏第二处低血危急红印源头 [combat.ts#L2252](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2252)（`emitPoison` 毒发回合）
- **Spec 位置**：[v115-design-spec.md#L103-L109](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-design-spec.md#L103-L109)（§2.3 item 1）。
- **一手代码实证**：全仓检索 `packages/engine/src/**` 发现玩家低血红印共有**两处**而非一处：
  1. [combat.ts#L1514-L1516](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1514-L1516)（`emitStrikeTurn`，Spec 已覆盖）；
  2. [combat.ts#L2250-L2253](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2250-L2253)（`emitPoison`，Spec 遗漏）：
     ```ts
     appendStamps(spans, [
       st('毒发', 'danger'),
       ...(hpAfter > 0 && nextT >= 8 ? [st(isEnemyTarget ? '敌垂危' : '命悬一线', 'danger')] : []),
     ]);
     ```
  若漏改 `L2252`，玩家因中毒跌入 `10~19%`（`nextT === 8`）时，顶栏显示 `伤重垂危`，战报毒发块仍盖 `[命悬一线]`，导致 `P1-02` 修复不完整。
- **精准改法**：§2.3 item 1 明确同步更新 `combat.ts:1515` 与 `combat.ts:2252`（抽取局部辅助函数 `const critStamp = (isEnemyTarget: boolean, tier: number) => isEnemyTarget ? '敌垂危' : tier >= 9 ? '命悬一线' : '己垂危';`，同时还能省约 `9 B` gz9），并在 `v115-puretext-status-and-beats.test.ts` 补齐毒发 `10~19% -> 己垂危` / `<10% -> 命悬一线` 双档校验（经核对既有测试 [v114-pure-prose-and-harmony.test.ts#L754](file:///D:/projects/wuxia-mud/packages/engine/tests/v114-pure-prose-and-harmony.test.ts#L754) 与 [apps/cli-runner/tests/v114-renderer-stamps.test.ts#L52](file:///D:/projects/wuxia-mud/apps/cli-runner/tests/v114-renderer-stamps.test.ts#L52) 均不受破坏）。

#### `ENG-SPEC-P1-03`：复用已废弃类名 `.vs-hp` 撞破两处既有回归守卫（`v114:55` 与 `v108:247`）
- **Spec 位置**：[v115-design-spec.md#L157](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-design-spec.md#L157)（§3.2）、[v115-design-spec.md#L196](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-design-spec.md#L196)（§3.4）、[v115-design-spec.md#L209,L213](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-design-spec.md#L209)（§3.5）。
- **一手代码实证**：
  - [v114-pure-prose-ui-and-harmony.test.tsx#L55](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v114-pure-prose-ui-and-harmony.test.tsx#L55)：`expect(css).not.toMatch(/\.vs-hp\b/);`（`MEMO-01` 死规则清除永久守卫）；
  - [v108-prominent-wuxia-guide.test.tsx#L247](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v108-prominent-wuxia-guide.test.tsx#L247)：`expect(selfCard.querySelector('.vs-hp')).toBeNull();`；
  Spec §3.2 将 `'vs-hp'` 同时用于 `HP_CLS[2]`（`轻伤在身`）与 `FP_CLS[3]`（`真气半耗`），既在语义上错把内力类叫成 `.vs-hp`，又在 §3.5 漏列上述两处断言，实装后必红。
- **精准改法**：将 `.vs-hp` 更名为 **`.vs-n`**（主墨中性态 `{ color: var(--ink); font-weight: 600; }`），彻底避开与 `MEMO-01` 遗留守卫 `v114:55` 及 `v108:247` 冲突。

#### `ENG-SPEC-P1-04`：10 份必迁测试清单中 3 份存在事实错误、漏列必红行或边界值四舍五入陷阱
- **Spec 位置**：[v115-design-spec.md#L209-L216](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-design-spec.md#L209-L216)（§3.5 表第 2、3、6 行）。
- **全仓 59 份测试拉网结论**：**文件清单无遗漏**（除 Spec 已列的 10 份测试外，其余 49 份测试经逐一 grep 与源码复核确认 0 破坏），但已列出的以下 3 份测试迁移契约存在必须修正的细节错误：
  1. **第 3 行 [controls-and-combat.test.tsx#L167,L199-L241](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/controls-and-combat.test.tsx#L167)（事实错误）**：Spec 写「Beat 1/2 保持满态 **`毫发无伤`**」。但实查 `L167` 使用的是 **`loadAnpingDemoRegistry()`**（`combat_prose === undefined`），`getExternalInjuryShort(85, 85, demoReg)` 读取冻结 `realms.yaml:62` `气息匀长，毫发无伤`，返回 **`气息匀长`** 而非 `毫发无伤`！按 Spec 实装必挂。应修正为：`wordBefore = getExternalInjuryShort(hpBeforeAttack, 85, reg)`（`anping-demo` 下为 `气息匀长`），Beat 1/2 保持 `wordBefore`，Beat 3 切换为 `wordAfter`（且 `wordAfter !== wordBefore`，`85 -> <=84` 必跨 `tier 0 -> >=1`）。
  2. **第 6 行 [v108-prominent-wuxia-guide.test.tsx#L243-L303](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v108-prominent-wuxia-guide.test.tsx#L243-L303)（漏列 4 处必红断言）**：Spec 漏写了 `L243`（`selfCard` `toContain('气血')`）、`L244`（`toContain('内力 · ')`，新版改为 `'内力 '` 无中点）、`L256`（`enemyCard` `toContain('气血')`）以及 `L302`（`selfBadges` `toContain('内伤')`，内伤已移出 `combat-self-status-badges` 至 `combat-self-internal-injury`）！须全部补齐进迁移要点。
  3. **第 2 行 [v114-pure-prose-ui-and-harmony.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v114-pure-prose-ui-and-harmony.test.tsx)（漏列 `L72` + 两处测试夹具阈值陷阱）**：
     - 显式补列 `L72`（旧正则 `\[data-theme="terminal"\]\s+\.i-ct\s+\.span-accent` 将因扩选 `:is(.i-ct, .vs-r, .vs-m, .hpc)` 失败）；
     - **`L222-L223` 夹具四舍五入陷阱**：该用例 `dFull = 350`，现网 `Math.round(350 * 0.55) = 193`，代入整数判定 `193 * 100 >= 350 * 55`（`19300 >= 19250`）落在 **`inBand = 2`（`内伤颇重`）而非 `inBand = 3`（`内伤沉重`）**；且 `hp = Math.round(350 * 0.24)` 为 `24%`（`身负重伤`），不再进 `<20%` `.hcb`。必须明确调整夹具为 `< 55%`（如 `0.50`）与 `< 20%`（如 `0.15`）；
     - **`L311` 探索危急夹具陷阱**：现网 `0.25`（`25%`）不再触发 `<20%` `.hcb`，须调低至 `< 20%`（如 `0.15`）。

---

### P2 精确度与边界加固建议（3 项）

1. **`ENG-SPEC-P2-01`（修正 CLI `renderer.ts`「比特级不变」的不实表述）**：
   - 位置：[v115-design-spec.md#L121](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-design-spec.md#L121) 与 [v115-control-ledger.md#L91](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-control-ledger.md#L91)。
   - 实证：[apps/cli-runner/src/renderer.ts#L49-L56](file:///D:/projects/wuxia-mud/apps/cli-runner/src/renderer.ts#L49-L56) 遍历 `block.beats` 逐拍输出 `〔${BEAT_LABELS[beat.beatKind]}〕${text}`。14 招纯自益 0 段架势技压为 2 拍后，`block.spans`、`recentLog` 与移动端终态 DOM 确为比特级等价，但 CLI `renderer.ts` 输出由 3 行（`〔起势〕`/`〔拆招〕`/`〔态势〕`）变为 2 行（`〔起势〕`/`〔态势〕<起手句>\n<气机护身 ...>`）。因现有 4 份 CLI 测试未施放 0 段架势技故无测试破坏，但 Spec 不应宣称 CLI `renderer.ts` 比特级不变，应如实标注为「`block.spans`、`recentLog` 与移动端终态文本比特级不变；CLI 终端由 3 拍标签合并为 `〔起势〕`/`〔态势〕` 2 拍，0 CLI 单测回归」。
2. **`ENG-SPEC-P2-02`（`combat.ts:2518` 1 点外伤 `partial` 边界保护）**：
   - 位置：[v115-design-spec.md#L123-L133](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-design-spec.md#L123-L133)，对照 [formulas.ts#L276-L285](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts#L276-L285)。
   - 实证：当 `missingHp === 1` 且 `fp === 1 < fullCost (3)` 时，`computeInhaleOutcome` 返回 `[1, 1, true]`，即 `partial === true` 且 `p.hp` 已实际回满至 `p.maxhp`。将分支条件由 `partial` 收紧为 **`partial && p.hp < p.maxhp`**，可避免外伤已回满时仍报「仅略缓伤势」。
3. **`ENG-SPEC-P2-03`（`v114-pure-prose-and-harmony.test.ts:1110` 擦伤跨档稳健性 + 探索顶栏阶 2 字重）**：
   - 位置：[v115-design-spec.md#L140](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-design-spec.md#L140)、[v115-design-spec.md#L40](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-design-spec.md#L40)。
   - 实证：[v114-pure-prose-and-harmony.test.ts#L1095-L1110](file:///D:/projects/wuxia-mud/packages/engine/tests/v114-pure-prose-and-harmony.test.ts#L1095-L1110) 起始血量为 `14%`（`tier 8`），重架削血后若未跨 `10%` 盖 `己垂危`，若偶发跨过 `10%` 则盖 `命悬一线`，建议测试按 `computeInjuryTierIndex(st.player.hp, st.player.fullHp) >= 9 ? '命悬一线' : '己垂危'` 断言防脆性；另探索顶栏阶 2（`60~79%` `轻伤在身`）应直接挂 `hp-num`（保持 `700` 字重，对齐 §1.2 A 表），而非叠挂 `600` 字重的 `.vs-n`。

---

## 三、分维度核验通过项确认（已验证无需改动）

| 核验维度 | 核验要点 | 一手代码 / 产物结论 | 状态 |
| :--- | :--- | :--- | :---: |
| **Schema & YAML** | `CombatProseBankDef` 14 键（`ft` 6 项 + 可选 `hp` 8 / `in` 4 / `ih` 2）+ `strict()` + `CombatProsePlainTextSchema` | `cli.ts:587` 与 `schemas.ts:1404,1427` 保持 `combat_prose` 可选；`anping_demo` 不含 `patches.yaml` -> `anping-demo.bundle.json` SHA-256 `BBE50409...` 数学保证 `0` diff；`vite.config.ts:88-99` 虚拟模块彻底隔离 `schemas.ts` -> `zod_leaks = 0`；全部新词 `0` 数字 / `0` Emoji / `0` 禁词 / `0` 术语违禁（`v1010` 守卫全通过） | **PASS** |
| **引擎 PRNG 与 0 段分流** | `combat.ts:1515, 1824, 2252, 2518` 0 PRNG 漂移、全 15 招 0 段架势分流 | 核对全仓 `content/**/*.yaml` 全部 `15` 招 `hits: 0` 武学：14 招纯自益（2 拍）+ 1 招 `act_xuanying_miyan` 敌向减益（3 拍），无 `target_stun_rounds > 0` 或 `self_hp_cost_pct > 0` 遗漏；3 处（补齐 4 处）均不增减 `nextInt` 调用，`786/0/0` 平衡 0 漂移 | **PASS**（补 `P1-02`/`P2-01`/`P2-02` 后） |
| **防闪词与全端边界** | `getExternalInjuryShort` 优先查 `combat_prose?.hp`、`hp <= 0` 短路、`anping-demo` `DEFAULT_FP_TIERS` 降级 | 核对 [gameStore.ts#L312-L323,L1215](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L312-L323) 与 [PureTextStatusHeader.tsx#L260](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L260)：`combat_prose?.hp` 优先短路彻底根治播放期双源头闪回旧词；`hp < fullHp` 恒满足 `floor(hp*100/fullHp) <= 99`，绝不误入 `scaleIdx=0`；`anping-demo` 下 `DEFAULT_FP_TIERS[idx > 1 ? idx - 1 : idx]` 兼容 `v114:420`（`40/100 -> 内息半耗`）且 `0` 新中文兜底串 | **PASS** |
| **古屏选择器与零条清除** | 删 3 处 `bar()` + 删 7 条 CSS + `[data-theme="terminal"] :is(.i-ct, .vs-r, .vs-m, .hpc) .span-accent` | 核对 [tokens.css#L128-L135,L195-L206](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L128-L135)：`.vs-sts` 与 `.rb`/`.vs-m` 为同级兄弟而非后代，`:is(.i-ct, .vs-r, .vs-m, .hpc) .span-accent` 权重 `(0,3,0)` 绝不误伤 `.vs-sts > span` 胶囊实线边框；全仓无其他进度条 | **PASS**（补 `P1-01`/`P1-03` 后） |
| **全仓 59 份测试覆盖** | `ft` 5->6、`beats.length` 3->2、探索顶栏去 `[危急]` 与 `[内伤]`、删 `.vs-bar` | 扫描全仓 59 份测试确认受影响集合恰好为 Spec 所列 10 份（Schema 1 + 引擎 1 + 前端 8），其余 49 份（含 CLI 4 份、`v020`/`v100`/`v101`/`v102`/`v103`/`v104`/`v105`/`v107`/`v111`/`v112` 等）0 回归 | **PASS**（补 `P1-04` 后） |

---

## 四、给 PM / Coordinator 的最小修订清单（收口即可 1 轮转 `PASS`）

1. **解决 `ENG-SPEC-P0-01`（包体红线自洽）**：在 Spec v1.1 与 `v115-control-ledger.md` 明确选定路径 A（锁定白名单内 `>= 180 B` gz9 等价减重设计，死守 `<= 183,993 B`）或路径 B（透明校准为 `<= 184,220 B < 184,320 B`），并修正 `#1152`/`DEC-115-06` 对 0 段 2 拍「字节不增」的表述。
2. **修复 `ENG-SPEC-P1-01` & `ENG-SPEC-P1-03`（CSS 两处硬坑）**：将 §3.4 `.vs-m > :last-child:first-child` 改为 `.vs-m > :not(.vs-fp) { margin-left: auto; }`；将 `.vs-hp` 改名为 `.vs-n`。
3. **补齐 `ENG-SPEC-P1-02`（毒发低血印章）**：§2.3 item 1 同步纳入 `combat.ts:2252`（共享 `critStamp` 辅助函数）及 `v115` 毒发单测。
4. **勘误 `ENG-SPEC-P1-04`（3 份测试迁移精确化）**：修正 `controls-and-combat.test.tsx` `anping-demo` 满态词为 `气息匀长`（非 `毫发无伤`）；补全 `v108` `L243/244/256/302` 迁移项；补全 `v114` `L72` 与 `L222-223`/`L311` 夹具阈值调整；并顺手收口 `P2-01..03`。

---

## 五、R2 复审验证与终签（Spec v1.1，`#1157`）

- **复审对象**：[v115-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-design-spec.md)（Spec v1.1）与 [v115-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-control-ledger.md)
- **逐项闭环核实**：
  - `ENG-SPEC-P0-01`：**CLOSED** — [v115-design-spec.md#L12,L226-L246](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-design-spec.md#L12) 与台账已透明纳入 Wave 1/2 真实 `gzip(9)` 账本，硬门禁锁死 `code_gzip9 <= 184,120 B < 184,320 B`（恒留 `>= +200 B` 距 180 KiB 余量，白名单等价瘦身冲刺 `<= 183,993 B`），并如实入账 0 段 2 拍 `+36~43 B`。
  - `ENG-SPEC-P1-01`：**CLOSED** — [v115-design-spec.md#L200](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-design-spec.md#L200) 已彻底移除 `:last-child:first-child` 残留，全量锁死 `.vs-m > :not(.vs-fp) { margin-left: auto; }`。
  - `ENG-SPEC-P1-02`：**CLOSED** — [v115-design-spec.md#L102-L112,L143](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-design-spec.md#L102-L112) 已同步纳入 `combat.ts:1515` 与 `combat.ts:2252`（`emitPoison`）共享 `critStamp(isEnemyTarget, tier)` 并补毒发双档单测。
  - `ENG-SPEC-P1-03`：**CLOSED** — [v115-design-spec.md#L40,L159-L160,L198,L211,L215](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-design-spec.md#L40) 已全量将 `.vs-hp` 改名 `.vs-n`，零冲突保留 `v114:55` 与 `v108:247` 回归守卫。
  - `ENG-SPEC-P1-04`：**CLOSED** — [v115-design-spec.md#L211-L215](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-design-spec.md#L211-L215) 已准确勘误 `controls-and-combat.test.tsx:167`（`anping-demo` `气息匀长`）、补齐 `v108` `L243/244/256/302` 与 `v114` `L72`/`L222-223`（`0.50`/`0.15`）/`L311`（`0.15`）夹具阈值。
  - `ENG-SPEC-P2-01..03`：**CLOSED** — CLI 2 拍口径（`L122`）、`combat.ts:2518` `partial && p.hp < p.maxhp`（`L129`）、`v114:1110` 终态 tier 断言（`L140`）与探索阶 2 直用 `hp-num` 700 字重（`L40,L173`）全部准确落盘。

### R2 最终签字：**`SPEC-SIGN-OFF: PASS (P0=0, P1=0)`**

Spec v1.1 工程架构、Schema、PRNG、包体门禁与全仓 59 测迁移契约已全部闭环自洽，准予立即切分支启动 Wave 1 / Wave 2 / Wave 3 实施。

