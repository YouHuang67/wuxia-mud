# v1.0.8 统一发版独立领域 / 文档 / 需求全覆盖终审报告

- **审查角色**: `cr-domain-v2`（独立领域 / 武侠原味 / 玩家体验 / 文档与截图 CR 专家）
- **审查对象**: `v1.0.8` Wave 3 统一发版冻结（`/ws` 任务 `20261231_v108_release_and_verify`，`rev=6`，合入 Wave 1 + Wave 2 + Wave 2.5 全量交付，分支 `feat/v1.0.8-prominent-wuxia-guide`，基线 `main` `eacf7d4` = `v1.0.7`）
- **审阅范围**: `CHANGELOG.md`、`docs/reviews/v1.0.8/v108-acceptance-report.md`、三大需求全覆盖对账、5 份 `package.json`、`packages/engine/src/save.ts`、产物体内 `"1.0.8"` 字符串、禁区零改动、编码卫生及 WSL 门禁与 `/ws` 盘面复核
- **审查日期**: 2026-12-31
- **最终结论**: **`SIGN-OFF: PASS`**（`P0 = 0`、`P1 = 0`、`P2 = 0`）

---

## 1. 对外文档与三大需求全覆盖审阅（一手核实）

### 1.1 `CHANGELOG.md`（`L10-26`，`34,578 B`）

- **结构与卫生**：遵循 Keep a Changelog 规范，置于 `## [Unreleased]` 之下、`## [1.0.7]` 之上，UTF-8 无 BOM（`bom=False`）、LF（`crlf=False`）、`0` Emoji（`emoji=0`）。
- **三大交付 100% 精准覆盖且与引擎/实测口径一致**：
  1. **经典武侠口诀式《玩法指南》与 5 处显眼直达入口**：准确记录 6 卡 17 条引擎真源口诀（四维每 10 级 `+1` 与敏捷加命中/脱战、道德 `128` 分界、威力 `门派 + 基本功÷2`、气血 `100 + 内力上限÷4 + 年龄加成`、加力上限 `内功有效等级÷2` 与剩余内力 `÷20` 上限 `+150`、兵刃折算 `÷6`、不限时真时挂机）及 5 处零拥挤直达入口；
  2. **手动实战潜能激励与前期悬赏潜能平滑对齐**：准确记录单一出口防双发、切磋与非胜决斗 `0.45x` 联动潜能（继承 180s 熟悉衰减、Lv1 防自杀 `exp <= 6 / pot <= 3`、切磋 0 银两/0 掉落）、决斗胜 `max(原潜能奖励, round(经验 * 0.65))`、` · 潜能 +N` 战报与 `+ 18 * tierLv` 悬赏潜能平滑补强（`Lv 10~60` `+31.3%~+98.4%`、`Lv 200` `+6.2%`、`Lv 240` `+4.6%`、`Lv 30~240` 1h 折合 `5.68~11.47h`）；
  3. **战斗界面视觉主次重构**：准确记录 `[我]`/`[敌]` 双阵营卡主体（`20x20` 印章、`18px` 大号气血/百分比、`10px` 三色粗血条含丝血 `1%` 保底、`6px` 内力条、去冗余 `(加力N)`、敌名旁轻贴境界、独立行高对比状态药丸）、战报降格 `13px / 1.48` 柔色紧凑注脚（`2px` 敌我彩边、防孤字折行、保留战后饶杀 `14px` 按钮）与三主题兼容，以及升版 `1.0.8`、`SaveEnvelope v1` 旧档兼容、`content/**` 与 `pnpm-lock.yaml` 0 改动和 `< 184,320 B` 红线。
- **文风与串号**：直白准确、0 黑话/0 夸大/0 旧版本串号。

### 1.2 `docs/reviews/v1.0.8/v108-acceptance-report.md`（`L1-109`，`16,925 B`）

- **内容完整性与一致性**：完整汇总 Wave 1 / Wave 2 / Wave 2.5 / Wave 3 交付、`Lv 10..240` 数值折算表、3 态战斗占屏比实测表、6/6 双模型首轮 `PASS` 闭环矩阵、11 项 WSL 门禁一手指标及全部 6 张 `360x780 @ 2x` 真机截图索引（`v108-1..6.png`），所有数值与我方多轮独立复测完全一致，UTF-8 无 BOM / LF / `0` Emoji。

---

## 2. 版本单一真源、范围边界与独立门禁复核（一手证据）

| 核查项 | 一手实测结果 | 结论 |
| --- | --- | :---: |
| 5 份 `package.json` 版本号 | 根、`packages/content-schema`、`packages/engine`、`apps/cli-runner`、`apps/mobile-web` 全部 `"1.0.8"` | PASS |
| `packages/engine/src/save.ts` | `CURRENT_SAVE_SCHEMA_VERSION = 1`，`ENGINE_VERSION = '1.0.8'`（`v0.1.2 ~ v1.0.7` 旧档 100% 兼容） | PASS |
| 禁区零改动 | `git diff --stat -- pnpm-lock.yaml content/` 为空（`0` 改动） | PASS |
| 产物体内版本号字符串 | `dist-pwa/assets/index-BTn-Gjf-.js` 与 `dist-cap/assets/index-BTn-Gjf-.js` 均 raw `522,833 B`，命中 `"1.0.8"` x 2、`"1.0.7"` x 0 | PASS |
| Wave 3 全部 11 份受检文件编码卫生 | `CHANGELOG.md`、`v108-acceptance-report.md`、5x `package.json`、`save.ts` 及 3 份引擎测试全部 `bom=False, crlf=False, emoji=0`（`hygiene_bad=0`） | PASS |
| `./scripts/wsl-pnpm.sh check:cleanroom` | `[CLEANROOM-OK] Scanned 154 file(s) under [packages, apps, content], 0 violations.` | PASS |
| `./scripts/wsl-pnpm.sh check:zero-graphics` | `[ZERO-GRAPHICS-OK] Audited 5 manifest(s) and 95 source/content file(s), 0 violations.` | PASS |
| `./scripts/wsl-pnpm.sh check:pwa-artifacts -- --all` | `[PWA-ARTIFACTS-OK] code_gzip9=184294 B (< 184320 B; index-BTn-Gjf-.js=180175B, index-CV_5ryib.css=4119B; 升版增量 0 B); world_gzip9=104735 B; sw_sri=6/6 sha256 verified (0 mismatches); zod_leaks=0.` / `[CAP-ARTIFACTS-OK] sw_files=0; total_files=5.` | PASS |
| `ws.py doctor` & `ws.py board --check` | `Doctor OK: 0 errors, 0 warnings.` / `BOARD.md is in sync.` | PASS |

---

## 3. 问题清单与终审签收

- **P0（阻断）**: 0 项。
- **P1（需改）**: 0 项。
- **P2（观察）**: 0 项（Wave 2.5 P2 余量提醒已通过本次 `1.0.8` 实构建确认 `0 B` 增量并稳守 `184,294 B < 184,320 B` 闭环）。

**`v1.0.8` 统一发版独立领域 / 文档 / 需求全覆盖终审结论：`SIGN-OFF: PASS`**。准予封存 Wave 3（达成 `56/56 Sealed 0444`）、洁净提交、快进合入 `main`、打标 `v1.0.8` 并推送上线。
