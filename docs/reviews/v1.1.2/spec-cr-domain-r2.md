# `wuxia-mud` `v1.1.2` 冻结规格书独立交叉终审报告（Spec CR Round 2 — 领域 / 英雄坛原味 / UX）

- **审查角色**：`v111-cr-domain`（独立领域 / 英雄坛原味 / UI 视觉与文案交叉审查员，严格只读全部源码与内容 YAML）
- **审查对象**：[v112-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.2/v112-design-spec.md)（`#972`，`46,297 B`），对照 R1 审查清单 [cr-domain-progression-r1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.2/cr-domain-progression-r1.md)（`#965`）与 `main @ 131ea86` 一手内容包 [wuxia-world.bundle.json](file:///D:/projects/wuxia-mud/packages/content-schema/dist/wuxia-world.bundle.json)
- **签字结论**：**`SPEC-SIGN-OFF: PASS (P0=0, P1=0)`**

---

## 一、`#965` 全部 `4×P1 + 3×P2` 闭环逐项核验表

| R1 编号 | 级别 | 审查要求 | `v112-design-spec.md` 落地核验 | 状态 |
| :--- | :---: | :--- | :--- | :---: |
| **`V112-PROG-DOMAIN-P1-01`** | **P1** | 废除冲突的双套多修增速，统一为单真源 `computeCrossSectMastery` 且不放大经验 | §2、§3.1、§3.3、§3.5 彻底删除独立 `M_breadth` 与悬赏重复 `k_extra`/`b_boost`，全仓唯一多修真源为 `computeCrossSectMastery()`（`lv >= 20` 剔除同系主修），全游戏统一讲清「博采众长 / 武学底蕴」单一概念 | **CLOSED** |
| **`V112-PROG-DOMAIN-P1-02`** | **P1** | 修正「未装门派武学」口径矛盾为「兼修余功 N 门」；人物 1~2 行省 `+0`、武学 1 行不重复、挂机 `· 博采+X%` | §5.1~5.2 全面采用诚实用词 `兼修余功 N 门`（简写 `兼修N门`）；人物页 `masteryLines` 1~2 行仅印 `>0` 项（单派 `0` 噪音）；武学页 `masterySkillLine` 极简 1 行 `.soft-card`；挂机速率行括号追加 5 字短标 `· 博采+X%` | **CLOSED** |
| **`V112-PROG-DOMAIN-P1-03`** | **P1** | 隔离兵刃底蕴悟性对 `expPerHour` 的隐性放大，并在 `ui_guide` 补白话武侠释义 | §3.3 明确 `intForExp = Math.max(0, d.int - d.mastery.int)` 彻底守住单派与五派 `expPerHour` 严格 `0%` 变动（且验算表 `Lv 245/255` 精确核实）；§4.2 `ui_guide` 补入「内功厚根骨血内、轻功增敏捷、拳脚长臂力、百兵通招增悟性」，0 B `code_gzip9` | **CLOSED** |
| **`V112-PROG-DOMAIN-P1-04`** | **P1** | 解除 `Lv 245 -> 255` 终极十级内功与轻度玩家百小时死墙 | §4.1 在保留实战 `levelScale` 的同时，将楚寒江 8 基本功（`250->255`）、6 派掌门各 4 门核心武学（`245->255`）及 5 本逍遥秘籍基本功与 4 门 T3 绝学（`245/250->255`）延展至 `255`；一手核对 `wuxia-world.bundle.json` 全部 NPC/秘籍/武学 ID 与保留边界（`zhuyan_art 245` / `xiayi_lore 200` / `liufeng_step 220` / `shixue_jin 150` / 掌门基本功 `180` / 清霜短刀 `180`）100% 准确无误，且 `0` 碰 `anping-demo` | **CLOSED** |
| **`V112-PROG-DOMAIN-P2-01`** | **P2** | 补齐第三性别 `gender = 2`（「隐匿」）满修公平对照表 | §5.3 完整固化三性别对账表（隐匿 27 门 / 23 余功享 `+11/+11/+11/+11`、`+221/+589`、`+22%/+15%`、`97.6%` 满配收益）并在 §7.1 纳入强制单测 | **CLOSED** |
| **`V112-PROG-DOMAIN-P2-02`** | **P2** | 清理历史废弃内功旧称并保持卫生合规 | 一手扫描 `v112-design-spec.md`（`46,297 B`）：`BOM=False, CRLF=0, Emoji=0, BANNED=[]`，全篇统一使用「内功」，零历史禁词与洁净室黑名单词 | **CLOSED** |
| **`V112-PROG-DOMAIN-P2-03`** | **P2** | 保持安平日常与六岭宝匣克制 | §4.3 明确锁定安平打工、六岭宝匣、读书识字 180 级与学费、门派门规与锻造配方原样不动 | **CLOSED** |

---

## 二、附加非阻塞实现备忘（供 `v1.1.2` Wave 1/2 开发参考，不阻断 Spec 冻结）

1. **极早期单门 T1 非内功余功（`lv 20..26`）双页一致护栏（§5.1）**：
   - 当玩家仅有 1 门 `T1` 非内功余功且等级在 `20..26` 级（$S_c \in [12, 15.6]$）时，四维与潜能凹饱和向下取整均暂为 `0`（人物页 `masteryLines` 为空不渲染）。建议 `queries.ts` 在拼装武学页 `masterySkillLine` 时以 `masteryLines.length > 0` 为显隐前提（或仅在 `masteryLines.length > 0` 时写「已汇入人物四维血内」），避免武学页提示已汇入但人物页暂无底蕴行的小错位。
2. **锚定 `main @ 131ea86` 的行号与包体余量对齐（§5.2 & §6.1）**：
   - `v1.1.1` 已正式发版落盘，当前 `PureTextOverlaySheet.tsx` 内功预览 `computeFullFp` 位于 `L444`（原草案注 `L441`）、`skills-list-header` 位于 `L419`；
   - `v1.1.1` 终版实测 `code_gzip9 = 183,791 B`（距 `184,320 B` 硬上限余 `+529 B`），本规格书 `<= +450 B` 增量预算仍可落于硬上限之内（`184,241 B < 184,320 B`），执行时保持 §1.2 `RL-07` 的随波等价瘦身纪律即可。

---

## 三、终签结论

- **阻断项统计**：`P0 = 0`，`P1 = 0`，`#965` 全 7 项（`4×P1 + 3×P2`）`7/7 CLOSED`。
- **正式签字**：**`SPEC-SIGN-OFF: PASS (P0=0, P1=0)`**，同意冻结 `v1.1.2` 设计规格书并基于 `main @ 131ea86` 启动 `v1.1.2` 实现。
