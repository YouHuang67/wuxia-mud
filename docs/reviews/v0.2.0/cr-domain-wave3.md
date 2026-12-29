# v0.2.0 Wave 3（`20261229_v020_web_plain_ux_auto_shop`）领域体验、大白话与真机视觉独立 CR 报告

- **审查员**：`cr-domain`（Gemini Neon XHigh，100% 业务源码只读）
- **审查对象**：`apps/mobile-web/src/**`、`apps/mobile-web/tests/**`、`apps/mobile-web/vite.config.ts` 及 6 张 `360×780 @ 2x` 真机视口截图
- **对标契约**：`#394`、`#399`、`#402`、`#405`、`#406`、`#411`、`#412`、`#430`、`#431`
- **当前结论**：**Round 1 — `SIGN-OFF: PASS`（`P0=0, P1=0, P2=1` 备忘无阻断）**。

---

## 一、6 张 `360×780 @ 2x` 真机截图逐张实看结论（全部 PASS）

1. **`v020-1-create.png`（大白话创角页）**：
   - `武侠文字坛 / 安平镇 · 初涉江湖`，`侠名`、`初始属性 80/80`、`均衡 / 刚猛 / 轻灵 / 高悟`、`伤害·格挡 / 命中·先手 / 练功快·闪避 / 气血·内力`、`推荐门派：赤莲教`、`踏入江湖`、`导入存档码` 一屏完整呈现，零黑话、零滚动、零截断。
2. **`v020-2-explore-rest.png`（探索主舞台 + 1 行下一步提示 + 精简休整抽屉）**：
   - 休整抽屉直出 `一键恢复`、`打坐修内（上限 0→50 · 免费，顺带加血上限）`、`床榻小憩`，底部单行 `挂机收益：约 +429 潜能/时（归元吐纳功 +19% · 离线不限时 · 随真实时间增岁，高境驻颜）`；下方紧贴单行 `提示：点右下「休整 → 打坐修内」免费拉满内力与血上限`；彻底根治 `#396/#399` 全部黑话与理解障碍。
3. **`v020-3-map-12nodes.png`（12 节点安平古镇 14 列纯文字舆图）**：
   - `安平镇舆图` 12 节点（`【小院】`、`［北郊］`、`［铁铺］`、`［西街］`、`［武馆］`、`［药铺］`、`［集市］`、`［客栈］`、`［书院］`、`［东街］`、`［县衙］`、`［南郊］`）与 11 条横竖连线对齐精准，零错位、零折行、零溢出；下方直出 `相邻地点（安平小院）→ 安平镇西街`。
4. **`v020-4-npc-shop-fog.png`（青石集市购买回执 + 聚宝当铺 7 折典当）**：
   - 正文清晰记录 `花费 30 两，向【孙二屠夫】购得【鲜猪肉】×1（余银 70 两）`；抽屉内 `聚宝当铺掌柜 · 钱掌柜 不堪一击`、`典当换银（按原价 7 折收购）· 现有 70 两`、`鲜猪肉 当1(+21两)`，严密隐藏穿戴中装备与关键信物，防误卖体验极佳。
5. **`v020-5-combat-auto.png`（自动战斗与单行暂停手操 + 顶栏境界迷雾）**：
   - 顶栏 `切磋 · 第 1 合 | 快进 回放(1) 速度 慢` 紧凑不拥挤；对战栏 `黑风悍匪 血 320/320` 右侧单行显示 **`看不透深浅·气息匀长`**（零泄露真实境界 `勉勉强强`，360px 零截断）；底栏收束为单行 `托管出招中 · 第 1 合` + 高对比 `[暂停手操]`，操作安全感十足。
6. **`v020-6-skills-help.png`（武学页自动配招、隐藏无用倍率、直达师长）**：
   - 顶栏 `当前装配` 右置 `自动配招`；`已学武功（1）· 潜能 130` 右侧因无可练功项而**彻底隐藏倍率切换**（根治 `#399` 空切困惑）；下方直出 1 键 `去向【周教头】学武（消耗潜能）→`，零迷茫直达请教抽屉。

---

## 二、一手源码核查与独立门禁复跑

1. **旧黑话与漏点全仓实扫（`apps/mobile-web/src/**`）**：
   - 禁用旧黑话（`打坐冲关/蓄力冲关/潜能凝气/束脩/不增年岁/卷宗/暂存待取/暂存箱/满包暂存/批量修炼/僵直受制/流速/正气/激发槽位/演武练功/潜能研习/周天运转`）、`deriveNpcCombatProfile` 与 `any`：**0 命中**。
2. **核心体验与契约落点核验**：
   - [PureTextStatusHeader.tsx#L86](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L86)：已切换 `resolvePerceivedNpcRealm(p, enemyNpc, registry).displayLabel`，堵死战斗顶栏真实境界直连漏点（`[FOG-E-04]`）。
   - [ContextQuickTextRow.tsx#L144-L169,#L717-L880](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L144-L169)：`pendingNpcConfirm` 在切换 NPC 时自动清空，决斗警示经 `<TwoStepConfirmPrompt mode="direct" ... />` 落实 400ms 防误触；商店 `×1 / ×5` 与 7 折当铺 `当1 / 全当` 完整复用抽屉，0 第 5 底栏；战中单绝招直出阈值收紧为 `<= 4` 字保 `360px` 零挤压；1s 只读潜能预览严格 0 `step()` / 0 IDB 写。
   - [PureTextOverlaySheet.tsx#L120-L143,#L469-L545,#L994-L1275](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L120-L143)：5 卡大白话新手帮助与 `v0.2.0` 全部机制口径一致；人物页展示 `charVm.ageDisplayText` 与 `idleRateText`；江湖录区分已了结传闻（`（已了结）` 浅字）；存档与设置页完整保留 `settings-version-card`（`v{getAppVersion()}` + 检查更新）。
   - [gameStore.ts#L1260-L1780](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1260-L1780)：`FORCE_FLUSH_COMMANDS` 同步覆盖变率指令与 `TALK_NPC` 冷却同步；`stopAutoCombat()` 覆盖手操、战毕、战后生死抉择与离屏全链路熔断。
3. **独立复跑自动化门禁（WSL `Ubuntu-24.04`）**：
   - `pnpm --filter @wuxia/mobile-web test`：**9/9 文件、51/51 用例 PASS**
   - `pnpm check:cleanroom`：**PASS**（105 files, 0 violations）
   - `pnpm check:zero-graphics`：**PASS**（5 manifests + 68 files, 0 violations）

---

## 三、轻微 P2 备忘（非阻断）

- **`[V020-W3-D1-01]`（P2 轻微术语统一备忘）**：[CharacterCreateView.tsx#L21](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/CharacterCreateView.tsx#L21) 与 [PureTextOverlaySheet.tsx#L533](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L533) 显示 `膂力`，而引擎侧 `conditions.ts` / `queries.ts` 商店简介显示 `臂力`。两词均合武侠习惯且旁附 `伤害·格挡` 释义无理解障碍，记为后续版本顺手统一项，不阻断 `v0.2.0` 发版。

---

## 四、终审签字

**`SIGN-OFF: PASS`**（`cr-domain`，Gemini Neon XHigh，2026-12-30）。
