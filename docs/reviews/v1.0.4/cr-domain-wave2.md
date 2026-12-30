# v1.0.4 Wave 2 独立领域 / 武侠原味 / 极简界面与真机截图审查报告（cr-domain-v2）

- **审查对象**：`v1.0.4` Wave 2（`/ws` 任务 `20261231_v104_web_minimal_skills_and_combat_ux`，分支 `feat/v1.0.4-combat-growth-and-minimal-ui`；依据 `#643`、`#653`、`#656`、`#659`）
- **审查结论**：**`SIGN-OFF: PASS`**（`P0 = 0`、`P1 = 0`、`P2 = 2` 非阻断建议）
- **审查方式**：独立对照用户原痛点截图与 4 张终版 `dist-pwa` `360x780 @ 2x` 真机实拍图逐像素目检，逐行审阅 `PureTextOverlaySheet.tsx`、`ContextQuickTextRow.tsx`、`App.tsx`、`tokens.css`、新增单测 `v104-minimal-skills-and-combat-ux.test.tsx` 与全量中文文案 diff，并独立执行前端单测与洁净/构建门禁。

---

## 一、范围、卫生与独立门禁核验

1. **改动边界核验（`git status --porcelain` / `git diff --stat`）**：
   - Wave 2 严格仅修改 `apps/mobile-web/src/**`（15 个文件）与 `apps/mobile-web/tests/**`（3 个既有单测同步 + 1 个新增 `v104-minimal-skills-and-combat-ux.test.tsx`）。
   - `packages/**`（仅保留已封存 Wave 1 改动）、`content/**`、`package.json`、`pnpm-lock.yaml`、`vite.config.ts`、`scripts/**` 均为 **0 改动**。
2. **文件卫生、文案回退审计与旧黑话清零**：
   - 全部 19 个 Wave 2 变更文件满足：`0 BOM`、`0 CRLF`（统一 LF）、`0 Emoji`、`0 TS any`。
   - 全量审计 11 个精简包体的源码文件中文文案 diff：无任何玩家提示、二次确认、武侠风味、错误引导或 `v1.0.1-v1.0.3` 既有体验回退；`gameStore.ts` 中秘籍研读顺手清除了遗留的 `随后停止：`。
   - 全量扫描 `apps/mobile-web/src/**/*.{ts,tsx}` 遗留黑话与旧冗余词（`潜能速练`、`静心速练`、`随后中断`、`随后停止`、`切磋无掉落`、`仅用基本功`）：**0 命中**。
3. **独立实跑门禁结果**：
   - `wsl-pnpm.sh --filter @wuxia/mobile-web test`：`14 passed (14)`、`75 passed (75)`（含 `v104-minimal-skills-and-combat-ux.test.tsx` 3/3 全绿）。
   - `wsl-pnpm.sh check:cleanroom`：`[CLEANROOM-OK] Scanned 146 file(s) under [packages, apps, content], 0 violations.`
   - `wsl-pnpm.sh check:zero-graphics`：`[ZERO-GRAPHICS-OK] Audited 5 manifest(s) and 94 source/content file(s), 0 violations.`
   - `wsl-pnpm.sh check:pwa-artifacts -- --pwa`：`[PWA-ARTIFACTS-OK] code_gzip9=182669 B (< 184320 B; index-C2gy-qgg.css=4095B, index-bjZpKvjS.js=178574B); world_gzip9=104735 B (<= 262144 B); sw_sri=6/6 sha256 verified (0 mismatches); zod_leaks=0.`（较 Wave 1 净减 **`1,442 B`**，稳居 `<= 182,800 B` 目标线内，距 `184,320 B` 红线余量 `1,651 B`。）

---

## 二、真机实拍图（`360x780 @ 2x`）与玩家体验对照核查

逐张高清目检 `v104-1` 至 `v104-4` 实拍图并与用户原痛点截图对照：

1. **武学页极简 2 区块重构（`v104-1-skills-minimal-2block.png` 对照原痛点截图）**：
   - **彻底根除原屏 6 大痛点**：4 行 `仅用基本功` 冗余墙折叠为底部 1 行极简小字 `其余槽位暂按基本功应敌`；`兵刃 清风剑法 19级` 缺兵器红字 `未生效：缺配套兵刃` 同行右侧直出 **`装备青钢长剑`**（无匹配兵器时回退 `去行囊`）；已删除 `· 潜能 464` 重复展示与 `全部/基本/门派/学识` 4 页签栏；`清风剑法` 卡片彻底删除重复 `卸下`、无意义 `设为招架` 与误导性灰死 `免费自练` 按钮，直接白话点明 `已追平【基本剑法】（19级），请先升基本剑法`；紧接下方 1 张细线 `基本功 · 找师父学，决定门派武功上限` 分组卡在首屏直接呈现 `基本剑法 19级 · 进度 10/400 | 需经验 685` 与 `基本内功 12级 · 进度 5/169 | 请教`。玩家无需翻页、无需切 tab，一屏看清完整因果链并可原地 `请教`。
   - **1A 防静默偷烧潜能护栏（`PureTextOverlaySheet.tsx:822-846`）**：当 `allowPractice` 为真但 `canPractice` 受阻（缺兵器/内力上限不足/有内伤）时，主区绝不静默切换为耗潜能，而是直白提示 `免费自练：{原因}` 并就地给免费解锁入口（如 `装备青钢长剑`），仅在右侧以显式次级按钮 `耗潜能练` 供玩家主动选择。
   - **字号与触控节奏（`tokens.css`）**：`.overlay-sheet` 保持根字号 `var(--font-size-body, 17px)`，`.overlay-inline-btn` 锁定 `var(--font-size-chrome)`（`14px`），标题、正文、操作按钮层次清晰，零溢出、零误触挤压。
2. **人物与行囊去重（`v104-2-character-bag-dedup.png` + `PureTextOverlaySheet.tsx:501-599, 906-1074`）**：
   - 人物页已删除与固定顶栏重复的 `实战经验 · 潜能 · 银两` 行；四维 `敏捷 23（基础20）`、`根骨 22（基础20）` 经 `.nowrap` 完整同排不拆行；整页在 `360x780` 单屏全览且底部留白舒展。
   - 行囊页顶部 `已装备` 保留 `兵器 · 青钢长剑（卸）` 芯片，下方对应物品卡片已消除重复 `卸下` 按钮，同时保留 `inventory-manual-pot-line` 与 `学满 | 升1级`。
3. **切磋历练说明与真实战后成长（`v104-3-spar-npc-and-growth.png`）**：
   - 实打切磋战报清晰展示 Wave 1 结算：`虽未破防，交手亦有所悟：实战经验 +2 · 清风剑法 +2、基本轻功 +1、基本剑法 +1`，顶栏实时由 `1280` 跳升至 `1282`。
   - NPC 抽屉保留 `切磋(不掉血)` 与 `决斗` 原名，下方新增 `切磋可获少量实战经验与招式熟练；决斗恶徒奖励更丰厚`，简洁自然、不占空间。
4. **战中统一药丸与玩法指南同步（`v104-4-combat-pill-and-guide.png` + `PureTextOverlaySheet.tsx:134-147`）**：
   - 战中第 2 行 `加力+4` 与 `收手` 均采用统一 `is-pill` 胶囊按钮，左右对称、无截断。
   - `玩法指南` 第 1、3 卡已同步「基本功决定门派武功上限」「切磋亦长实战经验与招式熟练，越级破防感悟更深」，措辞地道无黑话。

---

## 三、问题清单（分级）

- **P0（阻断）**：0 项
- **P1（需修复后签收）**：0 项
- **P2（非阻断建议）**：2 项

| 编号 | 级别 | 位置 | 问题描述与建议 |
|---|---|---|---|
| `V104-W2-D2-01` | P2 | `apps/mobile-web/src/ui/PureTextOverlaySheet.tsx:694-740` | **已学门派功但全槽位卸空时的视觉占位**：若玩家已学会门派武功但手动点 `卸下` 将全部槽位清空（`equippedSlotRows.length === 0`），区块 1 仅渲染 `上场配招 | 自动配招` 标题行，其下不渲染卡片而直接衔接 `已学武功（N）`。不影响任何功能（右侧已有 `自动配招`，下方门派卡有 `装配`），后续如顺手可补 1 行 `当前均以基本功应敌` 使视觉更完整。 |
| `V104-W2-D2-02` | P2 | `apps/mobile-web/src/ui/PureTextOverlaySheet.tsx:715-727` | **仅装配招架槽时的兵器快捷按钮**：当前一键 `装备${weaponName}` 仅绑定在 `slot === 'weapon' && slotInfo.degraded` 行；极少数情况下若玩家未配兵刃槽、仅将剑法配入招架槽，招架行显示 `未配妥：暂按基本招架` 不附带装剑按钮。属极低频边角且常规配招均含兵刃槽，非阻断。 |

---

## 四、签收结论

- **`SIGN-OFF: PASS`**（Wave 2 极简重构彻底解决用户截图原痛点，1A 防偷烧潜能、武侠白话体验、真机排版、洁净与包体指标全部达标，放行进入 Wave 3 发布准备）。
