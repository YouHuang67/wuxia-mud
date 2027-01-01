# `wuxia-mud` `v1.1.0` Round 2 全端联合独立交叉 CR #1 终审报告（领域 / 视觉 / 重拍截图 / 文案）

- **审阅角色**：`cr-domain-v2`（独立领域 / 武侠原味 / 视觉与实机截图终审专家）
- **审阅对象**：冻结后合流代码（`#899` Wave 2 R2 前端修复 + `#900` Wave 2.5 R2 引擎加固）及重拍真机截图 `v110-1..5`（`360×780 @ 2x`）
- **审阅方式**：严格只读审阅源码、测试、重拍高清截图与静态卫生全扫（未修改任何业务源码，未运行 `pnpm`）
- **最终结论**：**`SIGN-OFF: PASS (P0 = 0, P1 = 0, P2 = 0)`**

---

## 一、Round 1 问题闭环逐项实证（7/7 100% 关闭）

| 原问题编号 | 对应源码 / 实拍证据 | Round 2 一手复验结果 |
| --- | --- | --- |
| `CR-DOM-W2-P1-01`（战斗说明裁断底部指令区） | `apps/mobile-web/src/styles/tokens.css:99,157,212` + 重拍 `v110-3-combat-stun-injured-symmetry.png` (`191,305 B`) | **CLOSED (PASS)**。`.qd-box` 改为 `flex: 0 1 auto; width: 100%; min-height: 0; max-height: 410px;`，`.sst, .osh` 改为 `flex: 1 1 0`。高清目检重拍 `v110-3`：顶栏对称双卡（`定身 2合 · 无法出招` / `53%` 琥珀 `衣衫染血` / `内伤(满400)` / `679/680 99%` / `定身 1合 · 暂难反击`）、可滚「战斗说明」（`流云疾刺` `20内·自定1合 · 冷2合 · 定身中`）与完整无裁切的 `.cdk`（3 颗虚线绝招按钮 + `跳过本合 / 吸气[aria-disabled] / 自动` + `加力0 / 逃跑[aria-disabled]`）全屏同框清晰展示；同步目检重拍 `v110-1`，探索抽屉布局零回归。 |
| `CR-DOM-W2-P1-02`（`v110-5` 缺 `#861` 门派外功同框验真） | 重拍 `v110-5-skills-sticky-header-and-passive.png` (`185,674 B`) | **CLOSED (PASS)**。高清目检重拍 `v110-5`：吸顶头 `.osh-hd`（`学武【初雪十三式】升至 86 级（+1 级）。`）、`门派武功` 卡片 **`初雪十三式 86级 [剑法] [已装配]   进度 0/7569`**（单行完整，`[已装配]` 零劈字折行；操作行左显 `自练：已追平【基本剑法】（80级），请先升基本剑法`，右直出蓝色可点 `请教`）、`基本功` 与 `学识与被动` 四组一镜同框完美验真。 |
| `CR-DOM-W2-P2-01`（基本功/学识长阻断挤压折出孤立 `· ` 与悬空分号 `；…`） | `apps/mobile-web/src/ui/PureTextOverlaySheet.tsx:506-522` + 重拍 `v110-5` 底部 | **CLOSED (PASS)**。`> 7` 字或带截断的阻断/寻师提示已下置左列 `.sh-inf` 次行 `dm(rawReason ?? shortTag)`。重拍 `v110-5` 实证：`读书识字 60级 · 进度 0/3721 \| 需150两` 维持清爽单行；`驻颜清心录 40级 · 进度 0/1681` 零孤立中点折行，次行完整呈现 **`需拜入【花间阁】；需拜【李清漪】为师`**，零 `；…` 截断。 |
| `CR-DOM-W2-P2-02`（连磋战中停机双括号/重复词/漏报突破） | `apps/mobile-web/src/store/gameStore.ts:495-496,542-560` | **CLOSED (PASS)**。`fmtSparStats(r)` 统一包含 `武功突破：...`；`stopSpar` 剥离尾部 `(?:，切回手操)?[。！]?$` 后以冒号连接 `连磋已停止（${r}）：${fmtSparStats(sr)}，本场已切回手操。`，无叠括号、无重复「切回手操」。 |
| `CR-DOM-W2-P2-03`（连磋底栏 200 合平局漏显 `平Z`） | `apps/mobile-web/src/ui/ContextQuickTextRow.tsx:185,210,229` | **CLOSED (PASS)**。统一通过 `sparWl(r)` 输出 `胜${r.wins} 负${r.losses}${r.draws ? ' 平' + r.draws : ''}`，与终局汇总口径 100% 一致。 |
| `CR-DOM-W25-P2-01`（`clock.ts` 有限时包空括号 `（）`） | `packages/engine/src/clock.ts:423-424` | **CLOSED (PASS)**。已改为 `const metaPart = metaParts.length > 0 ? \`（${metaParts.join(' · ')}）\` : '';`，消除 `银两 +Z两（）`。 |
| `CR-DOM-W25-P2-02`（`v110-deep-bugfixes.test.ts` `dlg_evil_ruffian` 假绿断言） | `packages/engine/tests/v110-deep-bugfixes.test.ts:1030-1045` | **CLOSED (PASS)**。已改为对真实台词子串 `'领柄青钢长剑'` 做未领剑正向包含 + 已领剑反向排除双断言。 |

---

## 二、跨路由 Round 2 文案与体验联动核查（全绿 PASS）

1. **`ADV-W2-P0-01` 游玩态存盘失败可见告警**（`gameStore.ts:652-672,1325-1333`）：写 IDB 失败在游玩态（探索/战斗/对话）同步推入 `replaceKey: 'save_err_notice'` 的可见 `warning` 块（`本地存档写入失败，建议导出存档码备份。`），且打开浮层时不清空未消费 `SAVE_ERR_MSG`，直至关闭浮层或下次 `writeSlot` 成功自动清零；文案清晰直白，零技术黑话。
2. **`ADV-W2-P1-04` `#861` 离场请教指引**（`PureTextOverlaySheet.tsx:418,460-466`）：当门派外功 `isCapBlk`（已追平基本功）且 `!canLearn && sk.teacherHint`（离房/缺潜能/师父已倾囊）时，自动补 ` · 请教：${fmtTeacherShort(sk.teacherHint)}`，彻底消除“离开师父房间后误以为请教也被基本功卡死”的心智盲区。
3. **`ADV-W2-P1-03` 连磋切房/对话保战报**（`gameStore.ts:954-958,1169-1182`）：`sparStopBlk` 跨对话与跨房间保留并置入新房间头下方，玩家中途点人物或挪步不丢累计收益简报。
4. **休整抽屉复用引擎 `buildEnergyPlusCycle`**（`ContextQuickTextRow.tsx:528-530` + `packages/engine/src/queries.ts:797-827`）：传入 `prefix = ''` 精确输出 `'0'` / `'+N'` 档位标签并吸附非标 `fpPlus`，与战中加力体验完全同源。

---

## 三、全仓静态卫生、禁词与冻结终验实证

- **全量改动文件卫生复扫**：PowerShell 实扫 `apps/mobile-web/`、`packages/engine/`、`content/packs/` 共 **57 个**改动/新增文件，`violations = 0`（`0` BOM、`0` CRLF、`0` Emoji、`0` TS `any`、`0` `<svg>/<canvas>/<img>`）。
- **全仓武侠禁词复扫**：扫描全部前端源码、引擎源码及 `anping_town` / `pack2_sects` / `pack3_jianghu_finale` 内容包，`心法|周天|内需|内力需|免耗潜能|免潜能|不可再转投|命中·先手|停手|切磋战后回满` 命中 **`0`** 条。
- **冻结基线复核**：`packages/content-schema/dist/anping-demo.bundle.json` SHA-256 = `bbe50409ecedd22a8b3374c32732b2bcd81912ed871b691e52cb15b646038cb6`（逐字节未动）。

---

## 四、终审签字

- 全部领域语义、武侠原味、玩家体验、360px 视觉布局、5 态高清实机截图与全仓卫生红线均已 100% 闭环验证，无遗留缺陷。
- **`SIGN-OFF: PASS (P0 = 0, P1 = 0, P2 = 0)`**，同意进入 `v1.1.0` 发布与封存流程。
