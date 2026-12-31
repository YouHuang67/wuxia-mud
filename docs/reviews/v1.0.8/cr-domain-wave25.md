# v1.0.8 Wave 2.5 独立领域 / 战斗视觉主次 / 三态真机截图审查报告

- **审查角色**: `cr-domain-v2`（独立领域 / 武侠原味 / 玩家体验 / 视觉与截图 CR 专家）
- **审查对象**: `v1.0.8` Wave 2.5（`/ws` 任务 `20261231_v108_combat_status_hierarchy`，`rev=3`，分支 `feat/v1.0.8-prominent-wuxia-guide`）
- **需求依据**: 群板 `#793`（将战斗中双方气血/内力/状态面板升格为大而醒目的视觉主体，将战斗过程降格为紧凑柔色的次要补充，三态 `360x780 @ 2x` 真机自渲染验证，适配三主题、0 图形/0 Emoji、严守 `< 184,320 B` 包体硬顶）
- **审查日期**: 2026-12-31
- **最终结论**: **`SIGN-OFF: PASS`**（`P0 = 0`、`P1 = 0`、`P2 = 1` 非阻塞包体余量提醒）

---

## 1. 范围边界、编码卫生与独立门禁复跑（一手证据）

### 1.1 范围边界与卫生

- **严格白名单核验**：`content/`、`pnpm-lock.yaml`、`apps/mobile-web/vite.config.ts`、`package.json`、`CHANGELOG.md` 均 **0 diff**；Wave 2.5 源码修改严格限于 `PureTextStatusHeader.tsx`、`PureTextScrollStage.tsx`、`TextBlockView.tsx` 与 `tokens.css` 4 个授权文件。
- **公共样式与编码卫生**：`tokens.css:174-181` 完整保留 `.span-emphasis`、`.span-accent`、`.span-damage`、`.span-heal`、`.span-warning`；全部受检 6 份 Wave 2.5 源码与测试文件均为 **UTF-8 无 BOM（`bom=False`）、LF（`crlf=False`）、`0` Emoji、`0` TS `any`**。

### 1.2 WSL 独立测试与门禁复跑（退出码 `0`）

| 门禁项 | 一手实跑结果 | 结论 |
| --- | --- | :---: |
| `./scripts/wsl-pnpm.sh --filter @wuxia/mobile-web test` | **`18 passed (18)`，`92 passed (92)`**（含 `v108-prominent-wuxia-guide.test.tsx` 3/3、`v107` 6/6、`v106` 4/4、`cr-round1-regressions` 7/7） | PASS |
| `./scripts/wsl-pnpm.sh check:cleanroom` | `[CLEANROOM-OK] Scanned 154 file(s) under [packages, apps, content], 0 violations.` | PASS |
| `./scripts/wsl-pnpm.sh check:zero-graphics` | `[ZERO-GRAPHICS-OK] Audited 5 manifest(s) and 95 source/content file(s), 0 violations.` | PASS |
| `./scripts/wsl-pnpm.sh check:pwa-artifacts -- --all` | `[PWA-ARTIFACTS-OK] code_gzip9=184294 B (< 184320 B; index-CV_5ryib.css=4119B, index-N2B8XgG9.js=180175B); world_gzip9=104735 B (<= 262144 B); sw_sri=6/6 sha256 verified (0 mismatches); zod_leaks=0.` / `[CAP-ARTIFACTS-OK] sw_files=0; total_files=5.` | PASS |

---

## 2. 三张 `360x780 @ 2x` 真机截图高分逐张目检与体验评估

亲自以高分辨率逐张审阅 `v108-screenshots/` 下 3 张真实渲染图，视觉主次与玩家战局可读性较改造前发生质的飞跃：

1. **`v108-4-combat-versus-clarity.png`（常规对攻态）**：
   - **视觉主位一眼掌控**：`[我]` 卡（左 `4px` 青玉 `--hl` 竖边 + `20x20` 印章 + `你 清风剑法` + 右 `数处淤青`）以 `18px` 大号等宽粗体醒目展示 **`气血 582/709`（`82%`）** 配 `10px` 圆角青玉粗血条，下方紧接 **`内力 2093/2436`（`86%`）** 配 `6px` 黛蓝 `--lnk` 内力条；`[敌]` 卡（左 `4px` 朱红 `--dmg` 竖边 + `20x20` 印章 + `周教头 平平常常` + 右 `数处淤青`）醒目展示 **`气血 572/680`（`84%`）** 配 `10px` 朱红粗血条。
   - **战报降格清爽不抢戏**：`.sst.is-combat` 降至 `13px / 1.48` 柔色 `--ink2` 紧凑注脚，保留 `2px` 敌我彩边与深墨招式头、彩色扣血高亮，两回合过招（`└ 周教头：气血 -108 （剩 572/680 · 你耗内 27）` 与 `└ 【你】受创：气血 -71 （剩 582/709 · 敌耗内 20）`）全部单行收齐、零尾字孤行，上下呼吸留白极舒适。
2. **`v108-5-combat-stun-debuff.png`（重创 + 停手定身，精准复现用户原图痛点）**：
   - 玩家血量跌至 `334/709`（`47%`），血条与百分比自动切换至琥珀警示色（`31~60%` `.is-w`），右上角伤势切为 `衣衫染血`；
   - 最关键的 **`停手 2合 · 无法出招`** 独立成行渲染为实底高对比朱红药丸（`.hcb`），0.2 秒即可与底栏 `定身中` / `跳过本合` 建立清晰因果对应，彻底根治原图“11px 挤在角落看不清为何不能出招”的痛点。
3. **`v108-6-combat-crit-multistatus.png`（残血危急 + 内伤 + 多态药丸极限压力场景）**：
   - `[我]` 卡血量 `185/530`（`26% <= 30%`）触发右上实底 `气血危急` 红标（`combat-self-crit-badge`），气血数字/百分比/10px 粗血条同步转朱红，下方 5 枚高对比药丸自然折为两行工整排布（`停手 2合 · 无法出招` / `缴械 2合` / `中毒 3合` / `破防 2合` / `内伤(满709)`）；
   - `[敌]` 卡 `215/580`（`32%`）显 `鲜血淋漓` + `内伤(满680)` + 独立行 `定身 1合 · 暂难反击` 与 `破防 2合`；
   - 极限叠满双方 7 枚状态药丸后，全屏依然零横向溢出（`scrollWidth=360`）、零裁切、紧凑战报与底部操作区完整可见。

---

## 3. 交互细节与三主题兼容性核查

- **丝血不空条保护**（`PureTextStatusHeader.tsx:148`）：`Math.min(100, Math.round((cur * 100) / full) || 1)` 确保存活残血至少保留 `1%` 可见血条，不出现“还活着血条已全空”的错觉。
- **战后抉择可读性保护**（`tokens.css:309`）：`.is-combat .i-pc { font-size: 14px; line-height: 2.1; color: var(--ink); }` 保证战报降格为 `13px --ink2` 时，决斗战后「饶命 / 击杀」选项按钮依旧清晰醒目易点。
- **三主题零新增变量兼容**（`tokens.css:119-138`）：血/内条与药丸边框全部基于 `--hl / --acc / --dmg / --lnk / --df / --dt / --bgp / --bg2 / --bg3 / --ln` 及 `border: 1px solid` 继承 `currentColor`，天然适配 `paper` / `night` / `terminal` 三主题，且 `svg/canvas/img = 0`。

---

## 4. 问题分级清单（P0 / P1 / P2）

- **P0（阻断）**: 0 项。
- **P1（需改）**: 0 项。
- **P2（非阻塞观察提醒）**: 1 项。
  - **`[V108-W25-D2-01]` 包体余量已收窄至 `26 B`**（`code_gzip9 = 184,294 B < 184,320 B`）：Wave 3 升版 `1.0.7 -> 1.0.8` 字符等长且只改版本号，理论上字节波动极小（数个字节内），但因余量仅 `26 B`，请发版阶段 `build:pwa` 后务必实核 `check:pwa-artifacts -- --all` 仍严格 `< 184,320 B`（若因 Huffman 表微扰触碰红线，再就地微压几字节即可）。本阶段实测已达标，不阻断签收。

---

## 5. 最终签收意见

`v1.0.8` Wave 2.5 精准落实了“对战双方气血/内力/状态面板大而醒目居主位、战报文字清爽紧凑作次要补充”的核心体验诉求；三态真机截图均呈现出极高可读性与层次美感，全部单测、Cleanroom、Zero-Graphics 及 PWA/Cap 产物门禁一次实跑全绿。

**领域与视觉体验 CR 结论：`SIGN-OFF: PASS`**，建议封存 Wave 2.5 并进入 `v1.0.8` 统一发版冻结阶段。
