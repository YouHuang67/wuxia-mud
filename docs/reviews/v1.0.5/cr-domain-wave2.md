# v1.0.5 Wave 2 独立领域 / 武侠原味 / 平铺绝招与战中说明真机审查报告（cr-domain-v2）

- **审查对象**：`v1.0.5` Wave 2（`/ws` 任务 `20261231_v105_web_flat_specials_and_combat_help`，分支 `feat/v1.0.5-exp-pacing-and-combat-ui`；依据 `#681`、`#682`、`#689`、`#692`、`#696`）
- **审查结论**：**`SIGN-OFF: PASS`**（`P0 = 0`、`P1 = 0`、`P2 = 2` 非阻断微调建议）
- **审查方式**：独立高清目检全部 4 张终版 `dist-pwa` `360x780 @ 2x` 真机实拍图（`v105-1..4`），逐行审阅 `ContextQuickTextRow.tsx`、`PureTextStatusHeader.tsx`、`tokens.css`、`updateCheck.ts`、新增单测 `v105-flat-specials-and-combat-help.test.tsx` 及全量 13 份前端源码的中文文案 diff，并独立执行前端全量单测与洁净/产物门禁。

---

## 一、范围、卫生与独立门禁核验

1. **改动边界核验（`git status --porcelain` / `git diff --stat -- apps/mobile-web/`）**：
   - Wave 2 严格仅修改 `apps/mobile-web/src/**`（13 个文件）与 `apps/mobile-web/tests/**`（4 个既有测试同步 + 1 个新增 `v105-flat-specials-and-combat-help.test.tsx`）。
   - `packages/**`（仅保留已封存 Wave 1）、`content/**`、`package.json`、`pnpm-lock.yaml` 均为 **0 改动**。
2. **文件卫生与中文文案精简审计**：
   - 全部 18 份 Wave 2 文件满足：`0 BOM`、`0 CRLF`（统一 LF）、`0 Emoji`、`0 TS any`。
   - 全量审计包体瘦身涉及的中文文案 diff：全部核心安全二次确认（丢弃、自立逍遥散人、放弃悬赏、覆盖存档、跨兵种重铸、当铺全当）及白话指引均完整保留，无黑话回潮、无意义丢失。
3. **独立实跑门禁结果（WSL `Ubuntu-24.04`，exit 0）**：
   - `wsl-pnpm.sh --filter @wuxia/mobile-web test`：`15 passed (15)`、`78 passed (78)`（含 `v105-flat-specials-and-combat-help.test.tsx` 3/3 全绿）。
   - `wsl-pnpm.sh check:cleanroom`：`[CLEANROOM-OK] Scanned 148 file(s) under [packages, apps, content], 0 violations.`
   - `wsl-pnpm.sh check:zero-graphics`：`[ZERO-GRAPHICS-OK] Audited 5 manifest(s) and 94 source/content file(s), 0 violations.`
   - `wsl-pnpm.sh check:pwa-artifacts -- --pwa`：`[PWA-ARTIFACTS-OK] code_gzip9=183177 B (< 184320 B; index-D9HusNbb.js=178970B, index-TM4VIKcV.css=4207B); world_gzip9=104735 B; sw_sri=6/6 sha256 verified (0 mismatches); zod_leaks=0.`（稳控在 `<= 183,200 B` 目标线内，距 `180 KiB` 红线余量 `1,143 B`。）

---

## 二、4 张 `360x780 @ 2x` 真机实拍图与玩家体验核查

1. **双绝招平铺与纯文字 `绝` 印章标签（`v105-1-combat-flat-specials.png`）**：
   - 旧 `combat_specials` 二级抽屉与 `singleSpecial` 补丁已彻底删除；`[绝] 回风叠刀 42内` 与 `[绝] 八方连斩 75内·停1` 直接平铺于 `combat-deck-row-1` 上方 2 列网格，纯文字暖墨色 `.special-tag` 印章极具武侠辨识度（0 图形 / 0 Emoji）；
   - Row 1（`普攻 / 吸气 / 自动`）与 Row 2（`加力+23 / 收手`）舒展对称、严格单行；顶栏 `切磋 · 第 2 合 | 回放(1) 速度 极速 说明` 保持 `92px` 高度零挤压。
2. **4 绝招极限 2×2 网格与禁用状态直出（`v105-2-combat-multi-specials.png`）**：
   - 跨秘籍 4 绝招极限配招（`长袖拂兵 55内`、`落霞连鞭 内需68`、`霓裳轻身 冷5合`、`太和护脉 42内·免`）在 360px 宽下 2×2 整齐平铺，可用与禁用态（缺内 / 冷却 / 免合）一眼区分，零折行截断、零横向滚动。
3. **现代化极简战中「说明」抽屉（`v105-3-combat-help-drawer.png`）**：
   - 平时 0 像素占位；点顶栏 `说明`（或右键/长按绝招钮）展开互斥 `combat-help-drawer`，直接呈现引擎原生 `sp.desc`、所属武学名与耗内/冷却/停合信息；
   - 严格落实奥卡姆剃刀：`本战操作` 仅展示当前战局真实存在的 5 项按钮（无 `吃药`、`换招`、`当前状态` 噪音），且 `加力` 顺手点明「增伤耗内，长按归零」，非常贴心。
4. **武学页门派卡自带绝招归属行（`v105-4-skills-actives-and-exp.png`）**：
   - `清风剑法` 显示 `绝招：流云疾刺（耗20内 · 装配即上场）`，`两仪柔拳` 显示 `绝招：柔劲暗涌（耗40内 · 装配即上场） / 圆转牵丝（100级解锁 · 装配即上场）`，彻底打消“绝招是否需单独装配”的疑惑，无绝招心法（如 `归元吐纳功`）干净不占位。

---

## 三、问题清单（分级）

- **P0（阻断）**：0 项
- **P1（需修复后签收）**：0 项
- **P2（非阻断微调建议）**：2 项

| 编号 | 级别 | 位置 | 问题描述与建议 |
|---|---|---|---|
| `V105-W2-D2-01` | P2 | `apps/mobile-web/src/ui/PureTextOverlaySheet.tsx`（`skill-actives-line-*`） | **多绝招武功行文案微冗余**：像 `两仪柔拳` 含 2 招时，每招括号内均重复 `· 装配即上场`；后续可提至前缀写为 `绝招（装配即上场）：柔劲暗涌（耗40内） / 圆转牵丝（100级解锁）`，既更紧凑不折行又能再省数个字节。 |
| `V105-W2-D2-02` | P2 | `apps/mobile-web/src/App.tsx`、`apps/mobile-web/src/store/gameStore.ts` | **极少数冷门提示略偏电报体**：为压包体将 `离页，自动战斗暂停。`、`连续免合保护，切回手操。` 做了精简，语义完全清晰且仅在极端边角触发，非阻断；后续若包体余量更充裕可略润色。 |

---

## 四、签收结论

- **`SIGN-OFF: PASS`**（Wave 2 完整兑现平铺带 `绝` 标签全绝招、战中按需极简「说明」与武学卡绝招归属，4 张真机实拍高水准，包体 `183,177 B <= 183,200 B` 与洁净门禁全绿，放行进入 Wave 3 发版收口）。
