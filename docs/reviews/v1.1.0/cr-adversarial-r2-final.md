# v1.1.0 Round 2 全端联合独立交叉 CR #3 终审报告（对抗式复查 + 测试真实性 + 独立单测实跑）

- **审计员**：`pm-checker`（`Gemini Carbon (High)`）
- **审查对象**：分支 `feat/v1.0.11-ui-combat-learn-fixes`（正式发版号 `v1.1.0`）冻结后的 Wave 2 R2（`#899`）+ Wave 2.5 R2（`#900`）合流代码与测试套件
- **审查范围**：
  1. `#882`（Wave 2 R1 对抗式 CR）与 `#893`（Wave 2.5 R1 对抗式 CR）全部缺陷及测试缺口（`ADV-W2-P0-01/02`、`ADV-W2-P1-01..05`、`ADV-W2-P2-01/02`、`TEST-GAP-01..06`、`ADV-W25-P1-01`、`ADV-W25-P2-01/02`）及横向伙伴 CR 条目的逐行复核；
  2. `#904` 指定三大高危边界对抗压测（`returnToCreateScreen` 接入 `activeSlotOp` 串行互斥、`enqueueSlotWrite` 游玩态错误块与 `setActiveOverlay` 清除时机、`bounty.ts` 空手/基本功同级/仅学基本剑法未学门派剑法等刁钻边界）；
  3. 独立 WSL 一手全仓测试实跑（`50/50` 文件 `308/308` 用例）、只读构建产物/净室/零图形门禁核验、`anping-demo.bundle.json` SHA-256 冻结校验及重拍真机截图 `v110-3` / `v110-5` 高清目检。
- **终审结论**：**`SIGN-OFF: PASS (P0=0, P1=0, P2=0)`**

---

## 一、独立 WSL 一手门禁与冻结实跑证据

在源码完全冻结状态下，由 `pm-checker` 独立执行一手只读验证：

| 门禁项 | 实测执行命令 | 独立实测结果 | 判定 |
| --- | --- | --- | --- |
| 全仓单测套件 | `wsl -d Ubuntu-24.04 -- bash .../scripts/wsl-pnpm.sh -r test` | `@wuxia/content-schema` `5/5 (30/30)` + `@wuxia/engine` `23/23 (168/168)` + `@wuxia/cli-runner` `3/3 (7/7)` + `@wuxia/mobile-web` `19/19 (103/103)` = **`50/50` 测试文件、`308/308` 用例全部 PASS** | PASS |
| PWA + Cap 包体与 SRI | `scripts/wsl-pnpm.sh check:pwa-artifacts -- --all` | `[PWA-ARTIFACTS-OK] code_gzip9=184109 B (< 184320 B，余量 +211 B；CSS=4186 B, JS=179923 B); world_gzip9=105761 B (<= 262144 B); sw_sri=6/6 sha256 verified; zod_leaks=0`；`[CAP-ARTIFACTS-OK] sw_files=0; total_files=5` | PASS |
| 净室 IP 与零图形红线 | `check:cleanroom` & `check:zero-graphics` | `[CLEANROOM-OK] 160 file(s), 0 violations`；`[ZERO-GRAPHICS-OK] 5 manifest(s) and 96 file(s), 0 violations` | PASS |
| `anping-demo` 字节冻结 | `Get-FileHash SHA256` & `git diff HEAD` | SHA-256 = `bbe50409ecedd22a8b3374c32732b2bcd81912ed871b691e52cb15b646038cb6`；`anping_demo`、`content/core`、`package.json`、`pnpm-lock.yaml`、`vite.config.ts` `git diff` 长度 = `0` | PASS |
| 编码与卫生红线 | UTF-8 无 BOM / LF / `any` / Emoji / 禁词全扫描 | 全套变更与未跟踪文本文件（73 文件）`BOM=0, CRLF=0`；`apps/mobile-web/src` + `packages/engine/src`（43 源码文件）`any=0, Emoji=0, 禁词(心法/周天/内需/免耗潜能/停手)=0` | PASS |
| 真机高清截图复检 | `read_file` 目检重拍 `v110-3` / `v110-5` | `v110-3` 展开「战斗说明」时柔和缩容滚动，底部 3 绝招 + `跳过本合/吸气/自动` + `加力0/逃跑` 100% 完整露全零裁切；`v110-5` 吸顶反馈条、`初雪十三式`（`自练：已追平` + 右侧 `请教` + `[已装配]` 不劈字）与 `驻颜清心录` 次行完整寻师原因同框呈现 | PASS |

---

## 二、Round 1 全部对抗缺陷与测试缺口逐条闭环核验

### 2.1 Wave 2 前端（`#882` 全部条目 + 横向交叉条目）

| 编号 | 级别 | R1 根因简述 | R2 实改代码定位 | 测试覆盖定位 | 复查结论 |
| --- | --- | --- | --- | --- | --- |
| `ADV-W2-P0-01` | P0 | 游玩态 `enqueueSlotWrite` 失败仅设 `noticeBanner` 无可见 DOM，且点底栏进浮层被 `setActiveOverlay` 清零 | [gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L634-L656)、[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1317-L1325) | [v110-ui-stability-and-continuous-spar.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v110-ui-stability-and-continuous-spar.test.tsx#L747-L772) | **CLOSED (PASS)** |
| `ADV-W2-P0-02` | P0 | `abortIfStaleTab` 未清 `pendingDebouncedSave`，调 `loadSlot -> flushPendingSaveNow` 反将旧页防抖脏档覆写新页存档 | [gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L679-L692) | [v110-ui-stability-and-continuous-spar.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v110-ui-stability-and-continuous-spar.test.tsx#L825-L851) | **CLOSED (PASS)** |
| `ADV-W2-P1-01` | P1 | `360×780` 战斗中展开 `combat-help-drawer` 挤压 `.cdk` 导致底栏被裁出视口 | [tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L156)、[tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L211)（`.sst, .osh { flex: 1 1 0 }` + `.qd-box { flex: 0 1 auto; min-height: 0 }`） | 重拍 `v110-3` 高清目检 + `test:viewport` (`stageHeightWithDrawer=263`) | **CLOSED (PASS)** |
| `ADV-W2-P1-02` | P1 | `openDb` 同步抛错留废 Promise；`runTx` 遇 WebKit 静默关闭 `InvalidStateError` 未自愈重连 | [storage.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/platform/storage.ts#L152-L194) | [v110-ui-stability-and-continuous-spar.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v110-ui-stability-and-continuous-spar.test.tsx#L729-L745) | **CLOSED (PASS)** |
| `ADV-W2-P1-03` | P1 | 连磋场间 `MOVE` / 手动接管及无参 `stopAutoCombat()` 未收口至 `stopSpar` 或被新房间头覆盖 | [gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L523-L544)、[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L961-L965)、[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1140-L1156)、[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1303) | [v110-ui-stability-and-continuous-spar.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v110-ui-stability-and-continuous-spar.test.tsx#L928-L965) | **CLOSED (PASS)** |
| `ADV-W2-P1-04` | P1 | `#861` 门派外功 `已追平` 且师父不在场或受阻时漏掉 `请教：找<地点>·<师父>` 指引 | [PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L446)、[PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L491-L501) | [v110-ui-stability-and-continuous-spar.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v110-ui-stability-and-continuous-spar.test.tsx#L1032-L1041) | **CLOSED (PASS)** |
| `ADV-W2-P1-05` | P1 | 回看态开关浮层（`display: none -> block`）丢失 `scrollTop`；`returnToCreateScreen` 未串行接入 `activeSlotOp` | [PureTextScrollStage.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextScrollStage.tsx#L77-L92)、[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1280-L1297) | [v110-ui-stability-and-continuous-spar.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v110-ui-stability-and-continuous-spar.test.tsx#L1138-L1168) | **CLOSED (PASS)** |
| `ADV-W2-P2-01/02` | P2 | 基本功/学识 `>7` 字阻断原因右列截断 `；…` 与孤立 `· `；重拍 `v110-5` 同框实证 | [PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L539-L556) | [v110-ui-stability-and-continuous-spar.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v110-ui-stability-and-continuous-spar.test.tsx#L1018-L1021) + 重拍 `v110-5` | **CLOSED (PASS)** |
| 横向伙伴条目 | P1/P2 | `W2-ENG-P1-01` 首合秒败保招式块清 `combatEntryRates`、`W2-ENG-P2-01` `pendingSelfBacks` 500ms 归零、`CR-DOM-W2-P2-02` `stopSpar` 标点与突破、`PM/CR-DOM-W2-P2-02/03` 连磋底栏 `平Z`、前端复用 `buildEnergyPlusCycle` | [gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1063-L1107)、[AppViewportShell.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/AppViewportShell.tsx#L86-L102)、[ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L180-L181)、[ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L492-L494) | [v110-ui-stability-and-continuous-spar.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v110-ui-stability-and-continuous-spar.test.tsx#L967-L993)、[v110-ui-stability-and-continuous-spar.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v110-ui-stability-and-continuous-spar.test.tsx#L1044-L1055) | **CLOSED (PASS)** |
| `TEST-GAP-01..06` | 测试 | 补齐 IDB 自愈、跨页防覆写、默认 `'beat'` 连磋、`#861` 全分支、非多拍 `pFrame` / 悬赏回放、`>14` 字免 `nowrap` / `>2MB` 拦截 / 真 `PopStateEvent` / `scrollTop` 恢复 | — | [v110-ui-stability-and-continuous-spar.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v110-ui-stability-and-continuous-spar.test.tsx#L721-L1185)（扩至 11 个 `it`） | **CLOSED (PASS)** |

### 2.2 Wave 2.5 引擎 + 内容 + 瘦身（`#893` 全部条目 + 横向交叉条目）

| 编号 | 级别 | R1 根因简述 | R2 实改代码定位 | 测试覆盖定位 | 复查结论 |
| --- | --- | --- | --- | --- | --- |
| `ADV-W25-P1-01` | P1 | `bounty.ts` `bestSlotAtk['weapon']` 无差别计入背包最高攻兵刃，误伤携不可丢弃本命神兵或未学重兵的纯空手流派 | [bounty.ts](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts#L264-L296) | [v110-deep-bugfixes.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v110-deep-bugfixes.test.ts#L593-L637) | **CLOSED (PASS)** |
| `ADV-W25-P2-01` | P2 | `save.ts` `reconcileStateWithRegistry` 0 血修复简化为全相位 `hp <= 0 -> 1`；`queries.ts` 导出 `buildEnergyPlusCycle` 供前端复用 | [save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L707-L709)、[queries.ts](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L797-L822) | [v110-deep-bugfixes.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v110-deep-bugfixes.test.ts#L154-L157)、[v110-deep-bugfixes.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v110-deep-bugfixes.test.ts#L845-L848) | **CLOSED (PASS)** |
| `ADV-W25-P2-02` | P2 | 补齐 `STUDY_MANUAL` 升级带 `hp_cap_bonus` 武学零假内伤回归单测 | — | [v110-deep-bugfixes.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v110-deep-bugfixes.test.ts#L436-L477) | **CLOSED (PASS)** |
| 横向伙伴条目 | P2 | `W25-ENG-P2-01`（`parser.ts`/`forge.ts` `Object.create(null)` 与 `Object.hasOwn` 防 `constructor`/`toString` 原型链注入）、`clock.ts` 防有限时包空 `（）`、`effects.ts` `matchesClearStatusTarget` `isNeg` 极性过滤、`dlg_evil_ruffian` `'领柄青钢长剑'` 真子串正反双测 | [parser.ts](file:///D:/projects/wuxia-mud/packages/engine/src/parser.ts#L12-L59)、[forge.ts](file:///D:/projects/wuxia-mud/packages/engine/src/forge.ts#L281-L294)、[clock.ts](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts#L421)、[effects.ts](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L316-L329) | [v110-deep-bugfixes.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v110-deep-bugfixes.test.ts#L768-L848)、[v110-deep-bugfixes.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v110-deep-bugfixes.test.ts#L1032-L1047) | **CLOSED (PASS)** |

---

## 三、`#904` 三大重点对抗边界深度压测分析

### 3.1 `returnToCreateScreen` 接入 `activeSlotOp` 串行互斥（[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L624-L632)、[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1280-L1297)）

1. **防丢点击（兼容 `v106` 存盘后立刻切角流）**：
   - 普通槽位写读（`withSlotOp`）在 `activeSlotOp !== null` 时快速失败返回 `{ ok: false }` 防并发克隆；而 `returnToCreateScreen` 先执行 `const prev = activeSlotOp; if (prev) await prev.catch(() => {});`，若前序手动存盘/读档正在飞行，会串行等待其落盘完成后再接管锁切回登录页，绝不吞掉用户的「切换角色」点击。
2. **防反向竞态与并发连点**：
   - `prev` 结束后先校验 `if (activeSlotOp) return;`（拦截同一微任务队列排队的第 2/3 次重复点击），随后同步注册 `activeSlotOp = p;`。在 `p` 执行 `flushPendingSaveNow()` 与 `refreshSlotsQuietly()` 期间，任何并发 `loadFromSlot` / `startNewGame` / `abortIfStaleTab -> withSlotOp` 均被 `activeSlotOp` 互斥挡住，绝不会把已切回 `'create'` 的界面重新拉回 `'playing'`。
3. **零死锁与零异常污染证明**：
   - `returnToCreateScreen` 内部仅调用 `haltCombatAnim()`、`flushPendingSaveNow()`（走 `runOnSaveChain`，不调 `withSlotOp`）与 `refreshSlotsQuietly()`（内置 `try/catch`），且所有 `withSlotOp` 包装函数均不反向调用 `returnToCreateScreen`，调用图严格无环（DAG）；`try { await p; } finally { if (activeSlotOp === p) activeSlotOp = null; }` 确保锁在任何异常路径下 100% 释放。

### 3.2 `enqueueSlotWrite` 游玩态错误块与 `setActiveOverlay` 清除时机（[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L634-L656)、[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1317-L1325)）

1. **三态主舞台 100% 即时可见且防刷屏**：
   - `screen === 'playing'` 下写盘抛错时，生成带 `replaceKey: 'save_err_notice'` 的 `warning` 系统提示块：探索态经 `applyExplorationStageBlocks` 原地替换更新，战斗态与对话态经 `upsertCombatBlock` 原地替换更新（与 `COMBAT_INLINE_NOTICE_KEY` 键名正交隔离，不影响 `prompt_choices` 末尾判定，连续失败亦只占 1 条不刷屏）。
2. **跨浮层打开/切换保留与精确清除状态机**：
   - `setActiveOverlay(tab)` 采用 `...(tab !== null && get().noticeBanner === SAVE_ERR_MSG ? {} : { noticeBanner: null })`：
     - 当写盘失败后玩家点 `更多` 再点 `存档` 去导出 `WXM1` 备份码时，两次调用均为 `tab !== null`，`SAVE_ERR_MSG` 全程保留并在 `PureTextOverlaySheet` 吸顶 `.osh-hd` 的 `overlay-feedback-banner` 中醒目提示；
     - 当玩家关闭浮层返回主舞台（`tab === null`）或后续某次 `writeSlot` 写盘成功（`if (get().noticeBanner === SAVE_ERR_MSG) set({ noticeBanner: null })`）时，`noticeBanner` 自动清零（主舞台历史 `save_err_notice` 块仍保留供查阅）；
     - 非错误类普通横幅（如 `'已读档。'`、`'已导入存档码。'`）因不等于 `SAVE_ERR_MSG`，在打开任何浮层时立即清零，绝不污染 `武学` / `行囊` 吸顶区。

### 3.3 `bounty.ts` 兵刃防脱装与空手流派边界矩阵（[bounty.ts](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts#L264-L296)）

`bounty.ts` 对背包 `slot === 'weapon'` 实施双重判定：
- 扫描 `state.player.skills`（`learned.level > 0`），用 `bestWeaponEffByType[sk.weapon_type] ?? -1` 记录各兵种最高有效等级（用 `-1` 作哨兵，严格区分「未学 `undefined`」与「已学 1 级 `floor(1/2) = 0`」），同时记录最高空手有效等级 `bestUnarmedEff`；
- 仅当 `wEff !== undefined && wEff >= bestUnarmedEff` 时将该兵刃计入 `bestSlotAtk['weapon']`，同时 `baseAtkFloor = Math.max(8, d.atk, bestBagAtk, Math.floor(tierLv * 0.4))` 始终包含当前手持装备 `d.atk`。

逐项穷举刁钻边界：

| 边界场景 | `wEff` vs `bestUnarmedEff` | 是否计入 `bestSlotAtk['weapon']` | 博弈与体验评估 |
| --- | --- | --- | --- |
| **1. 已学 `basic_sword`（1~60 级，未学门派剑法），未学拳脚（0 级），脱剑接悬赏企图白嫖** | `wEff = 0..30 >= bestUnarmedEff (0)` | **计入** | 即使仅学 1 级基本剑法（`wEff = 0 >= 0`），脱掉青钢长剑/高攻剑接悬赏仍按包内剑攻保底，**0 白嫖漏洞** |
| **2. 纯空手宗师（`折梅纤手 180` + `基本拳脚 180` -> `270`）早年学过 `basic_sword 60`（`30`），包内携不可丢弃神兵剑（`atk=135`）及未学盘龙棍** | 剑 `30 < 270`；棍 `undefined` | **不计入** | 纯空手流即便早年在武馆学满基本剑法并铸了不可丢弃神兵剑，接悬赏也完全不受剑攻惩罚，**0 误伤** |
| **3. 仅装空手，但 `basic_unarmed` 与 `basic_sword` 同级（如均为 40 级，`eff` 均为 20，均无门派武功），包内有高攻剑** | `wEff (20) >= bestUnarmedEff (20)` | **计入** | 此时玩家换上包内剑的招式有效等级（20）不低于空手（20）且多吃全额剑攻，计入可封死「新人同修基本拳剑后脱剑骗弱怪再拔剑砍」漏洞；而真走空手的新人只要学 1 级《武馆长拳》（`eff = 21 > 20`）即自动豁免包内剑攻 |
| **4. 剑宗大成（`两仪剑法 180` -> `270`）故意兼修同级 `折梅纤手 180`（`270`）并脱剑伪装空手接悬赏** | `wEff (270) >= bestUnarmedEff (270)` | **计入** | 防止大成剑修靠兼修同级拳法掩盖包内 `140` 攻神兵骗低防悬赏 |
| **5. 空手主修（`bestUnarmedEff = 100`）但实际把一把低级剑（`wEff = 20`）穿在手上进场** | `bestSlotAtk` 不计，但 `d.atk` **已含手持剑攻** | `baseAtkFloor >= d.atk` | 只要实际穿在身上，`d.atk` 直接生效保底，无任何漏算 |

---

## 四、测试真实性终审与结论

1. **无浅层 Mock / 无空洞子串假绿**：
   - 前端新增的 `TEST-GAP-01..06` 直接在真实 `fake-indexeddb` 原型上注入一次性 `DOMException('InvalidStateError')` 验证自愈重连、在真实 `localStorage` + 双存档序列号下回读磁盘 JSON 验证不覆写 `gold=9999`、在默认 `'beat'` 速度下跑完逐拍终局到场间点停、派发真实 `window.dispatchEvent(new PopStateEvent('popstate'))` 验证二级返回栈，并校验 DOM `scrollTop === 300` 恢复；
   - 引擎 `v110-deep-bugfixes.test.ts` 已将 `dlg_evil_ruffian` 断言修正为真实对话分支独占子串 `'领柄青钢长剑'` 的正反双测，并完整覆盖原型链词条注入不扣银两不坏档、`clear_combat_status` 正负同属性共存只清负向、全相位 `hp <= 0 -> 1` 读档自愈及纯空手携神兵悬赏零虚高。
2. **终审签字**：
   - **`P0 = 0, P1 = 0, P2 = 0`**
   - **`SIGN-OFF: PASS (P0=0, P1=0)`** — 准予合入发版 `v1.1.0`。
