# v1.0.6 Wave 2 独立领域 / 武侠白话简洁度 / 排版美感与 6 图真机审查报告（cr-domain-v2）

- **审查对象**：`v1.0.6` Wave 2（`/ws` 任务 `20261231_v106_web_entry_slots_and_special_ux`，分支 `feat/v1.0.6-entry-slots-and-special-ux`；依据 `#709`、`#719`、`#723` 与 `docs/reviews/v1.0.6/requirements-spec.md`）
- **审查结论**：**`SIGN-OFF: PASS`**（`P0 = 0`、`P1 = 0`、`P2 = 2` 非阻断排版微调建议）
- **审查方式**：独立高清逐像素目检全部 6 张终版 `dist-pwa` `360x780 @ 2x` 真机实拍图（`v106-1..6`），逐行审阅 `VersionUpdateBar.tsx`、`CharacterCreateView.tsx`、`tokens.css`、关键 `R1~R6` UI 锚点及 `v106-entry-slots-and-special-ux.test.tsx`，并独立执行前端全量单测、禁词扫描与洁净/构建门禁。

---

## 一、范围、卫生与独立门禁核验

1. **改动边界核验（`git status --porcelain` / `git diff --stat -- apps/mobile-web/`）**：
   - Wave 2 严格仅修改/新增 `apps/mobile-web/src/**`（17 份源码，含唯一共享组件 `VersionUpdateBar.tsx`）与 `apps/mobile-web/tests/**`（4 份既有测试同步 + 1 份新增 `v106-entry-slots-and-special-ux.test.tsx`）。
   - `packages/**`（仅保留已封存 Wave 1）、`content/**`、`vite.config.ts`、`scripts/**`、`package.json`、`pnpm-lock.yaml` 均为 **0 改动**。
2. **文件卫生与禁词清零**：
   - 全部 22 份 Wave 2 文件满足：`0 BOM`、`0 CRLF`（统一 LF）、`0 Emoji`、`0 TS any`。
   - 全量扫描 `apps/mobile-web/src/**/*.{ts,tsx}` 禁词（`内需`、`内力需`、`招式熟练`）：**0 命中**。
3. **独立实跑门禁结果（WSL `Ubuntu-24.04`，exit 0）**：
   - `wsl-pnpm.sh --filter @wuxia/mobile-web test`：`16 passed (16)`、`83 passed (83)`（含 `v106-entry-slots-and-special-ux.test.tsx` 4/4 全绿）。
   - `wsl-pnpm.sh check:cleanroom`：`[CLEANROOM-OK] Scanned 151 file(s) under [packages, apps, content], 0 violations.`
   - `wsl-pnpm.sh check:zero-graphics`：`[ZERO-GRAPHICS-OK] Audited 5 manifest(s) and 95 source/content file(s), 0 violations.`
   - `wsl-pnpm.sh check:pwa-artifacts -- --pwa`：`[PWA-ARTIFACTS-OK] code_gzip9=183491 B (<= 183500 B < 184320 B; index-CFcMtshF.css=4282B, index-DN_3yllm.js=179209B); world_gzip9=104735 B; sw_sri=6/6 sha256 verified (0 mismatches); zod_leaks=0.`

---

## 二、6 张 `360x780 @ 2x` 真机实拍图与 `R1~R6` 体验核查

1. **有档登录选档 Hub（`v106-1-login-hub-multi-slots.png`，`R4 + R5 + R6`）**：
   - 有档冷启直落清爽选档 Hub（`武侠文字坛 / 安平镇 · 本地存档 2/4`），按 `savedAt` 降序首卡（`【档位2】青衫客 · 江湖初客 · 不足挂齿 · 安平武馆`）突出主按钮 **`继续江湖`**，次卡（`【档位1】苏轻烟 · 花间阁 · 不堪一击 · 悦来客栈`）紧凑配 `继续 / 删除`；
   - 彻底告别旧版默认摊开整个捏人属性表的喧宾夺主感；下方并排 `+ 新建侠客` / `导入存档码` 及共享版本卡片 `当前版本 v1.0.5 | 检查更新`，整屏疏朗端正。
2. **新建侠客子视图（`v106-2-login-create-mode.png`，`R5 + R6`）**：
   - 顶部清标 `新建侠客 / 存入【档位3】` 与 `← 返回选档`，让玩家落笔前就明知自动落入空闲档位、绝不覆写老角色；4/4 满槽时显式选槽 + 400ms 二次确认 + `future_locked` 禁选护栏清晰闭环。
3. **单绝招 0 内力战斗与点击引导（`v106-3-combat-single-special-0fp.png`，`R1 + R2`）**：
   - 顶栏实显 `内 0/0`（探索态 0 内力仍保持隐藏，零噪音）；
   - 底部单绝招彻底根治原反馈图 2 中满宽白框 `200px` 空洞与割裂感：统一暖纸底 + **虚线边框**表达“暂不可施放但可点击看原因”语义 + 居中聚合 **`[绝] 流云疾刺 内力0/20`**（彻底消灭 `内需` 黑话）；
   - 实点后主舞台原位呈现醒目暖朱色一步白话指引：`【流云疾刺】施放需 20 内力（当前 0/0）：战后在「武学」装配内功心法，再去「休整 → 打坐修内」修出内力即可施放。`（0 IDB 写盘、退出回看态自动滚底）。
4. **4 绝招网格与战中说明用法（`v106-4-combat-multi-specials-and-help.png`，`R1 + R2`）**：
   - 2×2 网格中不可用招（虚线 `内力50/55`、`需120级`）与可用招（实线 `35内·免`、`42内·免`）层次分明、零截断；
   - `战斗说明` 顶部新增简洁 1 句白话用法：`用法：在「武学」装配门派武功自动上场，内力够即点施放；缺内力战后「休整→打坐修内」（点虚线招可看缺项）。`
5. **战后武功进度白话化与极简内力引导（`v106-5-post-combat-progress-and-fp-hint.png`，`R3 + R1`）**：
   - 战后结算清晰呈现 `未能破开护体，过招亦有体悟：实战经验 +20 · 武功进度（免耗潜能）：清风剑法 +4、基本剑法 +1`；NPC 切磋说明与玩法指南同步消除「招式熟练」残留；
   - 探索底行自然给出 `提示：绝招需内力，点「周教头」学「归元吐纳功」…`，简洁不弹窗。
6. **游戏内「更多」切换角色与共享检查更新（`v106-6-more-switch-and-update.png`，`R4 + R6`）**：
   - 与登录页复用唯一 `VersionUpdateBar` 组件；4 项主菜单保持原貌，底部新增清爽全宽 `切换角色（返回登录页）`，在 `17px` 字号下严守一屏零纵滚（`sh=ch=673`）。

---

## 三、问题清单（分级）

- **P0（阻断）**：0 项
- **P1（需修复后签收）**：0 项
- **P2（非阻断排版微调建议）**：2 项

| 编号 | 级别 | 位置 | 问题描述与建议 |
|---|---|---|---|
| `V106-W2-D2-01` | P2 | `v106-2-login-create-mode.png`（`CharacterCreateView.tsx:241`） | **新建页「（已满）」孤字折行**：360px 宽下右侧有 4 个预设按钮（`均衡 刚猛 轻灵 高悟`），左侧 `初始属性 80/80（已满）` 在 `（已` 与 `满）` 间折行。后续可在 `初始属性 80/80` 后省去 `（已满）` 或加 `.nowrap` 紧缩，不影响操作与可读性。 |
| `V106-W2-D2-02` | P2 | `v106-5-post-combat-progress-and-fp-hint.png`（`queries.ts:2231`） | **探索底行内力提示尾部 4 字省略**：单行省略号栏在 360px 宽下对 `提示：绝招需内力，点「周教头」学「归元吐纳功」即可开启打坐修内` 末尾省略为 `即可开启...`（核心动作「点周教头学归元吐纳功」已完整露出），后续可微缩为 `点「周教头」学「归元吐纳功」打坐修内` 避免省略号。 |

---

## 四、签收结论

- **`SIGN-OFF: PASS`**（Wave 2 完整高质量落地 `R1 ~ R6`，6 张真机图排版美观克制、武侠白话零黑话、包体 `183,491 B <= 183,500 B` 与全门禁全绿，放行进入 Wave 3 升版 `1.0.6` 发版收口）。
