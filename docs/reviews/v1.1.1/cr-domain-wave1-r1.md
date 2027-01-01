# `wuxia-mud` `v1.1.1` Wave 1 独立交叉审查报告（Domain / 英雄坛原味 / 内容 YAML / 卫生 CR）

- **审查轮次**：Wave 1 Round 1 独立交叉 CR（`#942`）
- **审查对象**：`#939`（`v111-wave1-dev` 于分支 `feat/v1.1.1-skills-ui-combat-ai` 对 `packages/content-schema/**`、`content/packs/**`、`packages/engine/**`、`scripts/check-balance.mjs` 的全部交付）
- **审查人**：`v111-cr-domain`（严格只读产品源码与内容 YAML，0 源码改动）
- **签字结论**：**`SIGN-OFF: PASS (P0=0, P1=0, P2=0)`**

---

## 一、核验结论总览（全量一手实证）

| 审查维度 | 核验依据（一手命令 / 源码行号） | 实测结果 | 判定 |
| :--- | :--- | :--- | :---: |
| **1. 文件白名单与 `anping-demo` 字节冻结** | `git diff --stat main`、`git diff main -- ...`、`Get-FileHash SHA256` | `apps/mobile-web/**`、`content/core/**`、`content/packs/anping_demo/**`、`pnpm-lock.yaml`、`vite.config.ts`、`package.json` 全部 **0 改动**；`anping-demo.bundle.json` SHA-256 锁定 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（**0 字节 diff**，8 门武学 / 1 绝招 / 无 `ui_guide` 键） | **PASS** |
| **2. 26 -> 52 正统武侠绝招全量核验** | [anping_town/patches.yaml](file:///D:/projects/wuxia-mud/content/packs/anping_town/patches.yaml)、[anping_town/skills.yaml](file:///D:/projects/wuxia-mud/content/packs/anping_town/skills.yaml)、[pack2_sects/skills.yaml](file:///D:/projects/wuxia-mud/content/packs/pack2_sects/skills.yaml)、[pack3_jianghu_finale/skills.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/skills.yaml)、[wuxia-world.bundle.json](file:///D:/projects/wuxia-mud/packages/content-schema/dist/wuxia-world.bundle.json) | `37/37` 门非基本武学覆盖，共 **`52` 招**（Tier A `25` + Tier B `归元固气`）；全部 `26` 个新招 ID / 招名 0 重复，**`26/26` 严格 4 汉字**（八卦空手定稿 `定岳双推` 已精准落地）；`26/26` `desc` 与实装数值（含 5 招平衡微调）100% 一致；`26/26` `cast_prose` 占位符（`{attacker}/{target}/{part}/{weapon}`）0 错配 | **PASS** |
| **3. 平衡微调与归墟双绝合理性** | [pack3_jianghu_finale/npcs.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/npcs.yaml#L1660-L1756)、实跑 `content:balance-check` | `npc_p3_guixu_mingxin` 气血 `3000 -> 3750` 与同级归墟 Boss `npc_p3_guixu_shadow`（`3750`）严格对称；实跑 **`680` 场 0 平局 (0.00%) / 0 异常**；`Gate-M4` 7 派 DPS 偏差 `-12.7% ~ +15.5%` 全在 `±18%` 内；归墟双绝 `avgRounds` 分别为 `13.3` / `12.9`，`Gate-M6A` 70 场胜率 `95.7%`、`sparInhales = 15`、`avgSparMinFp = 85.2%` | **PASS** |
| **4. `ui_guide` 逐字一致性** | 对比 [VersionUpdateBar.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/VersionUpdateBar.tsx#L182-L212) 与 [wuxia-world.bundle.json](file:///D:/projects/wuxia-mud/packages/content-schema/dist/wuxia-world.bundle.json) `.ui_guide` | 逐字符精确比对 **`exactEqual = True`（`792 === 792` 字符，0 增删差异）**；`anping-demo.bundle.json` 不含 `ui_guide` 键（`demoHasUiGuide = False`） | **PASS** |
| **5. `deriveSkillTier`、静态排序与 `#937` 回稳前缀** | [queries.ts](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L100-L165)、[queries.ts](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L700-L721)、[queries.ts](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L1177-L1216)、[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L654-L662)、[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1036-L1046)、[v111-combat-ai-and-risk-guards.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v111-combat-ai-and-risk-guards.test.ts#L133-L135)、[v111-combat-ai-and-risk-guards.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v111-combat-ai-and-risk-guards.test.ts#L538-L603) | 全 49 门分布精确为 **`9 基础 / 6 入门 / 14 上乘 / 20 绝学`**（`anping-demo` 为 `6/2/0/0`）；武学页与 19 师父抽屉全端统一 `T0` 经典序（`basic_force -> basic_unarmed -> basic_sword/blade/staff/whip -> basic_dodge -> basic_parry -> skill_literacy`）；`buildFrameSnapshot` 严格使用 `pushStun(enemyName, ...)` 输出 `${enemyName}回稳(${imm}合)`（单测显式验真 `'玄微真人回稳(1合)'` 且不含 `'敌回稳(1合)'`）；`COMBAT_STATUS_META` 与引擎内全部解包中文标签表（`bounty.ts` / `conditions.ts` / `forge.ts` / `queries.ts` / `state-utils.ts`）0 错字、0 术语漂移 | **PASS** |
| **6. 洁净室、零图形与文件字节卫生** | 实跑 `check:cleanroom`、`check:zero-graphics` 及 31 个改动/新增文件字节全扫 | `check:cleanroom` **162 文件 0 违例**；`check:zero-graphics` **5 manifest / 96 文件 0 违例**；31 个源码/内容/测试文件 **0 BOM / 0 CRLF / 0 Emoji / 0 `any` / 0 历史废弃术语** | **PASS** |

---

## 二、26 招新绝招与 5 项平衡微调专项复核

1. **原味骨架与成长顺滑度**：
   - **安平开荒（3 招）**：`崩拳破势`（lv10 / 12内 / cd2 / 破防-8 无自定）、`燕掠轻身`（lv15 / 15内 / cd3 / 免合闪+14）、`归元固气`（lv15 / 18内 / cd4 / 免合防+14），完全贴合新手 Lv15 约 `220` 内力池，既打破开荒单招定锚，又保留 `流云疾刺`/`劈山直拳` 的高爆发自定身博弈；
   - **六派与逍遥散人（23 招）**：所有双招武学均按「低解锁级铺垫招 -> 高解锁级爆发/控制招」排列，同派轻功与内功状态零重叠，成功激活引擎既有 6 项沉睡机制（持续破防、降攻、迟缓破闪、乏力削劲、疾行提速、强化内伤），且八卦门空手第 2 招已按 Spec v1.1 定名为 **`定岳双推`**（`裂/定/踏/镇` 四键首字互异）。
2. **5 招平衡微调核验（对照实跑 `Gate-M4` / `Gate-M5` / `Gate-M6A`）**：
   - `act_liangyi_chanfeng`（柔剑缠锋 `1.22x+15`）：助玄真剑 `avgDPS` 稳居 `-12.7%`（`±18%` 内），剑炉试炼 `沈青霜` 胜率 `83%`（`>= 55%`），`desc` 与机制 100% 吻合；
   - `act_bagua_tiebi`（镇岳刚气 `pdef +20, str +10`）：严守护体帽与门派强度平衡，八卦刀 `avgDPS +3.5%`，`desc` 吻合；
   - `act_pojun_chongzhen`（破军冲阵 `0.88x+12, ignore_pdef 0.3, cd 4`）：同步平衡玩家散人破军拳与归墟 Boss `明心禅师` 输出峰值，`desc` 已准确同步为「无视对手三成护甲」；
   - `act_xuanying_duanlang`（断浪孤斩 `1.25x+16, hit +26, ignore_pdef 0.3, cd 4`）：克制玄影快刀不越 `+18%` 红线（实测 `+13.2%`），作为 60 级先于 105 级三叠刀的精准穿甲斩定位清晰，`desc` 已准确同步为「无视对手三成护甲」；
   - `act_jinglan_poan`（惊澜破岸 `1.32x+16, pdef -16 3合, cd 4`）：散人快刀 `avgDPS +0.0%` 恰好落在 7 派中位，`desc` 吻合。
3. **`npc_p3_guixu_mingxin` 气血 `3000 -> 3750` 合理性**：
   - 与归墟另一终局 Boss `npc_p3_guixu_shadow`（`3750 HP`）达成完全对称，避免扩招后邪道终局战回合数过短；实测 7 派常规终局胜率 `93%`（最低流派 `75%`）、平均 `12.9` 回合，跨派宗师 `100%` / `13.2` 回合，难度与爽感均衡。

---

## 三、分级问题清单

- **P0 阻塞项**：无（`0`）。
- **P1 必改项**：无（`0`）。
- **P2 建议项**：无（`0`）。

### Wave 2 交接提示（非 Wave 1 缺陷，供后续 Wave 2 CR 联动核验）

- Wave 1 已严格按 `#937` 在 `combat.ts:L1038` 输出 `${enemyName}回稳(1合)` / `自身回稳(1合)` 并导出 `COMBAT_STATUS_META`；Wave 2 接手 `apps/mobile-web/src/ui/PureTextStatusHeader.tsx` 时，需同步消费 `COMBAT_STATUS_META`（`OPT-A3b`），为 `collectCombatStatusItems` 补 `w === '回稳' ? '暂免定身' : ''` 并在 `mkPills` 过滤 `'回稳'`，同时按 Spec v1.1 `§5.5.1` 完成 `v105-flat-specials-and-combat-help.test.tsx:L310-318`（含 `L318` `归元吐纳功` 预期交接变更）与 `v012-ux-idle-help.test.tsx:L394-400` 适配。

---

## 四、审查签字

- **`SIGN-OFF: PASS (P0=0, P1=0, P2=0)`**
