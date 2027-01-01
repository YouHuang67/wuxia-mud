# `wuxia-mud` `v1.0.11` 需求规格与全波次验收总控文档

- **正式发版号**：`v1.1.0`（按十进制进位，详见 `#851`；内测阶段任务/分支沿用 `v1.0.11` / `feat/v1.0.11-ui-combat-learn-fixes`）
- **文档角色**：`v1.0.11` 唯一需求与验收规格基线（交 Wave 1 `engine-v1011-dev` 对齐验收、Wave 2 `ui-v1011-dev` 直接落地，以及 `cr-domain-v2` / `cr-engineering-v2` / `pm-v1011-director` 逐条核验）
- **依据来源**：三路只读核查（`#841` 学武/批处理链路、`#842` 全局移动端 UI/状态机、`#843` 战斗全链路人物信息）、Wave 1 任务简报（`#846`）、实机截图视觉语法审计（`#848`）、工程基线 `docs/DEVELOPMENT.md` 与一手源码/单测契约核验。

---

## 一、版本基线、工程红线与波次分工

### 1.1 上线基线（`v1.0.10` 实测值）
- 单元测试：`47 / 47` 文件，`268 / 268` 用例全绿
- 数值平衡：`610 / 610` 场确定性模拟（`draws = 0`, `anomalies = 0`）
- 代码包体（`code_gzip9`）：`184,162 B / 184,320 B`（`180 KiB` 硬上限，余量 `+158 B`）
- 世界数据包体（`world_gzip9`）：`104,902 B / 262,144 B`（`256 KiB` 硬上限，余量 `+157,242 B`）

### 1.2 不可违背的工程红线
1. **绝对零图形与零 Emoji**：全仓禁止 `<svg>`、`<canvas>`、`<img>`、图标字体、任何 Emoji/杂项符号（`U+1F000..U+1FAFF` / `U+2600..U+27BF`），`check:zero-graphics` 必须 `0 violations`。
2. **`SaveEnvelope v1` / `WXM1` 100% 向后兼容**：本次 `v1.0.11` **零存档 Schema 变更**；「连续切磋 / 连磋」为纯 `gameStore` 内存运行态，绝不写入存档或改变 `createNewGame()` 初始快照。
3. **`code_gzip9 < 184,320 B` 硬顶**：合并 Wave 1 + Wave 2 后，`dist-pwa` 与 `dist-cap` 均须通过 `check:pwa-artifacts -- --all`（`code_gzip9 < 184,320 B`、`sw_sri = 6/6`、`zod_leaks = 0`），严禁魔改 `vite.config.ts`。
4. **跨包类名与公共 `data-testid` 保护**：严禁缩写 `.span-*` 跨包语义样式类名（`.span-emphasis` / `.span-accent` / `.span-damage` / `.span-heal` / `.span-warning` 等）或擅改既有公共 `data-testid`。
5. **冻结基线与洁净仓**：`content/packs/anping_demo/**`、`packages/content-schema/dist/anping-demo.bundle.json`、`pnpm-lock.yaml` 保持 `0` 改动；全仓 UTF-8（无 BOM）+ LF；严禁向 Git 提交任何 PNG 截图或临时产物；严禁引入 `v1.0.10` 内功术语守卫禁词。

### 1.3 波次文件白名单
| 波次 | 责任人 | 允许修改范围 | 禁止触碰 |
| --- | --- | --- | --- |
| Wave 1（进行中） | `engine-v1011-dev` | `packages/engine/src/**`、`packages/engine/tests/**` | `apps/**`、`content/**`、`packages/content-schema/**`、`package.json`、`pnpm-lock.yaml` |
| Wave 2（待启动） | `ui-v1011-dev` | `apps/mobile-web/src/**`、`apps/mobile-web/tests/**` | `packages/**`、`content/**`、`package.json`、`pnpm-lock.yaml` |
| PM / CR | `pm-v1011-director` / `cr-domain-v2` / `cr-engineering-v2` | 仅 `docs/reviews/v1.0.11/*.md` | 全部业务源码与测试 |

---

## 二、支柱 1：引擎真「学满/升1级/打坐修内/研读秘籍」与战斗数据精度（Wave 1 验收规格）

### 2.1 真批量修习与消除人工假停（源自 `#841` P0-2 / P1-1 / P1-2）
| 编号 | 需求项 | 精确实现与验收口径 | 涉及文件 |
| --- | --- | --- | --- |
| `P1-01` | 按级外提热循环 | 将门控检查、`derivePlayerStats`、`accumulateCultivationTime`、`syncPlayerDerivedCaps` 提到**每升 1 级外层**，内层仅执行零分配 `nextInt` 整数累加循环；与原逐 tick 执行保持 **100% PRNG 确定性一致**，Lv `0->255` 耗时 `< 20ms`。 | `packages/engine/src/cultivation.ts`, `batch.ts` |
| `P1-02` | `1_500_000` 保险丝与解除 `5,000 / 20,000` 人工截断 | `MAX_BATCH_TICKS` / `MAX_STUDY_TICKS` 及 `stepBatch` 默认上限统一提升至 `1_500_000`（覆盖最极端 `int=10` `0->255` 的 ~1.01M ticks 且防死循环）。调用方未传 `maxSteps` 时，Lv `0->60`、`100->180`、`240->245`（含 `int=15`）点一次「学满」或「升1级」必须真实升满/升足 1 级，绝不再出现 `+0 级` 或仅升数级。 | `cultivation.ts`, `batch.ts` |
| `P1-03` | 打坐修内一次修满 `fullFp` | `meditate_fp` 解析循环放开 `50,000` 虚拟 tick 截断，按真实 `+1 maxfp` 迭代直达 `fullFp`（实测 `fullFp = 4550 / 8560` 均一次修满且耗时 `< 1ms`）。 | `batch.ts` |
| `P1-04` | 引擎直出 `STUDY_MANUAL` `mode` | `STUDY_MANUAL` 指令支持可选 `mode?: 'one_step' | 'until_stop'`（完全兼容旧 `maxSteps` 参数），复用同一按级热循环，彻底消除前端逐 tick `cloneState` 慢循环（供 Wave 2 删除 `gameStore.studyManualBatch`）。 | `protocol-types.ts`, `cultivation.ts`, `engine.ts` |
| `P1-05` | 杜绝静默撞上限停机 | `batch.ts` 中若 `until_stop` 真实触发安全上限（`executedSteps >= effectiveMaxSteps`），强制写入清晰 `stopNotice`（如 `已达单次操作上限，可再点继续`），严禁 `stopNotice = null` 静默假报完成。 | `batch.ts` |

### 2.2 战斗数据精度与 Wave 2 支撑接口（源自 `#843` / `#842` / `#841`）
| 编号 | 需求项 | 精确实现与验收口径 | 涉及文件 |
| --- | --- | --- | --- |
| `P1-06` | `buildEnergyPlusCycle` 不错显 `加力0` | 当 `0 < currentValue <= safeMax` 且不在 4 档 `uniqueSteps` 中时，用 `currentValue` 替换最接近的非零档位（保留 `0` 在 index 0，总长 `<= 4`），防止加力按钮脱离档位后错显 `加力0` 却仍扣内力。 | `packages/engine/src/queries.ts` |
| `P1-07` | 首合敌先手状态/冷却精确回合 | `handleEnemyTurnInPlace` 增加可选参 `isFirstStrike = false`，`startCombatInPlace` 首合敌先手传入 `true`；为 `true` 时状态不加 `extraRound`（走 `player_free_turn` 时序）、`enemyCooldowns` 不 `+1`，消除战报 `3合` vs 顶栏/实效 `4合` 错配。 | `packages/engine/src/combat.ts` |
| `P1-08` | 敌自损气血绝招入战报 | 敌方 `self_hp_cost_pct` 按 `actual = Math.min(Math.max(0, c.enemyHp - 1), hpCost)` 扣血并拼入 `metaParts`（`敌自损气血 ${actual}`），顶栏与战报完全对账。 | `packages/engine/src/combat.ts` |
| `P1-09` | 战中回内药尾注精确化 | 服药战报按 `recoveryNotes` 实际恢复项动态拼接 `现血`（带内伤时补 `，满${fullHp}`）与/或 `现内`，修复 `凝气散` 等回内药尾部错印气血的问题。 | `packages/engine/src/combat.ts` |
| `P1-10` | 自动战斗重内伤危急阈值对齐 `fullHp` | `chooseBestCombatDecision` 中 `hpRatio` 统一为 `Math.min(p.hp / Math.max(1, p.maxhp), p.hp / Math.max(1, d.fullHp))`，与战斗顶栏 `<= 30% fullHp` 危急红标严格对齐，防重内伤托管送死。 | `packages/engine/src/auto.ts` |
| `P1-11` | 敌多段绝招全招架文案与 UI 支撑接口 | (a) `combat.ts` 补 `landedCount === 0 && parryCount > 0` 全招架清晰文案（杜绝 `连中 0/3 招`）并补内伤 `，满${fullHp}`；(b) `selectRestMenuPreview(state, reg, liveOverrides?)` 接入 `liveOverrides` 同步 `fullFp`；(c) `buildNpcShopVM` 补充 `canBuyFive: boolean`（同时校验 5 件银两与背包/堆叠容量）。 | `combat.ts`, `queries.ts`, `protocol-types.ts` |

### 2.3 Wave 1 必过单测要求
- 新增 `packages/engine/tests/v1011-batch-and-combat-accuracy.test.ts`，覆盖 `P1-01` 至 `P1-11` 全部正反边界与性能耗时断言；
- 全量跑通 `typecheck`、`lint`、`-r test`、`content:balance-check`（`610` 场 0 异常）、`v1010-force-terminology-guard.test.ts`、`check:cleanroom`、`check:zero-graphics`、`build:pwa`、`build:cap`、`check:pwa-artifacts -- --all`（`code_gzip9 < 184,320 B`）。

---

## 三、支柱 2：学武防乱跳与全局交互稳态（Wave 2 执行规格）

Wave 2（`ui-v1011-dev`）必须逐条落实以下 10 项交互根治，并严格遵守单测兼容边界：

| 编号 | 需求项 | 精确实现规格 | 既有单测兼容与防踩坑提示 |
| --- | --- | --- | --- |
| `P2-01` | NPC 学武固定单列零跳位 + 提示下移 + 去硬编码上限 | `ContextQuickTextRow.tsx` 学武区：(1) 弃用 `rw()` + `.npc-sk` 变宽药丸，复用 `.rs-ls` + `.rcr`（`tokens.css:221-225`）单列等高按钮行（宽恒 100%、高恒 44px），同步删除 `tokens.css:238` `.npc-sk`；(2) 左 `.rs-tt` 显 `sk.canLearn ? '学 · ' + sk.skillName + ' ' + sk.currentLevel + '/' + sk.maxLevel : sk.skillName + ' ' + sk.currentLevel + '/' + sk.maxLevel`（单列 100% 满宽，增减 `学 · ` 零换行零位移），右 `.rs-mt` 显 `sk.canLearn ? ((sk.tuitionGoldCost ?? 0) > 0 ? fcn(sk.tuitionGoldCost) + '两' : '可学') : formatShortLearnBlockTag(sk)`；(3) 固定表头两行（上行标题 `向师父学武` + `seg(学满\|升1级)` 同行不折行；下行单行 `nsh` 资源条 `data-testid="npc-learn-pot-line"`）；(4) 将 `npc-learn-cap-hint`、`npc-learn-exp-banner`、`npc-learn-zero-pot-hint`、`condFootnotes` 全部移至 `.rs-ls` 列表**下方**，彻底消除按钮上方动态顶推；(5) NPC 学武、武学页请教/自练/耗潜能练、休整打坐全部去掉硬编码 `maxSteps: 5000 / 20000 / 50000`，由引擎默认 `1_500_000` 接管。 | `v101:96`、`v102:204` 断言 `learn-skill-basic_sword` 含 `学 · 基本剑法 X/`；`v102:189,200` 与 `v103:88,273` 断言 `npc-learn-pot-line` 含 `实战经验` / `潜能` / `银两` / `已学 12/N 门`；上述写法 100% 兼容。 |
| `P2-02` | 删 `studyManualBatch` 慢循环，改走引擎直出 `STUDY_MANUAL` | 删除 `gameStore.ts:1114-1155` 的 `studyManualBatch` 方法与接口定义；`PureTextOverlaySheet.tsx:514` 研读秘籍直接调用 `send({ type: 'STUDY_MANUAL', itemId: m.itemId, ...(m.skillId ? { skillId: m.skillId } : {}), mode: s.batchGranularity === 'one_step' ? 'one_step' : 'until_stop' })`（`STUDY_MANUAL` 已在 `FORCE_FLUSH_COMMANDS`，自动完成挂机结算、舞台写入、`overlayFeedback` 与落盘存档）。 | 同步清理 `apps/mobile-web/tests/update-check.test.tsx:431` mock 中的 `studyManualBatch`。 |
| `P2-03` | `.osh` 切页重置 `scrollTop` + 清 `localNotice` + 吸顶稳定反馈头 + 门派卡片稳态 | `PureTextOverlaySheet.tsx` + `tokens.css`：(1) `<section className="osh">` 挂 `oshRef`，`useEffect(..., [tab])` 切页时重置 `oshRef.current.scrollTop = 0`、`setPendingConfirm(null)`、`setLocalNotice(null)`、`setExportedCode(null)`、`setShowImportPanel(false)`；(2) `send` 包装器发指令前清空 `setLocalNotice(null)`，防止存档页旧提示永久遮蔽武学/行囊反馈；(3) `.shh` + `overlay-feedback-banner` 包入吸顶头容器（`position: sticky; top: 0; z-index: 2; background: var(--bg)`，调整 `.osh` 顶内边距避免吸顶缝隙），`overlay-feedback-banner` 采用单行截断 `nsh`（`min-height` 固定或单行不折行），任意滚动深度点击反馈立即可见且不上下推跳列表；(4) 武学页门派卡片操作区设 `min-height: 44px` 防按钮切换阻断提示时卡片塌陷。 | 保持 `data-testid="overlay-feedback-banner"` 仅在有反馈且 `tab !== 'replay' && tab !== 'ending'` 时存在（兼容 `cr-round1:637`、`v103:172`）。 |
| `P2-04` | `TwoStepConfirmPrompt` 首排安全项不误锁 400ms | `TwoStepConfirmPrompt.tsx:139-145`：在 `mode === 'spans'` 首排按钮中，仅高危首步触发钮（`isDanger === true`，如 `痛下杀手`）保留 `400ms` 防连点锁（`isDanger && locked`）；所有普通安全项（`!isDanger`，如 `饶他一命`、常规安全对话分支）设为 `ad: false` 且 `0ms` 立即响应！Step 2 红色确认钮（`cf-ok`，含 `direct` 模式）继续保留 `400ms` 锁、取消钮（`ccb`）保持 `0ms`。 | **关键兼容守卫**：`controls-and-combat.test.tsx:46-76` 与 `cr-round1-regressions.test.tsx:398-418` 显式断言 `痛下杀手` (`trigger-danger`) 需经双 400ms 锁；仅放行安全项 (`!isDanger`) 既消除误锁又 100% 通过双 400ms 防误杀回归。 |
| `P2-05` | 休整抽屉不强收 + 接入 `liveOverrides` | `ContextQuickTextRow.tsx`：(1) `selectRestMenuPreview(state, registry, liveOverrides)` 传入 `liveOverrides`（实时同步 `fullFp`）；(2) 删除 `:791` 点击 `一键恢复 / 打坐修内 / 客栈休息` 时的 `closeDrawer()`，使抽屉内 `气血 · 内力 · 潜能` 与下方 `加力` 就地刷新，不再打断「打坐修内 -> 调加力」连续流。 | `v011`/`v102`/`v108` 仅测点 `收起` 或点 `指南` 关闭休整抽屉，不强制动作后自动收起，100% 兼容。 |
| `P2-06` | 当铺 `全当` 置 `当1` 左 | `ContextQuickTextRow.tsx:697-708`：当铺行右侧操作按钮顺序改为 `[全当, 当1]`（`全当` 居左、`当1` 恒贴右缘），数量 `2 -> 1` 卸载 `全当` 时 `当1` 零位移。 | 保持 `shop-sell-${it.itemId}` 与 `shop-sell-all-${it.itemId}` testId 及文案不变。 |
| `P2-07` | 商店 `×5` 原位灰显不卸载 | `ContextQuickTextRow.tsx:670-673`：对所有 `it.stackable` 商品始终保留 `×5` 按钮占位，当 `!it.canBuyFive`（消费 Wave 1 `buildNpcShopVM` 的 `canBuyFive`，同步覆盖银两与 5 件背包容量）时原位 `disabled` 灰显并设 `title` 提示，彻底防止银两跌破 `5×` 时 `买` 按钮右移误触。 | 保持 `shop-buy-${it.itemId}` 与 `shop-buy5-${it.itemId}` testId 不变。 |
| `P2-08` | 战中禁用 `吸气` / `逃跑` 改 `aria-disabled` 点即提示 + 终拍播放一致 | `ContextQuickTextRow.tsx`：(1) `:229` `combat-flee-btn` 与 `:357` `combat-inhale-btn` 将 `d:` 改为 `ad:`（`aria-disabled="true"`），复用 `gameStore.ts:946-951` `!res.accepted -> COMBAT_INLINE_NOTICE_KEY` 零存档写入内联提示链路，触屏一点即明示原因；(2) `deck.phase === 'post_combat_choice' && isPlayingBeats` 时复用 `combat-finishing-deck`（播放中提示 + `跳过动画`）；(3) `:241` 切磋说明 `收手回满` 改为 `收手复原`。 | 已核查全仓单测无对 `combat-inhale-btn` / `combat-flee-btn` 的 `.toBeDisabled()` 断言。 |
| `P2-09` | 手机返回键从「更多」子页先退回「更多」+ 未配招轻提示卡 | (1) `App.tsx:83-88` `onEsc`：若 `!isCombatDisplayActive && s.activeOverlay && SUB_TABS_UNDER_MORE.has(s.activeOverlay)` 先执行 `s.setActiveOverlay('more')` 返回 `true`；`AppViewportShell.tsx` 同步处理 `wuxiaOverlayLayer` 历史栈（通过 ref 区分 `popstate` 回调与 UI 按钮主动关闭最后一层浮层，消除下次物理返回键空耗）；(2) `PureTextOverlaySheet.tsx:400` 已学门派武功但全卸下时渲染无 `equipped-skill-slots` testId 的轻提示卡 `dv('soft-card ds', '未配门派招式，当前暂按基本功应敌')`。 | **关键兼容守卫**：`v012:528` 与 `v103:124` 显式断言此时 `queryByTestId('equipped-skill-slots')` 必须为 `null`，新轻提示卡**绝不能**带 `equipped-skill-slots` testId！ |
| `P2-10` | 武学页门派武功在师父在场时全分支直出 `请教` + 标题标签 `nowrap` 防劈字（`#861` 追加） | `PureTextOverlaySheet.tsx`：(1) 门派武功操作区统一为左右行 `rb(左侧自练或状态区, sk.teacherHint?.canLearnNow ? renderLearnBtn(sk) : null)`——只要师父在场可授（`sk.teacherHint?.canLearnNow`），门派武功全部 3 种分支（含 `hardBlockedReason`、`canPractice`、`!canPractice`）右侧一律直出可点 `请教` 按钮，兑现《玩法指南》「向师父请教不卡基本功」；当 `sk.hardBlockedReason` 且 `sk.allowPractice` 时左侧轻补前缀 `自练：${sk.hardBlockedReason}`；(2) 标题行类别标签与 `[已装配]` 均加 `nowrap`（`sn('ds nowrap', ...)` / `sn('span-heal ds nowrap', ' [已装配]')`），360px 绝不把 `[已装配]` 劈成两行。 | 完整保留 `已追平【基本剑法】（N级）` 子串，兼容 `v104-minimal-skills-and-combat-ux.test.tsx:93`；在 Wave 2 新单测补 1 条断言并在 `v110-5` 截图同屏验证。 |

---

## 四、支柱 3：战斗信息对称性与全端视觉语法统一（Wave 2 执行规格）

合并 `#843` 与 `#848` 视觉语法审计，彻底消除战斗顶栏「槽位不对称 / 疑似招式串台 / 术语暗号」：

| 编号 | 需求项 | 精确实现规格 | 涉及文件与旧单测同步点 |
| --- | --- | --- | --- |
| `P3-01` | `[我]` / `[敌]` 双卡首行彻底对称（删我方顶栏裸武功名） | `PureTextStatusHeader.tsx:201-221`：`[我]` 卡首行固定为 `[我]` + `你` + `${derived.realmTitle}`（**删除我方顶栏裸武功名**）；`[敌]` 卡首行固定为 `[敌]` + `${enemyName}` + `${enemyRealm}`。左右同位严格同维（身份标 + 名字 + 境界 + 伤势），既根治敌我撞名误读，又天然消除缴械后顶栏武功名过期问题（零额外 `resolveCombatEffectivePlayerProfile` 开销）。 | `PureTextStatusHeader.tsx`（保留 `我`/`你` 兼容 `v108:241-242`） |
| `P3-02` | `停手` 全端统一为 `定身` | 删除 `PureTextStatusHeader.tsx:71` 对 `定身` 的 `停手` 改写、移除 `STATUS_PRIORITY_TOKENS` 中的 `'停手'`、`parseStatusTokens` fallback 与 `ContextQuickTextRow.tsx:245` `collectCombatStatusItems` 统一传 `'定身'`；顶栏红药丸与说明状态区统一展示 **`定身 N合 · 无法出招`**。 | `PureTextStatusHeader.tsx`, `ContextQuickTextRow.tsx`；**须同步更新 3 处旧单测断言**：`cr-round1-regressions.test.tsx:482-493`、`v100-full-ux-and-features.test.tsx:387`、`v108-prominent-wuxia-guide.test.tsx:297` |
| `P3-03` | 绝招标签去暗号化 | `ContextQuickTextRow.tsx:106-110` `fmtSpCost`：`停${sp.selfStunRounds}` 改为 **`自定${sp.selfStunRounds}合`**，`免` 改为 **`免合`**（与 `combat_help` 说明抽屉完全同词）。 | `ContextQuickTextRow.tsx` |
| `P3-04` | 血条/内力百分比精确化（`679/680 -> 99%`、`5/0 -> 100%`） | `PureTextStatusHeader.tsx:148` `bar()`：(1) 未满不进位 `100%`：`cur >= full ? 100 : Math.min(99, Math.round((cur * 100) / full) || 1)`（确保 `679/680` 显 `99%`）；(2) 蓄气态 `full <= 0 && cur > 0` 时 `pv = 100`（确保 `内力 5/0` 显 `100%` 满条而非空条 `0%`）；(3) 双卡 `内伤(满X)` 数值均走 `formatCompactNumber`（`709` 保持 `709` 兼容 `v108:300`，`>= 10000` 紧凑不溢行）。 | `PureTextStatusHeader.tsx` |
| `P3-05` | `0` 血显 `已落败` + `injNode` 琥珀色对齐 `<= 60%` | `PureTextStatusHeader.tsx:134-138` `injNode()`：(1) `hp <= 0` 直接显示 **`已落败`**（不显示 `生机一线`）；(2) 色阶与血条同步：`<= 30%` 走 `span-damage ds`，`<= 60%` 走 `span-accent ds`，`> 60%` 走柔和灰 `ds`（消除绿血条配黄警报视觉打架）。 | `PureTextStatusHeader.tsx` |
| `P3-06` | `frameSnapshot` 不丢吸气/中毒快照 | `gameStore.ts:1009` 非多拍 `combat_turn` 项补传第 5 项快照：`: [[0, blk.id, blk, undefined, blk.frameSnapshot]]`，修复平衡模式吸气与回合末中毒扣血顶栏冻结。 | `gameStore.ts` |
| `P3-07` | 播放中 `combat_help` 读 `pFrame`、`pMeta` 缓存 `enemyRealm` | (1) `PresentedCombatMeta` 新增 `readonly enemyRealm: string`，在 `gameStore.ts:1003-1005` 开拍时按 `prevState.player` 计算并冻结，`PureTextStatusHeader.tsx:120` 在 `isPlayingBeats && pMeta` 时优先读 `pMeta.enemyRealm`，杜绝终拍播完前提前揭雾剧透；(2) `ContextQuickTextRow.tsx:245` `combat_help` 抽屉在 `isPlayingBeats && pFrame` 时「当前状态」改为基于 `pFrame.activeStatusLabels` 渲染（与顶栏完全同源）。 | `gameStore.ts`, `PureTextStatusHeader.tsx`, `ContextQuickTextRow.tsx` |
| `P3-08` | 创角页敏捷文案对齐引擎 | `CharacterCreateView.tsx:30` `'命中·先手'` 改为等长 4 字 **`'命中·脱战'`**（`0 B` 增量）。 | `CharacterCreateView.tsx` |
| `P3-09` | 武学页「学识」组标题名副其实 | `PureTextOverlaySheet.tsx:477` `'学识'` 改为 **`'学识与被动'`**。 | `PureTextOverlaySheet.tsx` |
| `P3-10` | 战报回放页兼容动态悬赏目标 | `PureTextOverlaySheet.tsx:185-186` 标题处 `registry.getNpc` 改为 `resolveCombatNpc(state, ...)`。 | `PureTextOverlaySheet.tsx` |
| `P3-11` | 中毒战报左彩边按 `damage` 区分敌我 | `TextBlockView.tsx:140` 判定 `└ ` 开头块时，若非 `└ 你` 且为毒发/非我方受击（`spans[0]?.kind !== 'damage'`，如敌毒发 `span-accent`）归入 `ct-s` 或中立，仅我方受损（`spans[0]?.kind === 'damage'`）及敌方招式块走红边 `ct-e`。 | `TextBlockView.tsx` |

---

## 五、支柱 4：新增核心交互——自动化「连续切磋 / 连磋」（Wave 2 执行规格）

### 5.1 第一性原理定位（与离线/在线挂机的本质区别）
- **100% 真实切磋闭环**：每场严格派发真实 `START_COMBAT { npcId, mode: 'spar' }`，并由既有零外挂自动战斗 AI（`chooseBestCombatDecision` + `COMBAT_AUTO_TURN`）真实逐回合交手。
- **100% 遵守引擎全部成长与约束**：实战经验、同步潜能（`0.45×`）、出招武功熟练度与实战突破、`180s` 同人招路渐熟衰减（`SPAR_FAMILIARITY_WINDOW_SEC`）、战前 `preSpar` 精确血内复原、以及首次切磋胜现任师父置位 `flag_grad_cur` 出师判据——全部由引擎原生结算。
- **零外挂、零引擎改写、零存档结构变更**：连磋队列为 `gameStore` 纯内存运行态，刷新、读档或切角色自动清空，不落盘、不修改 `SaveEnvelope v1` / `WXM1`。

### 5.2 运行态数据结构与 Store 接口（`gameStore.ts`）
```ts
export interface ContinuousSparRun {
  readonly npcId: string;
  readonly npcName: string;
  readonly target: number;              // 3 | 5 | 10 | 20
  readonly current: number;             // 当前进行或刚结束场次，1..target
  readonly done: number;                // 已结算完成场数，0..target
  readonly wins: number;                // spar_win 场数
  readonly losses: number;              // spar_loss 场数
  readonly draws: number;               // 回合上限平局（自动战斗中 COMBAT_ENDED result === 'fled'）
  readonly totalExp: number;            // 累计切磋真实经验增量（严格排除挂机增量）
  readonly totalPot: number;            // 累计切磋真实潜能增量（严格排除挂机增量）
  readonly breakthroughs: readonly string[]; // 如 ['基本剑法 12级']
  readonly graduated: boolean;          // 本次连磋中是否首次触发 flag_grad_cur
}
```
- `GameStoreState` 新增：
  - `sparRun: ContinuousSparRun | null`（`RESET_PLAY_SESSION` 同步置 `null`）
  - `startContinuousSpar(npcId: string, target: number): void`
  - `stopContinuousSpar(reason?: string): void`
- 内部定时器与防并发令牌：
  - `sparTimer: ReturnType<typeof setTimeout> | null`
  - `sparRunToken: number`（任何启动/停止/清档/卸载均递增，杜绝旧异步回调误开下一场）
  - `pendingSparAdvance: boolean`（用于非 `instant` 速度下，等 `finishBeatPlayback()` 播完终拍后再推进下场或收束累计战报）

### 5.3 极简入口设计（NPC 抽屉，360px 零拥挤零顶跳）
1. **显示条件**：当前 NPC 抽屉 `npcSheet.actions` 存在可用切磋项（`command.type === 'START_COMBAT' && command.mode === 'spar' && !act.disabledReason`）。
2. **开关钮布局**：紧邻 `切磋(不掉血)` 右侧放置轻量开关药丸 **`连磋`**（`data-testid="npc-continuous-spar-toggle"`，`aria-expanded={showSparPicker}`，展开态加 `is-active`）。
   - **兼容铁律**：绝不改动原 `切磋(不掉血)` 的文案与 `data-testid="npc-action-START_COMBAT"`（兼容 `v101:104`、`v104:258`）。
   - **360px 单行实测**：`交谈` + `切磋(不掉血)` + `连磋` + `决斗` 总宽 ~294px `<= 332px`，四钮单行排齐不折行。
3. **档位展开行（不顶跳上方按钮）**：点击 `连磋` 后，在动作按钮组**下方**、`npc-spar-growth-hint` 上方展开单行 `.cdr`（`data-testid="npc-continuous-spar-picker"`）：
   - 前置紧凑标签 `连磋`（`.dr-l`）+ 4 颗等宽 44px 高按钮：**`3场` / `5场` / `10场` / `20场`**（`data-testid="npc-spar-count-3"`, `npc-spar-count-5`, `npc-spar-count-10`, `npc-spar-count-20`）。
   - 360px 单行排齐，零换行，点击任一档位即刻调用 `s.startContinuousSpar(npcId, count)` 关闭抽屉并开打第 1 场。
   - 切换 NPC 抽屉（`activeNpcDrawerId` 变化）或关闭抽屉时重置 `showSparPicker = false`。

### 5.4 战中清晰态与全链路无死角停机（3 态恒定 44px 底栏）
1. **战斗顶栏标题（`PureTextStatusHeader.tsx`）**：
   - `s.sparRun !== null` 时，`combat-header-title` 显示 **`连磋 ${s.sparRun.current}/${s.sparRun.target} · 第 ${round} 合`**（与普通 `切磋 · 第 N 合`、`决斗 · 第 N 合` 一眼区分；360px 单行不溢）。
2. **底部战斗指令区 3 态统一（`ContextQuickTextRow.tsx`，恒定单行 44px，绝不撑高、零闪烁）**：
   - **态 A（对战自动出招中，`autoCombatActive && deck.phase === 'active'`）**：复用 `combat-auto-bar` 单行，左显 `连磋 ${sr.current}/${sr.target} · ${sr.done > 0 ? '胜' + sr.wins + ' 负' + sr.losses : '自动出招中'}`，右置高亮主钮 **`停止连磋`**（`data-testid="combat-stop-spar-btn"`，`{ a: true }`）。普通单场自动战斗维持原 `停止自动` / `combat-stop-auto-btn` 不变。
   - **态 B（终拍节拍播报中，`state.activeCombat === null && isPlayingBeats && pMeta !== null`）**：`combat-finishing-deck` 单行维持 `招式播放中…` + `跳过动画`，当 `s.sparRun !== null` 时同排补充高亮 **`停止连磋`**（`combat-stop-spar-btn`），确保播报动画期间也可随时一键刹停。
   - **态 C（场间 450~600ms 衔接暂停中，`state.activeCombat === null && !isPlayingBeats && s.sparRun !== null`）**：渲染单行 `.cdk > .cdr`（`data-testid="combat-spar-between-bar"`），左显 `连磋 ${sr.done}/${sr.target} · 胜${sr.wins} 负${sr.losses} · 准备下场…`，右置高亮 **`停止连磋`**（`combat-stop-spar-btn`）；同步在 `App.tsx` 将底部页签显示条件收口为 `tabs = shouldPollLiveIdle && !s.sparRun`，彻底消除 450~600ms 场间探索罗盘与底栏反复闪现，且拇指原地可随时点停。
3. **点击 `停止连磋` 精确行为**：
   - **战中点击（`activeCombat !== null`）**：立即取消后续队列（清 `sparTimer`、递增 `sparRunToken`、置 `sparRun = null`）并**立即暂停当前场 `autoCombatActive`**（恢复正常手操底栏，玩家可立刻手动接管本场或点 `收手`）。在战斗舞台写入 `COMBAT_INLINE_NOTICE_KEY` 提示：若此前 `done > 0`，显示累计简报（`已停止连磋（已完成 k/N 场 · 胜X 负Y · 经验+A · 潜能+B），本场已切回手操。`）；若 `done === 0`，显示 `已停止连磋，本场已切回手操。`。
   - **终拍播报中 / 场间暂停中点击（`activeCombat === null`）**：立即取消后续队列、清 `sparTimer`、递增 `sparRunToken`、置 `sparRun = null`；若正在播终拍先同步快进落定当场结算，随即在探索舞台追加最终累计战报并恢复正常探索底栏。

### 5.5 场间节拍、零污染精确记账与累计战报格式
1. **场间衔接节拍（按 `prefs.combatSpeed` 分级，防闪屏又不拖沓）**：
   - `instant`：**`450ms`**（单场 220ms/合 + 场间 450ms，10 场流畅不闪屏）；
   - `fast`：**`500ms`**（终拍播完后留半秒看清结算再进下场）；
   - `beat`：**`600ms`**（终拍播完后留足阅读余韵）。
2. **零正则、零挂机污染精确记账**：
   - 在 `dispatchCommand` 检测到战斗结束（`COMBAT_ENDED` 事件，同时覆盖常规战斗结束 `prevCombat !== null && !isNowInCombat` 与**首合敌先手秒杀** `!prevCombat && startedEv && !isNowInCombat`）且在执行战后 `settleWallIdleOnState` **之前**，直接以 `res.nextState` 减 `prevState` 计算单场增量：
     - `expDelta = Math.max(0, res.nextState.player.exp - prevState.player.exp)`
     - `potDelta = Math.max(0, res.nextState.player.potential - prevState.player.potential)`
     - `breakthroughs`：遍历 `res.nextState.player.skills`，记录所有 `level > (prevState.player.skills[sid]?.level ?? 0)` 的 `${skillName} ${newLevel}级`
     - `graduated = !prevState.flags['flag_grad_cur'] && Boolean(res.nextState.flags['flag_grad_cur'])`
     - 胜负计数：`COMBAT_ENDED.result === 'spar_win'` 记胜、`'spar_loss'` 记负、`'fled'`（仅自动战斗回合上限触发）记平。
3. **累计战报输出格式**：
   - **场间进行中**（`done < target` 且未触发停机）：以固定 `replaceKey: 'continuous_spar_progress'` 在探索舞台原地更新一行进度，不挤占 3 条探索反馈上限：
     `连磋进度（${npcName}）：已完成 ${done}/${target} 场 · 胜${wins} 负${losses}${draws ? ' 平' + draws : ''} · 经验+${totalExp} · 潜能+${totalPot}${btSuffix}`
   - **完赛 / 自动停机 / 场间手动停机**：输出清晰累计战报块（正常完赛/出师用 `emphasis` 高亮，异常停机用 `warning`）：
     - 完赛：`连磋完成（${npcName}）：已完成 ${done}/${target} 场 · 胜${wins} 负${losses}${draws ? ' 平' + draws : ''} · 经验+${totalExp} · 潜能+${totalPot}${btPart}`
     - 首次胜师出师自动停机：`连磋自动停止（已切磋胜师出师！）：已完成 ${done}/${target} 场 · 胜${wins} 负${losses}${draws ? ' 平' + draws : ''} · 经验+${totalExp} · 潜能+${totalPot}${btPart} · 【出师印证】已胜过【${npcName}】，可升拜高师或改投他派！`
     - 其余停机：`连磋已停止（${reason}）：已完成 ${done}/${target} 场 · 胜${wins} 负${losses}${draws ? ' 平' + draws : ''} · 经验+${totalExp} · 潜能+${totalPot}${btPart}`
     - 其中 `btPart` 在 `breakthroughs.length > 0` 时为 ` · 武功突破：${breakthroughs.join('、')}`（否则为空）。

### 5.6 全部 9 类智能自动停机与安全防呆边界
| # | 触发场景 | 必须执行的精确动作 |
| --- | --- | --- |
| 1 | 首次切磋胜现任师父出师（`flag_grad_cur` 新置位） | 当场播完/结算后**立即停机**，输出带出师高亮的累计战报，绝不继续无谓场次。 |
| 2 | 完成目标场数（`done >= target`） | 正常停机，输出完整累计战报并恢复探索底栏。 |
| 3 | 玩家点击 `停止连磋` 或任何手动战斗指令（`isManualCombat`） | 立即停机；战中点 `停止连磋` 同步暂停自动出招交回手操，场间/动画中点即收束战报。 |
| 4 | 开下一场前校验 NPC 已不在当前房 / 已倒地 / `can_spar === false` / `START_COMBAT` 被引擎拒单 | 立即停机并汇报停机原因与当前累计战果。 |
| 5 | 自动战斗异常暂停（`soft_pause` / `自动未推进` / `免合保护`） | 同步取消 `sparRun` 与 `sparTimer`，杜绝无限重启死循环。 |
| 6 | 打开阻断浮层或战斗说明（`setActiveOverlay(tab !== null)`、`openReplay`、`openEndingSummary`、`combat_help`）或触发 `ENDING_TRIGGERED` | 立即安全停机（若已有完赛场次则落累计战报）。 |
| 7 | 页面切后台 / 离页（`visibilitychange(hidden)`、`pagehide`） | 立即停机并清理 `sparTimer`（即使在 450~600ms 场间暂停态也必须刹停，禁止后台空跑）。 |
| 8 | 多标签页并发写入冲突（`abortIfStaleTab`） | 立即停机并同步最新槽位。 |
| 9 | 切存档槽 / 新开档 / 导入存档 / 删除当前槽 / 返回登录页 / `disposeTimers()` 卸载清理 | 立即清 `sparTimer`、递增 `sparRunToken`、重置 `sparRun = null`，彻底杜绝跨档幽灵开战。 |

### 5.7 Wave 2 必补单测矩阵
- 新增 `apps/mobile-web/tests/v110-ui-stability-and-continuous-spar.test.tsx`，完整覆盖：
  1. NPC 学武固定单列 `.rs-ls` + `.rcr` 几何稳态、提示位于列表下方、`v101`/`v102` 文本断言兼容；
  2. `.osh` 切页 `scrollTop = 0` + `localNotice` 清空 + 吸顶头；`TwoStepConfirmPrompt` 安全项 `0ms` 与高危项双 `400ms` 共存；休整不强收 + `liveOverrides`；当铺 `全当` 在 `当1` 左；商店 `×5` 原位灰显；战中 `吸气`/`逃跑` `aria-disabled` 点即提示；`onEsc` 从「更多」子页先退回「更多」；未配门派招式轻提示卡（无 `equipped-skill-slots` testId）；门派武功达基本功上限且师父在场时同时显 `自练：已追平...` 与可点击 `请教` 按钮且 `[已装配]` 具 `nowrap`；
  3. 双卡对称首行（`[我] 你 <我方境界>` vs `[敌] <敌名> <敌方境界>`）、`定身` 统一、绝招 `自定N合` / `免合`、`679/680 -> 99%`、`5/0 -> 100%`、`0` 血 `已落败`、`injNode <= 60%`、`frameSnapshot` 吸气/中毒不冻结、`pMeta.enemyRealm` 冻结防剧透、`combat_help` 播放中读 `pFrame`、创角 `命中·脱战`、武学 `学识与被动`、回放动态悬赏、中毒左彩边；
  4. 连续切磋全链路：NPC 抽屉 `连磋` 展开 `3/5/10/20场`、真实走 `START_COMBAT(spar)` + `COMBAT_AUTO_TURN` 连打 3 场完赛累计统计（经验/潜能零挂机污染、胜负计数、武功突破高亮）、战中点击 `停止连磋` 立即切回手操且不启下场、场间暂停态点击 `停止连磋` 立即收束战报、首次胜现任师父置位 `flag_grad_cur` 自动停机、切后台/切档/卸载零定时器泄漏、以及 `studyManualBatch` 删除后行囊秘籍 `one_step` / `until_stop` 正常研读。

---

## 六、精确 `code_gzip9` 字节预算与应急预案

基线：`v1.0.10` `code_gzip9 = 184,162 B / 184,320 B`（初始余量 `+158 B`）。

| 分类 | 变动项 | 预估 gzip-9 增量 |
| --- | --- | --- |
| 空间释放 | 删除 `gameStore.ts` `studyManualBatch` 慢循环与接口 | `-260 ~ -320 B` |
| 空间释放 | 删除 `PureTextStatusHeader.tsx` `停手` 改写与冗余优先级词 | `-12 ~ -20 B` |
| 空间释放 | 删除我方顶栏裸武功名（直接改 `derived.realmTitle`，零额外 profile 调用） | `-10 ~ -15 B` |
| 空间释放 | 删除 `tokens.css` `.npc-sk` 与 UI 多处硬编码 `maxSteps` | `-25 ~ -35 B` |
| **释放小计** | **合计腾出约 `310 ~ 390 B` -> 等效可用额度 `~470 ~ 550 B`** | **`-310 ~ -390 B`** |
| Wave 1 增量 | 按级热循环 + `STUDY_MANUAL mode` + `buildEnergyPlusCycle` + `isFirstStrike` + 自损血/药尾注/全招架 + `auto.ts fullHp` + `liveOverrides` / `canBuyFive` | `+140 ~ +200 B`（以 Wave 1 实测为准） |
| Wave 2 支柱 2+3 | 固定单列学武、`.osh` 稳态与吸顶头、安全项免锁、休整/当铺/商店/战中 `ad:`、返回键、`[我]/[敌]` 对称、`自定N合`/`免合`、百分比/色阶/`frameSnapshot`/`pMeta.enemyRealm`/跨页口径 | `+90 ~ +140 B` |
| Wave 2 支柱 4 | 连续切磋运行态状态机 + NPC 开关与 `3/5/10/20场` + 顶栏 `连磋 k/N` + 底栏 3 态 `停止连磋` + 累计战报与 9 类停机边界 | `+150 ~ +210 B` |
| **合并预估** | **`184,162 - 350 + 465 ≈ 184,277 B`（目标稳守 `< 184,320 B`）** | **预计余量 `+40 ~ +120 B`** |

### 包体应急降维预案（若实测逼近或超过 `184,320 B`）
1. **红线不变**：绝不削减 4 大支柱任何必达功能、绝不缩写 `.span-*` 跨包类名或既有公共 `data-testid`、绝不修改 `vite.config.ts`。
2. **优先执行纯等价结构去重**：(a) 复核 Wave 2 连续切磋状态机，将 3 态底栏（`combat-auto-bar` / `combat-spar-between-bar`）合用同一渲染辅助函数，零新增冗余 CSS；(b) 在 `PureTextOverlaySheet.tsx` / `ContextQuickTextRow.tsx` 复用既有短 helper（如 `pb`/`cb`/`dvt`/`snt`）消除重复 JSX 样板；(c) 如仍差数十字，再在 `packages/engine/src/**` 做纯等价内部 helper 抽取（经双 CR 复核）。

---

## 七、真机实拍截图验收清单（`360×780 @ 2x` Chromium）

Wave 2 完成后，必须在 `apps/mobile-web/dist-pwa` 真实构建产物上用 Headless Chromium（视口 **`360×780`**、`deviceScaleFactor: 2`）实拍以下 **5 张截图**，存放于不入 Git 的目录 **`C:\Users\youhu\.gemini\antigravity\brain\d9387f6f-b754-4ef2-a102-bbc7d9c06970\v110-screenshots\`**（提交前确保 `git status --porcelain` 零 PNG 残留），供 `pm-v1011-director`、`cr-domain-v2` 与 `cr-engineering-v2` 逐帧目检验收：

| 序号 | 截图文件名 | 必须同时验证的画面要素 |
| --- | --- | --- |
| 1 | `v110-1-npc-learn-fixed-and-spar-picker.png` | NPC 抽屉（如周教头）：固定单列等高 `.rcr` 学武行（零换行、零截断）、动态提示位于列表下方、`切磋(不掉血)` 旁显示 `连磋` 且展开单行 `3场 / 5场 / 10场 / 20场`（360px 单行排齐不顶跳）。 |
| 2 | `v110-2-continuous-spar-active.png` | 连磋进行中战斗态：顶栏 `连磋 k/N · 第 M 合`、`[我] 你 <我方境界>` 与 `[敌] <敌名> <敌方境界>` 首行彻底对称（无裸武功名）、底栏单行 `停止连磋`（或同屏/配合第 3 张验证绝招 `自定1合` / `免合`）。 |
| 3 | `v110-3-combat-stun-injured-symmetry.png` | 战斗控场与内伤态：顶栏我方被控红药丸显 `定身 2合 · 无法出招`（零 `停手` 字样）、双卡境界对称、未满血百分比不误进 `100%`（如 `99%`）且伤势色阶与血条一致、绝招栏清晰显示 `自定1合` / `免合`、禁用 `吸气`/`逃跑` 为 `aria-disabled` 可点样式。 |
| 4 | `v110-4-continuous-spar-summary.png` | 连磋完赛或中途停止后的探索舞台：清晰展示累计战报（`已完成 k/N 场 · 胜X 负Y · 经验+A · 潜能+B`，含突破或出师高亮），探索底栏正常恢复无残留。 |
| 5 | `v110-5-skills-sticky-header-and-passive.png` | 武学页下滑态：吸顶头 `.shh` + 单行 `overlay-feedback-banner` 稳固可见不推跳下方卡片、底部组标题已更新为 `学识与被动`、门派武功在师父在场达基本功上限时仍显 `自练：已追平...` + 可点 `请教` 且 `[已装配]` 零劈字折行。 |

---

## 八、全波次进度与验收签字追踪表

| 阶段 | 责任方 | 当前状态 | 关键证据与签字 |
| --- | --- | --- | --- |
| 需求与规格定稿 | `pm-v1011-director` | 已完成（含 `#851` 定版 `v1.1.0` 与 `#861` 追加 `P2-10`） | 已核验 `#841`/`#842`/`#843`/`#846`/`#848`/`#861` 与全部相关源码/单测契约 |
| Wave 1 引擎开发与封存 | `engine-v1011-dev` / `release-v101-mgr` | 已封存（`60/60` Sealed `0444`） | `code_gzip9 = 184,166 B`（余量 `+154 B`），`48/48` 文件 `279/279` 用例全绿，`610/610` 平衡全绿 |
| Wave 1 双 CR + PM 验收 | `cr-domain-v2` / `cr-engineering-v2` / `pm-v1011-director` | 三方全绿 PASS（`#854`/`#856`/`#857`） | `P0=0, P1=0, P2=0`，Wave 2 支撑接口齐备 |
| Wave 2 前端与连磋开发 | `ui-v1011-dev` | 进行中（`#860` + `#861`） | 按本文档支柱 2（含 `P2-10`）/3/4 落地，产出 5 张 `360×780 @ 2x` 截图与全量门禁 |
| Wave 2 双 CR + PM 终验 | `cr-domain-v2` / `cr-engineering-v2` / `pm-v1011-director` | 待核 | 待目检 5 张截图、复核全 4 大支柱（含 `P2-10`）与 `code_gzip9 < 184,320 B` 后签字放行 |
