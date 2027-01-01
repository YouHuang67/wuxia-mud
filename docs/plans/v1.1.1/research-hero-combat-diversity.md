# `v1.1.1` 《白金英雄坛说》正统武学绝招多样化一手调研与收敛方案

- **调研角色**：`v1.1.1` 武学绝招多样化研究员（严格只读源码与内容 YAML）
- **核验基线**：`main @ aba41d9`（`v1.1.0`），`wuxia-world.bundle.json`（`49` 门武学，`world_gzip9 = 105,761 B / 262,144 B`，余量 `+156,383 B`），`code_gzip9 = 184,107 B / 184,320 B`（余量 `+213 B`），`anping-demo.bundle.json` 字节冻结基线（SHA-256 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`）。
- **核心结论**：
  1. 当前全仓 `49` 门武学中，可装配的非基本武学共 `37` 门，但仅 `22` 门有绝招（共 `26` 招），**多达 `15` 门可装配武学为 `0` 绝招（占比 `40.5%`）**；且 `24` 门派/散人绝招解锁门槛普遍后置到 `60~120` 级，叠加安平武馆双招单调与持械/空手槽互斥，导致玩家在游戏前中期（`1~99` 级）绝大多数构筑场上实际可点的绝招仅 `0~1` 个。
  2. 回溯本地参考库 `refs/RMXP-Hero` 源码确认：正统《白金英雄坛说》本就是**「主攻（持械或空手）+ 轻功 + 内功」三槽协同**，高阶武学通常配 `1~2` 个（极少数至多 `3~4` 个）风格鲜明的绝招，实战桌面稳定呈现 **`2~4` 个主动绝招**的战术取舍，无需魔改出法力条、玄幻词条或复杂技能栏。
  3. 引擎已完整实装 `9` 种战斗状态（`atk/pdef/hit/eva/str/agi/phantom_dodge/disarm/poison`）、多段连击、破甲比率、强化/必定内伤、散敌内力、定身与自定身、吸血与自损等全部机制，但 YAML 尚有 `6` 项现成机制处于 **0 启用**状态。`v1.1.1` 只需通过纯 `content/packs/**` YAML（零客户端 `code_gzip9` 增量，仅耗约 `3 KiB` 数据包余量，且 `anping-demo.bundle.json` 严格 `0` 字节变动），即可将全仓绝招从 `26` 招收敛扩充至 **`51~52` 招**，让前期与六大门派及逍遥散人全流派在 `360×780` 手机端 `2×1 / 2×2` 绝招网格中形成「爆发 / 控制 / 破防削弱 / 护体轻身续航」的真实战术博弈。

---

## 一、现状一手源码核实

### 1.1 全仓 49 门武学逐门盘点表

核验 `packages/content-schema/dist/wuxia-world.bundle.json` 及源 YAML（`content/core/basic-skills.yaml` 8 门、`content/packs/anping_town/skills.yaml` 5 门、`content/packs/pack2_sects/skills.yaml` 19 门、`content/packs/pack3_jianghu_finale/skills.yaml` 17 门，总计 `49` 门；其中 `anping-demo.bundle.json` 仅含 `core/basic-skills.yaml` 的 8 门）：

| # | `skill_id` | 武学名 | 归属来源 / 门派 | 槽位 / 兵种 | 现有绝招数 | 现有绝招明细（解锁级 / 耗内 / 冷却 / 战术类型与机制） |
|---:|---|---|---|---|---:|---|
| 1 | `basic_force` | 基本内功 | `core` / 通用基本功 | `force` (基本) | 0 | 无（每 10 级 +1 根骨） |
| 2 | `basic_unarmed` | 基本拳脚 | `core` / 通用基本功 | `unarmed` (基本) | 0 | 无（每 10 级 +1 膂力） |
| 3 | `basic_sword` | 基本剑法 | `core` / 通用基本功 | `weapon:sword` (基本) | 0 | 无 |
| 4 | `basic_dodge` | 基本轻功 | `core` / 通用基本功 | `dodge` (基本) | 0 | 无（每 10 级 +1 敏捷） |
| 5 | `basic_parry` | 基本招架 | `core` / 通用基本功 | `parry` (基本) | 0 | 无 |
| 6 | `skill_literacy` | 读书识字 | `core` / 通用基本功 | `knowledge` (基本) | 0 | 无（每 10 级 +1 悟性） |
| 7 | `basic_blade` | 基本刀法 | `anping_town` / 基本功 | `weapon:blade` (基本) | 0 | 无 |
| 8 | `basic_staff` | 基本棍法 | `anping_town` / 基本功 | `weapon:staff` (基本) | 0 | 无 |
| 9 | `basic_whip` | 基本鞭法 | `anping_town` / 基本功 | `weapon:whip` (基本) | 0 | 无 |
| 10 | `skill_guiyuan_force` | 归元吐纳功 | `core` / 安平武馆 | `force` | **0** | **空白**（共享给 `anping-demo`） |
| 11 | `skill_qingfeng_sword` | 清风剑法 | `core` / 安平武馆 | `weapon:sword` | 1 | `act_liuyun_jici` 流云疾刺（lv5 / 20内 / cd2 / 1段 1.65x+15 / 自定1合） |
| 12 | `skill_wuguan_changquan` | 武馆长拳 | `anping_town` / 安平武馆 | `unarmed` | 1 | `act_pishan_quan` 劈山直拳（lv20 / 25内 / cd2 / 1段 1.55x+18 / 自定1合） |
| 13 | `skill_wuguan_yanhui_step` | 燕回步 | `anping_town` / 安平武馆 | `dodge` | **0** | **空白** |
| 14 | `skill_xuanzhen_liangyi_fist` | 两仪柔拳 | `pack2` / 玄真观 | `unarmed` | 2 | `act_liangyi_anyong` 柔劲暗涌（lv60 / 40内 / cd3 / 1段 1.55x+24 / 破甲55%+必内伤）<br/>`act_liangyi_qiansi` 圆转牵丝（lv100 / 55内 / cd4 / 1段 1.1x+10 / 定敌2合） |
| 15 | `skill_xuanzhen_liangyi_sword` | 两仪玄剑 | `pack2` / 玄真观 | `weapon:sword` | 1 | `act_liangyi_yunshui` 云水连环剑（lv120 / 65内 / cd3 / 3段 0.78x+14 / 自定1合） |
| 16 | `skill_xuanzhen_qingshuang_blade` | 清霜短刀 | `pack2` / 玄真观 | `weapon:blade` | **0** | **空白** |
| 17 | `skill_xuanzhen_tayun_step` | 踏云借风步 | `pack2` / 玄真观 | `dodge` | **0** | **空白** |
| 18 | `skill_xuanzhen_liangyi_force` | 两仪归元功 | `pack2` / 玄真观 | `force` | 1 | `act_liangyi_huaqi` 化气卸锋（lv80 / 45内 / cd3 / 1段 1.0x+12 / 散敌内力140） |
| 19 | `skill_bagua_zhuanbu_palm` | 转步连环掌 | `pack2` / 八卦门 | `unarmed` | 1 | `act_bagua_ningzhang` 凝掌成锋（lv45 / 30内 / cd4 / 0段免合 / 自攻+16、自命中+14，3合） |
| 20 | `skill_bagua_dingyue_palm` | 定岳八方掌 | `pack2` / 八卦门 | `unarmed` | **0** | **空白**（门派三阶毕业空手掌法竟 0 绝招） |
| 21 | `skill_bagua_kaishan_blade` | 开山劈风刀 | `pack2` / 八卦门 | `weapon:blade` | 2 | `act_bagua_huifeng` 回风叠刀（lv60 / 42内 / cd2 / 2段 0.92x+16）<br/>`act_bagua_bafang` 八方连斩（lv120 / 75内 / cd3 / 3段 0.88x+22 / 自定1合） |
| 22 | `skill_bagua_tagang_step` | 踏罡游步 | `pack2` / 八卦门 | `dodge` | **0** | **空白** |
| 23 | `skill_bagua_zhenyue_force` | 镇岳吐纳功 | `pack2` / 八卦门 | `force` | **0** | **空白**（八卦门唯一内功 0 绝招） |
| 24 | `skill_lingxue_shuofeng_claw` | 朔风擒拿手 | `pack2` / 凌雪剑派 | `unarmed` | 1 | `act_lingxue_fanqin` 踏雪反擒（lv55 / 38内 / cd4 / 1段 1.25x+12 / 定敌2合） |
| 25 | `skill_lingxue_chuxue_sword` | 初雪十三式 | `pack2` / 凌雪剑派 | `weapon:sword` | **0** | **空白**（凌雪入门剑法 0 绝招） |
| 26 | `skill_lingxue_hanmei_sword` | 寒梅剑法 | `pack2` / 凌雪剑派 | `weapon:sword` | 1 | `act_lingxue_dianxing` 寒梅点星（lv100 / 70内 / cd3 / 5段+玉简1段 0.56x+10 / 自定1合） |
| 27 | `skill_lingxue_jinghong_step` | 惊鸿掠雪步 | `pack2` / 凌雪剑派 | `dodge` | **0** | **空白** |
| 28 | `skill_lingxue_hanyu_force` | 寒玉心经 | `pack2` / 凌雪剑派 | `force` | 1 | `act_lingxue_yushuang` 玉霜护体（lv75 / 40内 / cd4 / 0段**耗合** / 自防+30，3合） |
| 29 | `skill_huajian_zhemei_hand` | 折梅纤手 | `pack3` / 花间阁 | `unarmed` | **0** | **空白** |
| 30 | `skill_huajian_qingliu_blade` | 青柳短刀 | `pack3` / 花间阁 | `weapon:blade` | 1 | `act_huajian_canghong` 风卷残红（lv70 / 42内 / cd2 / 2段 0.9x+16） |
| 31 | `skill_huajian_jingdie_step` | 惊蝶步 | `pack3` / 花间阁 | `dodge` | 1 | `act_huajian_nichang` 霓裳轻身（lv80 / 35内 / cd4 / 0段免合 / 自闪+22，3合） |
| 32 | `skill_huajian_fanghua_force` | 芳华养气诀 | `pack3` / 花间阁 | `force` | **0** | **空白**（花间阁唯一内功 0 绝招） |
| 33 | `skill_huajian_zhuyan_art` | 驻颜清心录 | `pack3` / 花间阁 | `knowledge` | 0 | 纯被动（每 10 级 +1 容貌） |
| 34 | `skill_huajian_liuxia_whip` | 流霞长鞭 | `pack3` / 花间阁 | `weapon:whip` | 2 | `act_huajian_fubing` 长袖拂兵（lv100 / 55内 / cd4 / 1段 1.75x+28 / 缴械3合@80%）<br/>`act_huajian_luoxia` 落霞连鞭（lv120 / 68内 / cd3 / 3段 1.04x+28 / 自定1合） |
| 35 | `skill_chilian_pozhen_fist` | 破阵长拳 | `pack3` / 赤莲教 | `unarmed` | **0** | **空白** |
| 36 | `skill_chilian_yunhe_step` | 云鹤纵步 | `pack3` / 赤莲教 | `dodge` | **0** | **空白** |
| 37 | `skill_chilian_huyuan_force` | 赤莲护元功 | `pack3` / 赤莲教 | `force` | 1 | `act_chilian_chiyan` 赤炎激昂（lv75 / 35内 / cd4 / 0段免合 / 自臂力+16、自命中+16，3合） |
| 38 | `skill_chilian_xiayi_lore` | 赤莲侠义录 | `pack3` / 赤莲教 | `knowledge` | 0 | 纯被动（80级且满20岁增气血上限） |
| 39 | `skill_chilian_jifeng_staff` | 疾风铁杖法 | `pack3` / 赤莲教 | `weapon:staff` | 2 | `act_chilian_tieyue` 铁岳千钧（lv100 / 65内 / cd3 / 1段 2.15x+48 / 破甲50%+必内伤）<br/>`act_chilian_hengsao` 疾风二连杖（lv70 / 46内 / cd2 / 2段 1.16x+28） |
| 40 | `skill_xuanying_wuding_fist` | 无定奇拳 | `pack3` / 玄影门 | `unarmed` | **0** | **空白** |
| 41 | `skill_xuanying_mizong_step` | 幻影迷踪步 | `pack3` / 玄影门 | `dodge` | 1 | `act_xuanying_taying` 踏影留痕（lv100 / 40内 / cd4 / 0段免合 / 残影闪避+35，3合） |
| 42 | `skill_xuanying_cangming_force` | 沧溟潜息功 | `pack3` / 玄影门 | `force` | 1 | `act_xuanying_miyan` 迷烟障目（lv65 / 42内 / cd4 / 0段免合 / 敌命中-20，3合 + 中毒24/合@70%） |
| 43 | `skill_xuanying_duanchao_blade` | 断潮快刀 | `pack3` / 玄影门 | `weapon:blade` | 1 | `act_xuanying_sandie` 沧溟三叠刀（lv105 / 70内 / cd3 / 3段 1.16x+34） |
| 44 | `skill_xiaoyao_liufeng_step` | 流风回雪步 | `pack2` / 逍遥残卷 | `dodge` | **0** | **空白** |
| 45 | `skill_xiaoyao_pojun_fist` | 破军刚拳 | `pack2` / 逍遥拳谱 | `unarmed` | 1 | `act_pojun_zhenyue` 破军震岳（lv80 / 50内 / cd3 / 1段 1.65x+25 / 定敌1合） |
| 46 | `skill_xiaoyao_shixue_jin` | 嗜血劲 | `pack2` / 赤煞残经 | `knowledge` | 0 | 纯被动（普攻吸血最高 30%） |
| 47 | `skill_xiaoyao_chisha_claw` | 赤煞血爪 | `pack2` / 赤煞残经 | `unarmed` | 1 | `act_chisha_ranmai` 血煞燃脉（lv90 / 55内 / cd3 / 1段 1.85x+20 / 自损8%血+吸血50%） |
| 48 | `skill_xiaoyao_jinglan_blade` | 惊澜断潮刀 | `pack3` / 断潮刀诀 | `weapon:blade` | 1 | `act_jinglan_kuangzhan` 惊澜叠斩（lv100 / 70内 / cd3 / 3段 0.98x+24 / 自定1合） |
| 49 | `skill_xiaoyao_yangyuan_force` | 太和养元功 | `pack3` / 养元吐纳录 | `force` | 1 | `act_taihe_guiyuan` 太和护脉（lv80 / 42内 / cd4 / 0段免合 / 自防+30、自攻+10，3合） |

### 1.2 现状统计：槽位覆盖率、机制偏科与闲置引擎能力

1. **按槽位统计（37 门非基本可装配武学）**：
   - `weapon`（11 门）：9 门有招（12 招），2 门 0 招（`清霜短刀`、`初雪十三式`）。
   - `unarmed`（10 门）：6 门有招（7 招），4 门 0 招（`定岳八方掌`、`折梅纤手`、`破阵长拳`、`无定奇拳`）。
   - `force`（8 门）：5 门有招（5 招），3 门 0 招（`归元吐纳功`、`镇岳吐纳功`、`芳华养气诀`）。
   - `dodge`（8 门）：**仅 2 门有招（2 招）**，**6 门 0 招（75% 空白！）**。
2. **26 招机制偏科统计**：
   - **纯多段输出 + 单段自定爆发**：共 `11` 招（占比 **`42.3%`**）—— 9 招纯多段连击 + 2 招新手单段自定爆发，缺乏战术分支。
   - **纯架势增益/削弱（`hits: 0`）**：共 `7` 招（2 招增攻/力、2 招护体、2 招闪避/残影、1 招烟幕中毒）。
   - **控制类（定身 / 缴械）**：仅 `4` 招（定敌 3 招、缴械 1 招）。
   - **破甲必内伤**：仅 `2` 招（`柔劲暗涌`、`铁岳千钧`）。
   - **散敌内力 / 自损吸血**：各仅 `1` 招（`化气卸锋`、`血煞燃脉`）。
3. **引擎已 100% 实装但全仓 YAML 尚未启用（或严重闲置）的机制**（核验 `packages/content-schema/src/schemas.ts:86-97,918-967`、`packages/engine/src/combat.ts:589-655,796-982,1407-1479` 与 `apps/mobile-web/src/ui/PureTextStatusHeader.tsx:22-36`）：
   - **持续破防（`enemy: pdef < 0`）**：UI 甚至已内置「破防」词条与单测，但 YAML **0 招启用**；
   - **降攻卸力（`enemy: atk < 0`）**：UI 已内置「降攻」，YAML **0 招启用**；
   - **迟缓破闪（`enemy: eva < 0`）/ 滞步（`enemy: agi < 0`）**：UI 已内置「迟缓」「滞步」，YAML **0 招启用**；
   - **乏力削劲（`enemy: str < 0`）**：UI 已内置「乏力」，YAML **0 招启用**；
   - **疾行提速（`self: agi > 0`）**：UI 已内置「疾行」，YAML **0 招启用**；
   - **强化内伤（`internal_injury_mode: 'enhanced'`，1.5 倍内伤）**：引擎 `combat.ts:1417-1418` 已写完，YAML **0 招启用**；
   - **无自损续航回血（`lifesteal_pct > 0` 且不配 `self_hp_cost_pct`）**：引擎 `combat.ts:1448` 已独立结算，当前仅邪功 1 招用。

### 1.3 源码实核：最多显示几个绝招？为何玩家总觉「只有一个绝招」？

逐行核验三处关键实现：
1. **绝招采集源头——`packages/engine/src/combat.ts:754-782`（`collectPlayerCombatActives`）**：
   - 无硬性数量上限截断，依次扫描 3 个已装配生效槽位：`[eff.attackSlot.activeSkill, eff.derived.slots.dodge.activeSkill, eff.derived.slots.force.activeSkill]`（跳过 `is_basic` 与非 `martial` 招，按 `move.id` 去重）。
   - 仅当玩家遭临时缴械（`eff.disarmed && eff.derived.hasWeapon`）时，`eff.attackSlot` 回落至 `unarmed` 槽，并额外追加 `eff.derived.slots.weapon.activeSkill` 的绝招并置 `blockedByDisarm: true` 以提示状态。
   - **现状理论峰值**：单槽极值为 `unarmed(2) / weapon(2) / dodge(1) / force(1)`，正常跨派满配极值为 `2 + 1 + 1 = 4` 招（如 `流霞长鞭 + 惊蝶步 + 太和养元功`），临时缴械极值 `5~6` 招。
2. **战斗指令区视图模型——`packages/engine/src/queries.ts:844-877`（`selectCombatTextDeck`）**：
   - 全量透传 `collectPlayerCombatActives` 返回的所有绝招至 `deck.specials[]`（含未满 `unlock_level` 的锁定招，以 `需XX级` 虚线呈现；无分页、无上限裁切）。
3. **手机端绝招区渲染——`apps/mobile-web/src/ui/ContextQuickTextRow.tsx:358-378` & `styles/tokens.css:261-269`**：
   - `.cs-g` 为 2 列等宽网格（`grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px;`）；仅在 `specials.length === 1` 时附加 `.is-single` 占满 1 行；`2/3/4` 招时全部平铺显示，无折叠抽屉。

**21 种主流构筑在不同等级段「实际解锁可用」的绝招数实测（揭示体感真相）**：

| 流派构筑（三槽常规配招） | 满级总招数 | Lv 20 可用 | Lv 40 可用 | Lv 60 可用 | Lv 80 可用 | Lv 100 可用 | Lv 120 可用 |
|---|---:|---:|---:|---:|---:|---:|---:|
| 安平剑（清风剑 + 燕回步 + 归元） | 1 | **1** | **1** | **1** | 1 | 1 | 1 |
| 安平拳（武馆长拳 + 燕回步 + 归元） | 1 | **1** | **1** | **1** | 1 | 1 | 1 |
| 玄真观·剑（两仪玄剑 + 踏云 + 归元功） | 2 | 0 | **0** | **0** | **1** | **1** | 2 |
| 玄真观·拳（两仪柔拳 + 踏云 + 归元功） | 3 | 0 | **0** | **1** | 2 | 3 | 3 |
| 玄真观·短刀（清霜短刀 + 踏云 + 归元功） | 1 | 0 | **0** | **0** | **1** | **1** | **1** |
| 八卦门·刀（开山刀 + 踏罡 + 镇岳功） | 2 | 0 | **0** | **1** | **1** | **1** | 2 |
| 八卦门·定岳掌（定岳掌 + 踏罡 + 镇岳功） | **0** | 0 | **0** | **0** | **0** | **0** | **0** |
| 凌雪·初雪（初雪十三式 + 惊鸿 + 寒玉） | 1 | 0 | **0** | **0** | **1** | **1** | **1** |
| 凌雪·寒梅（寒梅剑 + 惊鸿 + 寒玉） | 2 | 0 | **0** | **0** | **1** | 2 | 2 |
| 凌雪·爪（朔风爪 + 惊鸿 + 寒玉） | 2 | 0 | **0** | **1** | 2 | 2 | 2 |
| 花间·短刀（青柳短刀 + 惊蝶 + 芳华） | 2 | 0 | **0** | **0** | 2 | 2 | 2 |
| 花间·长鞭（流霞鞭 + 惊蝶 + 芳华） | 3 | 0 | **0** | **0** | **1** | 2 | 3 |
| 花间·空手（折梅纤手 + 惊蝶 + 芳华） | 1 | 0 | **0** | **0** | **1** | **1** | **1** |
| 赤莲·铁杖（疾风铁杖 + 云鹤 + 护元功） | 3 | 0 | **0** | **0** | 2 | 3 | 3 |
| 赤莲·长拳（破阵长拳 + 云鹤 + 护元功） | 1 | 0 | **0** | **0** | **1** | **1** | **1** |
| 玄影·快刀（断潮快刀 + 迷踪 + 沧溟） | 3 | 0 | **0** | **0** | **1** | 2 | 3 |
| 玄影·奇拳（无定奇拳 + 迷踪 + 沧溟） | 2 | 0 | **0** | **0** | **1** | 2 | 2 |
| 逍遥散人·刀 / 破军拳 / 血爪（3 流派） | 2 | 0 | **0** | **0** | **1~2** | 2 | 2 |

**玩家普遍体感「只有一个绝招」的 6 重结构性根因**：
1. **开荒期单招定锚**：安平镇前 1~2 小时，剑/拳均仅 `1` 个绝招（且都带 `自定1合`），轻功与内功均 `0` 招，界面长期呈现 `.is-single` 单键栏。
2. **门派一阶武学大面积留白 + 高阶招门槛严重后置**：拜师后，入门兵刃（`初雪十三式`/`清霜短刀`）、入门空手（`折梅纤手`/`破阵长拳`/`无定奇拳`）、大多数轻功（6/8）及八卦/花间唯一内功全为 `0` 招；而有招武学中位数解锁等级高达 `80` 级（10 招 `>= 100` 级，4 招达 `120` 级，需实战经验 `3.4万~17.3万`）。因此 `Lv 40` 时全部六派构筑均 `0` 招；`Lv 60` 时 21 套构筑中有 `15` 套仅 `0~1` 招；甚至到 `Lv 80~100`，玄真剑、八卦刀、凌雪初雪、花间空手、赤莲长拳依然只有 `1` 招能点！
3. **持械/空手互斥隐藏了门派唯一控场/蓄劲招**：`collectPlayerCombatActives` 按 `hasWeapon` 只取 `weapon` 或 `unarmed` 之一。玩家一拿本派兵器（如凌雪持剑、八卦持刀、玄真持剑），同派拳脚槽的 `踏雪反擒`、`凝掌成锋`、`柔劲暗涌/圆转牵丝` 立即从战斗栏消失。
4. **轻功与内功槽位绝招覆盖极低**：轻功 75% 无招、内功 37.5% 无招，三槽协同退化为单槽孤战。
5. **多招高阶功稀缺且同质化**：37 门可装配武学仅 4 门有 2 招；八卦门毕业空手 `定岳八方掌` 甚至 `0` 招，而八卦刀 2 招都是纯连斩，缺破防与防守取舍。
6. **前期未打坐导致高耗内绝招长期灰显**：部分门派绝招 `fp_cost` 偏高（`45~75`），内力上限不足时按钮虚线不可用，进一步加深「没招可放」的印象。

---

## 二、正统《白金英雄坛说》绝招体系回溯与防魔改底线

检索本地参考库 `refs/RMXP-Hero/Script/`（`020 - Game_Battler 1.rb:376-392`、`022 - Game_Battler 3.rb:14-367`、`023 - Game_Battler 4.rb:42-104`、`106 - New_Data.rb:21-384`），核实正统《白金英雄坛说》武学绝招体系的真实骨架（严格剔除茅山法术 12 招与兽王变身/召唤 3 招，仅对照纯武侠六派）：

### 2.1 正统《白金英雄坛说》六派武学绝招对照

| 原版门派 | 本项目纯武侠对应 | 原版绝招配置与战术定位（一手源码 `106 - New_Data.rb` & `Game_Battler 3.rb`） | 对本项目 `v1.1.1` 的核心启示 |
|---|---|---|---|
| **太极门** | **云台山·玄真观** | **7 招**：太极拳 **4 招**（`震字诀` 内力重伤、`挤字诀` 散敌内力、`乱环诀` 定身控场、`阴阳诀` 柔控/刚爆发）；太极剑 **3 招**（`缠字诀` 定身、`连字诀` 命中+闪避守御架势、`三环套月` 三连爆发）。 | 本项目 `两仪玄剑` 仅 1 招爆发，缺最经典的「缠（控场卸力）」与轻功「连（守御身法）」纵深。 |
| **八卦门** | **北境堡寨·八卦门** | **4 招**：游身掌/八阵掌（蓄劲增命中与膂力）、八卦刀 **2 招**（刀掌合击连斩，高阶强化命中/膂力）。 | 本项目 `定岳八方掌` 不该是 0 招，且八卦刀需借轻功补命中、借内功立刚猛护体，避免纯砍单调。 |
| **雪山剑派** | **寒玉山寨·凌雪剑派** | **3 招**：雪影擒拿手（定身控场）、雪山剑法（随级/奇遇晋升至 6 连刺）、雪山内功（护体大幅加防）。 | 本项目已有护体与 5~6 连刺，但缺入门剑招与中阶铺垫剑招（降敌闪避以利多段连刺），以及极速轻功架势。 |
| **花间派** | **栖霞峰·花间阁** | **3 招**：柳叶刀（刀掌多连）、花团鞭（对持械缴械 / 对空手定身内伤双态）、三花内功（轻身敏捷+闪避）。 | 本项目 `流霞长鞭` + `惊蝶步` 已较丰富，但 `折梅纤手` 空手线与 `芳华养气诀` 内功线 0 招，缺前期拂穴控场与柔润续航。 |
| **红莲教** | **五指山·赤莲教** | **3 招**：乱披风杖（破甲重创内伤，原版丢兵器已在本项目健康化为不毁兵）、普天同济内功 **2 招**（提膂力 + 提命中战力）。 | 本项目铁杖 3 招很稳，但 `破阵长拳` 与 `云鹤纵步` 0 招，补上破防重拳与下盘护体纵步后攻防双全。 |
| **尹贺流** | **东海孤岛·玄影门** | **4 招**：川枫一刀流 **2 招**（`旋风三连斩` 多段连斩 + `迎风一刀斩` 高命中高攻单发斩杀）、扶桑忍术 **2 招**（烟幕降命中 + 影分身免伤）。 | 本项目已有迷烟、残影、三叠刀 3 招，唯独 `断潮快刀` 缺高命中破甲单斩招，`无定奇拳` 0 招。 |

### 2.2 必须坚守的 4 条正统英雄坛防魔改底线

1. **三槽协同不动摇**：`020 - Game_Battler 1.rb:376-392` 的 `def skills` 与本项目 `collectPlayerCombatActives` 结构完全一致——只汇集 `[主攻(持械或空手) + 轻功 + 内功]`，**严禁**扩成 MMO 技能栏或强行把未持械/非生效槽招式塞满屏幕。
2. **一门高阶功 `1~2` 招，总盘面 `2~4` 招封顶**：宁精勿滥。单门武学最多 `2` 招（主攻槽 `1~2` 招 + 轻功槽 `1` 招 + 内功槽 `1` 招），确保任何流派常态战斗稳定为 **`2~4` 个风格迥异的绝招**，绝不搞 6~8 招眼花缭乱的技能海。
3. **纯武侠机制，零玄幻零词条堆砌**：所有绝招严格只用内力（及邪功自损气血）、冷却、自定身与 `9` 种传统武侠状态（加/降攻、护体/破防、凝神/目眩、身法/迟缓、增力/乏力、疾行/滞步、残影、缴械、中毒）；**严禁**引入法力蓝条、五行元素、连击点/怒气槽、多层叠毒或反伤光环。
4. **代价与克制并存**：高爆发多段仍保留 `自定1合` 破绽或高内耗/长冷却；全部对敌负面状态与定身受 `combat.ts:865` 命中铁律约束（被闪避或招架绝不触发）；护体加防严格守 `MAX_STATUS_PDEF_BUFF = 35`（`combat.ts:70`）防膀胱局。

---

## 三、`v1.1.1` 战斗技能多样化收敛方案

### 3.1 分层落地方案与包体/冻结约束对照

为同时满足 `code_gzip9 < 184,320 B`（仅余 `+213 B`）、`anping-demo.bundle.json` 绝对字节冻结（0 diff）与 `world_gzip9` 宽裕余量（`+156,383 B`），将改动清晰拆分为 **3 个独立层**：

| 分层 | 改动范围 | 客户端 `code_gzip9` 增量 | `world_gzip9` 增量估算 | `anping-demo` 影响 | 建议优先级 |
|---|---|---:|---:|---|---|
| **Tier A（核心纯 YAML）** | `content/packs/anping_town/skills.yaml`<br/>`content/packs/pack2_sects/skills.yaml`<br/>`content/packs/pack3_jianghu_finale/skills.yaml` | **`0 B`** | 约 `+3.0 ~ 3.6 KiB`（占余量 `< 2.3%`） | **0 字节（完全隔离）** | **必做（核心主体）** |
| **Tier B（编译期补丁扩招）** | `packages/content-schema/src/schemas.ts`（`SkillPatchDefSchema` 增可选 `add_actives`）+ `types.ts` + `cli.ts`（约 12 行）+ `content/packs/anping_town/patches.yaml` 为 `归元吐纳功` 补 1 招 | **`0 B`**（核验 `vite.config.ts:94-100`，`schemas.ts`/`cli.ts` 不入客户端包） | 约 `+0.15 KiB` | **0 字节（仅作用于 `wuxia-world`）** | **强烈推荐（闭环安平新手三槽）** |
| **Tier C（可选极简 UI 保护）** | `apps/mobile-web/src/styles/tokens.css` 增 2 条轻量规则（奇数 3 招尾键拉齐 + 缴械 `>4` 招滚动保护） | 约 **`+35 ~ +45 B`**（仅在有余量或结合引擎瘦身后启用） | `0 B` | **0 字节** | **可选加分项** |

> **关键冻结保护说明**：`skill_guiyuan_force`（归元吐纳功）与 `skill_qingfeng_sword`（清风剑法）定义在 `content/core/basic-skills.yaml`，由 `anping-demo` 与 `wuxia-world` 共享。**严禁直接修改 `content/core/basic-skills.yaml`**；如希望在 `wuxia-world` 中给 `归元吐纳功` 补一招入门护体技，必须通过 Tier B 的 `anping_town/patches.yaml` 仅对 `wuxia-world` 生效，确保 `anping-demo.bundle.json` SHA-256 逐字节不动。

### 3.2 新增 26 个正统武侠绝招全量规格表（现有 26 招 -> 52 招）

所有新增绝招均严格遵守：
- **名称长度 `=== 4` 汉字**（确保 `360px` 2 列按钮在带 `40内·免合` / `冷3合` 时零省略截断）；
- **100% 洁净室原创 + 0 武侠禁词 + 0 Emoji**；
- **严格沿用现有 `SkillActiveMoveDefSchema` 零引擎新字段**；
- **同派轻功槽与内功槽状态零重叠**（轻功专职 `eva / agi / phantom_dodge / hit / 下盘pdef`，内功专职 `pdef / str / atk / fp_drain / lifesteal / 烟雾毒`；`eva` 绝不跨槽叠加，`pdef` 受引擎 `MAX_STATUS_PDEF_BUFF = 35` 硬保护）。

#### （一）安平镇入门成长（Tier A +2 招，Tier B +1 招）

| 归属文件 / 武学 | 新增 `active_id` 与招名 | 槽位 | 解锁级 | 耗内 | 冷却 | 回合 / 段数与核心数值 | 战术定位与设计意图 |
|---|---|---|---:|---:|---:|---|---|
| `anping_town/skills.yaml`<br/>`skill_wuguan_yanhui_step` 燕回步 | `act_yanhui_qingshen`<br/>**燕掠轻身** | `dodge` | 15 | 15 | 3 | `hits: 0`（免合）<br/>`self: eva +14 (2合)` | **轻身防守**：新手 15 级即打破单招，剑/拳路线立刻拥有第 2 招。 |
| `anping_town/skills.yaml`<br/>`skill_wuguan_changquan` 武馆长拳 | `act_wuguan_bengshou`<br/>**崩拳破势** | `unarmed` | 10 | 12 | 2 | `hits: 1`（耗合）<br/>`hit+14, 1.2x+8, enemy: pdef -8 (2合)` | **无自定破防起手**：与 20 级 `劈山直拳`（自定1合爆发）形成真实取舍。 |
| `anping_town/patches.yaml`（Tier B）<br/>`skill_guiyuan_force` 归元吐纳功 | `act_guiyuan_ningqi`<br/>**归元固气** | `force` | 15 | 18 | 4 | `hits: 0`（免合）<br/>`self: pdef +14 (3合)` | **入门护体**：让安平新手 15~20 级完整体验「攻 + 轻 + 内」3 槽协同。 |

#### （二）Pack 2 三大门派 + 散人前中篇（Tier A +13 招）

| 门派 / 武学 | 新增 `active_id` 与招名 | 槽位 | 解锁级 | 耗内 | 冷却 | 回合 / 段数与核心数值 | 战术定位与设计意图 |
|---|---|---|---:|---:|---:|---|---|
| **玄真观**<br/>`skill_xuanzhen_liangyi_sword` 两仪玄剑 | `act_liangyi_chanfeng`<br/>**柔剑缠锋** | `weapon:sword` | 55 | 40 | 4 | `hits: 1`（耗合）<br/>`hit+22, 1.15x+12, target_stun: 1, enemy: atk -12 (2合)` | **控场卸力**（承袭太极剑缠意）：解决玄真剑 1~119 级无剑招，与 120 级 `云水连环剑` 互补。 |
| **玄真观**<br/>`skill_xuanzhen_tayun_step` 踏云借风步 | `act_xuanzhen_yufeng`<br/>**御风随势** | `dodge` | 45 | 30 | 4 | `hits: 0`（免合）<br/>`self: eva +16, self: hit +10 (3合)` | **守御步位**（承袭太极连意）：45 级全流派可用，攻防兼顾。 |
| **玄真观**<br/>`skill_xuanzhen_qingshuang_blade` 清霜短刀 | `act_qingshuang_zhanlu`<br/>**秋霜断势** | `weapon:blade` | 35 | 26 | 3 | `hits: 1`（耗合）<br/>`hit+16, 1.4x+14, enemy: pdef -12 (3合)` | **前期破防**：玄真入门短刀 35 级即可破甲开荒。 |
| **八卦门**<br/>`skill_bagua_dingyue_palm` 定岳八方掌 | `act_bagua_lieshi`<br/>**裂石崩掌** | `unarmed` | 65 | 45 | 3 | `hits: 1`（耗合）<br/>`hit+14, 1.6x+24, ignore_pdef: 0.4, enemy: pdef -16 (3合)` | **破甲削防**：消灭八卦毕业空手 0 招坑，刚掌破重甲。 |
| **八卦门**<br/>`skill_bagua_dingyue_palm` 定岳八方掌 | `act_bagua_zhenshan`<br/>**镇岳双推** | `unarmed` | 105 | 62 | 4 | `hits: 2`（耗合）<br/>`hit+12, 1.05x+20, target_stun: 1` | **二连震慑**：高阶空手刚猛连击兼控 1 合。 |
| **八卦门**<br/>`skill_bagua_zhenyue_force` 镇岳吐纳功 | `act_bagua_tiebi`<br/>**镇岳刚气** | `force` | 40 | 32 | 4 | `hits: 0`（免合）<br/>`self: pdef +22, self: str +12 (3合)` | **刚猛护体+增力**：补齐八卦内功 0 招，40 级先手开阵。 |
| **八卦门**<br/>`skill_bagua_tagang_step` 踏罡游步 | `act_bagua_cuobu`<br/>**踏罡抢位** | `dodge` | 50 | 28 | 4 | `hits: 0`（免合）<br/>`self: hit +14, self: agi +10 (3合)` | **抢位补命中**：精准对冲重刀命中偏低短板，无属性重叠。 |
| **凌雪剑派**<br/>`skill_lingxue_chuxue_sword` 初雪十三式 | `act_chuxue_luoyin`<br/>**飞雪斜点** | `weapon:sword` | 35 | 25 | 2 | `hits: 2`（耗合）<br/>`hit+16, 0.85x+10, self_stun: 0` | **前期连刺**：彻底终结凌雪剑修 1~99 级零剑招空白。 |
| **凌雪剑派**<br/>`skill_lingxue_hanmei_sword` 寒梅剑法 | `act_hanmei_ninghan`<br/>**寒锋侵脉** | `weapon:sword` | 60 | 42 | 3 | `hits: 1`（耗合）<br/>`hit+22, 1.45x+18, injury: enhanced, enemy: eva -16 (3合)` | **迟缓破闪+强内伤**：先降敌闪避再接 100 级 `寒梅点星` 5~6 连刺，战术链极强。 |
| **凌雪剑派**<br/>`skill_lingxue_jinghong_step` 惊鸿掠雪步 | `act_jinghong_luexue`<br/>**掠雪惊鸿** | `dodge` | 50 | 30 | 4 | `hits: 0`（免合）<br/>`self: agi +12, self: eva +14 (3合)` | **雪原极速身法**：提速加闪，呼应高敏快剑手感。 |
| **逍遥散人**<br/>`skill_xiaoyao_liufeng_step` 流风回雪步 | `act_xiaoyao_huixue`<br/>**回雪折身** | `dodge` | 50 | 30 | 4 | `hits: 0`（免合）<br/>`self: eva +18, self: agi +10 (3合)` | **散人身法**：惠及散人刀/拳/爪全部 3 条路线。 |
| **逍遥散人**<br/>`skill_xiaoyao_pojun_fist` 破军刚拳 | `act_pojun_chongzhen`<br/>**破军冲阵** | `unarmed` | 55 | 40 | 3 | `hits: 2`（耗合）<br/>`hit+14, 1.0x+16, ignore_pdef: 0.35` | **冲阵破甲二连**：与 80 级 `破军震岳`（单发定身）互补。 |
| **逍遥散人**<br/>`skill_xiaoyao_chisha_claw` 赤煞血爪 | `act_chisha_shigu`<br/>**赤煞蚀脉** | `unarmed` | 55 | 38 | 3 | `hits: 1`（耗合）<br/>`hit+20, 1.3x+16, enemy: poison 28 (3合@85%), enemy: pdef -12 (3合)` | **毒蚀破防**：与 90 级 `血煞燃脉`（自损吸血重击）形成邪道「毒蚀+嗜血」双绝。 |

#### （三）Pack 3 三大门派 + 散人后篇（Tier A +10 招）

| 门派 / 武学 | 新增 `active_id` 与招名 | 槽位 | 解锁级 | 耗内 | 冷却 | 回合 / 段数与核心数值 | 战术定位与设计意图 |
|---|---|---|---:|---:|---:|---|---|
| **花间阁**<br/>`skill_huajian_zhemei_hand` 折梅纤手 | `act_zhemei_fuxue`<br/>**折梅拂穴** | `unarmed` | 40 | 30 | 4 | `hits: 1`（耗合）<br/>`hit+20, 1.2x+12, target_stun: 1, enemy: str -12 (2合)` | **拂穴定敌+乏力**：解决花间 1~69 级 0 招与空手控场空白。 |
| **花间阁**<br/>`skill_huajian_zhemei_hand` 折梅纤手 | `act_zhemei_luoying`<br/>**花影连拂** | `unarmed` | 85 | 48 | 3 | `hits: 2`（耗合）<br/>`hit+18, 1.0x+16, injury: enhanced` | **空手巧劲二连**：补齐花间空手中后期透脉输出。 |
| **花间阁**<br/>`skill_huajian_fanghua_force` 芳华养气诀 | `act_fanghua_runmai`<br/>**芳华润脉** | `force` | 55 | 35 | 4 | `hits: 1`（耗合）<br/>`hit+18, 1.15x+12, lifesteal: 0.45, self: pdef +16 (2合)` | **养生续航+轻护体**：正派清润回血（零自损），补齐花间内功 0 招且令鞭/刀/掌全线有续航。 |
| **赤莲教**<br/>`skill_chilian_pozhen_fist` 破阵长拳 | `act_chilian_kaibei`<br/>**破阵裂碑** | `unarmed` | 40 | 32 | 3 | `hits: 1`（耗合）<br/>`hit+14, 1.5x+18, enemy: pdef -15 (3合)` | **重拳破防**：赤莲入门 40 级刚拳开荒技。 |
| **赤莲教**<br/>`skill_chilian_pozhen_fist` 破阵长拳 | `act_chilian_balei`<br/>**奔雷连拳** | `unarmed` | 85 | 52 | 3 | `hits: 2`（耗合）<br/>`hit+14, 1.08x+20, target_stun: 1` | **军阵二连震慑**：赤莲空手流主力控场爆发。 |
| **赤莲教**<br/>`skill_chilian_yunhe_step` 云鹤纵步 | `act_chilian_hebu`<br/>**云鹤镇盘** | `dodge` | 50 | 32 | 4 | `hits: 0`（免合）<br/>`self: pdef +20, self: eva +12 (3合)` | **下盘护体步**：补齐赤莲轻功，与内功 `赤炎激昂`（臂力+命中）零重叠。 |
| **玄影门**<br/>`skill_xuanying_duanchao_blade` 断潮快刀 | `act_xuanying_duanlang`<br/>**断浪孤斩** | `weapon:blade` | 60 | 46 | 3 | `hits: 1`（耗合）<br/>`hit+26, 1.85x+28, ignore_pdef: 0.35` | **精准破甲单斩**（承袭川枫单斩）：提前至 60 级解锁，克制高闪重甲，与 105 级三叠刀互补。 |
| **玄影门**<br/>`skill_xuanying_wuding_fist` 无定奇拳 | `act_xuanying_cangfeng`<br/>**海雾刺脉** | `unarmed` | 40 | 30 | 3 | `hits: 1`（耗合）<br/>`hit+20, 1.25x+14, enemy: poison 18 (3合@80%), enemy: eva -12 (2合)` | **毒刺迟缓**：玄影 40 级前期开荒与空手骚扰技。 |
| **玄影门**<br/>`skill_xuanying_wuding_fist` 无定奇拳 | `act_xuanying_xushi`<br/>**无定乱影** | `unarmed` | 85 | 48 | 3 | `hits: 2`（耗合）<br/>`hit+22, 1.02x+18, enemy: atk -14 (2合)` | **虚实二连降攻**：削弱强敌火力，撑起玄影空手流。 |
| **逍遥散人**<br/>`skill_xiaoyao_jinglan_blade` 惊澜断潮刀 | `act_jinglan_poan`<br/>**惊澜破岸** | `weapon:blade` | 60 | 44 | 3 | `hits: 1`（耗合）<br/>`hit+20, 1.55x+22, enemy: pdef -16 (3合)` | **破防起手刀**：60 级破甲后接 100 级 `惊澜叠斩` 三连爆发。 |

> **附注（`玉霜护体` 耗合评审）**：全仓现有 `7` 个 `hits: 0` 架势技中 `6` 个为 `consumes_turn: false`，仅凌雪 `act_lingxue_yushuang`（玉霜护体）为 `consumes_turn: true`。核验 `packages/engine/tests/pack2-sects-integration.test.ts:567-570` 未强断言其耗合；但鉴于白沉霜/秦封剑等 NPC 也装配此内功，若改 `consumes_turn: false` 不影响 NPC 回合（`handleEnemyTurnInPlace:1971-1981` 0 段必占敌 1 合），仅提升玩家凌雪续航手感——建议在平衡实跑中一并对照 `Gate-M4B` 7 流派 DPS（`<= ±18%`）决定是否微调。

### 3.3 改造前后战术多样性全景对比

| 流派构筑 | 现状（满级招数 / Lv60可用） | `v1.1.1` 后（满级招数 / Lv60可用） | `v1.1.1` 四维战术覆盖（爆发 / 控制 / 破防削弱 / 护体轻身续航） |
|---|---:|---:|---|
| 安平剑（新手） | 1 / 1 | **3 / 3**（Tier B；Tier A 为 2） | 爆发(`流云疾刺`) + 轻身(`燕掠轻身`) + 护体(`归元固气`) |
| 安平拳（新手） | 1 / 1 | **4 / 4**（Tier B；Tier A 为 3） | 爆发(`劈山直拳`) + 破防(`崩拳破势`) + 轻身(`燕掠轻身`) + 护体(`归元固气`) |
| 玄真观·剑 | 2 / 0 | **4 / 2**（45/55/80/120） | 3连爆发(`云水连环剑`) + 控场降攻(`柔剑缠锋`) + 散内(`化气卸锋`) + 守御身法(`御风随势`) |
| 玄真观·拳 | 3 / 1 | **4 / 2**（45/60/80/100） | 破甲内伤(`柔劲暗涌`) + 强控2合(`圆转牵丝`) + 散内(`化气卸锋`) + 守御身法(`御风随势`) |
| 八卦门·刀 | 2 / 1 | **4 / 3**（40/50/60/120） | 2/3连爆发(`回风`/`八方`) + 补命中疾行(`踏罡抢位`) + 刚气护体增力(`镇岳刚气`) |
| 八卦门·定岳掌 | **0 / 0** | **4 / 2**（40/50/65/105） | 破甲破防(`裂石崩掌`) + 2连震慑(`镇岳双推`) + 抢位命中(`踏罡抢位`) + 刚气护体(`镇岳刚气`) |
| 凌雪·寒梅剑 | 2 / 0 | **4 / 2**（50/60/75/100） | 5~6连终结(`寒梅点星`) + 破闪强内伤(`寒锋侵脉`) + 疾行身法(`掠雪惊鸿`) + 护体(`玉霜护体`) |
| 凌雪·初雪 / 爪 | 1~2 / 0~1 | **3 / 2**（35~55/50/75） | 2连刺/定敌2合 + 疾行身法(`掠雪惊鸿`) + 护体(`玉霜护体`) |
| 花间·流霞长鞭 | 3 / 0 | **4 / 1**（55/80/100/120） | 3连爆发(`落霞连鞭`) + 缴械(`长袖拂兵`) + 高闪(`霓裳轻身`) + 回血护体(`芳华润脉`) |
| 花间·折梅空手 | 1 / 0 | **4 / 2**（40/55/80/85） | 2连内伤(`花影连拂`) + 拂穴定敌乏力(`折梅拂穴`) + 高闪(`霓裳轻身`) + 回血护体(`芳华润脉`) |
| 赤莲·疾风铁杖 | 3 / 0 | **4 / 1**（50/70/75/100） | 2连+破甲必内伤(`铁岳千钧`) + 下盘护体(`云鹤镇盘`) + 增力命中(`赤炎激昂`) |
| 赤莲·破阵长拳 | 1 / 0 | **4 / 2**（40/50/75/85） | 2连震慑(`奔雷连拳`) + 破防(`破阵裂碑`) + 下盘护体(`云鹤镇盘`) + 增力命中(`赤炎激昂`) |
| 玄影·断潮快刀 | 3 / 0 | **4 / 1**（60/65/100/105） | 精准破甲单斩(`断浪孤斩`) + 3连(`沧溟三叠刀`) + 目眩毒雾(`迷烟障目`) + 残影(`踏影留痕`) |
| 玄影·无定奇拳 | 2 / 0 | **4 / 1**（40/65/85/100） | 2连降攻(`无定乱影`) + 毒刺迟缓(`海雾刺脉`) + 目眩毒雾(`迷烟障目`) + 残影(`踏影留痕`) |
| 逍遥散人（刀/拳/爪） | 2 / 0 | **4 / 2**（50/55~60/80/90~100） | 各自双主招（破防+连斩 / 破甲2连+定敌 / 毒蚀破防+自损吸血）+ 身法(`回雪折身`) + 护脉(`太和护脉`) |

**关键硬指标达成**：
- 全仓 37 门可装配非基本武学中，**36/37 门（Tier A）或 37/37 门（Tier B）拥有独特绝招**；
- 全部六大门派 + 逍遥散人任意毕业路线常态战斗严格收敛在 **`3~4` 个绝招**（数学硬顶 **`4` 招**：攻击槽 `<=2` + 轻功 `<=1` + 内功 `<=1`），既彻底终结「只有 1 招」，又绝不膨胀出 5+ 按钮海。

---

## 四、`360×780` 手机端底部绝招区排布与像素核算

逐行核对 `apps/mobile-web/src/styles/tokens.css` 与 `apps/mobile-web/tests/viewport-smoke.mjs`：

### 4.1 纵向视口高度账本（`360×780` 竖屏）

- 顶部战斗双卡头（`.sth.is-combat`）：`241 px`（无状态标签）~ `305 px`（双方均挂多枚状态胶囊；冒烟门禁 `200~330 px`）。
- 底部指令区 `.cdk`（`padding: 6px 12px` = `12px`，`gap: 6px`）：
  - 基础两行 `.cdr`（行 1：`普攻 / 吸气 / 自动` `44px`；行 2：`加力 / 吃药 / 换招 / 逃跑` `44px`）= `106 px`。
  - 绝招网格 `.cs-g`（`grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px;`，每键 `min-height: 44px`）：

| 绝招数量 | 网格排布 | `.cs-g` 高度 | `.cdk` 总高 | 剩余战报卷轴 `.sst` 高度（无状态 / 满状态） | 视觉与触控评价 |
|---:|---|---:|---:|---|---|
| **0 招** | 省略渲染 | `0 px` | `106 px` | `433 px` / `369 px` | 零占位浪费 |
| **1 招** | `.is-single` 全宽 1 行 | `44 px` | `156 px` | `383 px` / `319 px` | 仅极早期偶现 |
| **2 招** | **2×1 对称单行** | **`44 px`** | **`156 px`** | **`383 px` / `319 px`** | **新手与中前期黄金排布，零空位** |
| **3 招** | **2+1 两行**（Tier C 可选尾键居中） | **`94 px`** | **`206 px`** | **`333 px` / `269 px`** | 卷轴仍有 10~13 行战报，且展开「战斗说明」时 `.qd-box` 已在 `v1.1.0` 实装柔和缩容不裁切底栏 |
| **4 招** | **2×2 满格对称双行** | **`94 px`** | **`206 px`** | **`333 px` / `269 px`** | **六派/散人完全体终极形态！零空位、高对称、与 `v110-3` 已验真高度一致** |
| **5~6 招（仅临时缴械 3 合边界）** | 2×3 三行（若启用 Tier C 则限高 `112 px` 内滚动） | `144 px`（无滚动）/ `112 px`（有滚动） | `256 px` / `224 px` | `283 px` / `219 px`（滚动态 `251 px`） | 仅持械遭 `长袖拂兵` 缴械 3 合期间偶发；Tier C 加 `max-height: 112px; overflow-y: auto` 仅耗 `~18 B` gzip 即可锁死上限 |

### 4.2 横向按钮宽度账本（`360px` 2 列防截断校验）

- 容器内宽：`360 - 12×2 = 336 px`；2 列间距 `6 px` -> 单列宽 `(336 - 6) / 2 = 165 px`。
- 扣除按钮内边距（`8×2 = 16 px`）与边框（`2 px`）-> 净内容宽度 **`147 px`**。
- 按钮内元素（`ContextQuickTextRow.tsx:371`）：`[绝]` 标徽（`~20 px` + `4 px` 距）+ 招名（`13.5 px` 字号）+ 间距 `4 px` + 右侧 `.ds` 代价/状态（`12 px` 字号）。
  - **严格限定所有新绝招名为 4 汉字**（`4 × 13.5 = 54 px`），已用 `24 + 54 + 4 = 82 px`，右侧剩余 **`65 px`**。
  - 实测右侧文案宽：`42内`（`26 px`）、`冷3合`（`30 px`）、`需105级`（`44 px`）、`42内·免合`（`54 px`）、`内力38/42`（`56 px`）—— **全部 `<= 65 px`，100% 完整展示零省略号**！
- **可选 Tier C 微优（总计 `~40 B` gzip，非强制）**：
  1. 保留现有 `.cs-g.is-single` 类名（守护 `v105-flat-specials-and-combat-help.test.tsx:118` 断言），仅对 3 招奇数行可按需增 `.cs-g > button:last-child:nth-child(odd) { grid-column: 1 / -1; justify-content: center; gap: 8px; }`（`~22 B` gzip），消除第 3 招右下角留白；
  2. 为 `.cs-g` 增加 `max-height: 112px; overflow-y: auto;`（`~18 B` gzip），极端缴械 5~6 招时锁死 2.3 行高度，绝不挤扁战报区。
  3. **不建议在按钮内强塞额外战术汉字标签**（如 `[控]`/`[破]`），否则会挤压 `147 px` 横宽导致招名截断；战术定位直接写在 YAML `desc` 首句，玩家长按绝招或点顶栏「说明」即在 `combat-help-drawer` 中清晰阅读，且成本 `0 B`！

---

## 五、实施阶段平衡联动与回归核查清单（供总控与 AI 风险审计衔接）

1. **NPC `master` / `boss` AI 同步变强审计**（核验 `combat.ts:1635-1715` `chooseEnemyAiActiveMove`）：
   - 以下现有强敌因装配了本次扩招武学，会在实施后自动学会新绝招：
     - **玄真系**：`玄微真人`、`鹤亭道人`、`黑衣剑尊`（均装 `两仪玄剑` -> 得 `柔剑缠锋` 定敌1合；`玄微`/`鹤亭` 另装 `踏云借风步` -> 得 `御风随势`）；`沈青霜`（剑炉试炼 lv103 装 `两仪玄剑` + `流风回雪步` -> 得 `柔剑缠锋` + `回雪折身`）。
     - **八卦系**：`严紫电`、`韩千刃`、`赤岩悍首`（装 `踏罡游步` + `镇岳吐纳功` -> 得 `踏罡抢位` + `镇岳刚气`）；`黑风总舵主`（装 `流风回雪步`）。
     - **凌雪系**：`白沉霜`、`秦封剑`（装 `寒梅剑法` + `惊鸿掠雪步` -> 得 `寒锋侵脉` + `掠雪惊鸿`）；`守碑雪豹`（装 `惊鸿掠雪步`）。
     - **花间系**：`李清漪`、`桑飞虹`（装 `芳华养气诀` -> 得 `芳华润脉`）；`苏晚词`（空手装 `折梅纤手` + `芳华养气诀` -> 得 `折梅拂穴`/`花影连拂`/`芳华润脉`）。
     - **赤莲系**：`余沧澜`、`赤莲堂主`、`铁棘重锤`（装 `云鹤纵步` -> 得 `云鹤镇盘`）。
     - **玄影系**：`谢无影`、`沈墨衣`、`鸦羽寨主`（装 `断潮快刀` -> 得 `断浪孤斩`）。
     - **散人/宗师**：`楚寒江`（装 `破军刚拳` + `流风回雪步`）、`风百炼`/`断魂刀魁`（装 `流风回雪步`/`惊澜断潮刀`）、`霜狼毒手`（装 `赤煞血爪`）、`明心禅师·归墟大宗师`（装 `破军刚拳` -> 得 `破军冲阵`）。
   - **风险提示**：对敌方而言，新增 `hits: 0` 免合架势技（如 `御风随势`/`回雪折身`/`镇岳刚气`）在 `handleEnemyTurnInPlace:1971-1981` 中仍会消耗敌方 1 个完整回合，不会导致敌方连动秒杀；但 `柔剑缠锋`（定敌 1 合，影响 `沈青霜` 与 `黑衣剑尊`）与 `芳华润脉`（吸血，影响 `李清漪`）必须在实施后跑通全部 `610` 场 `scripts/check-balance.mjs` 门禁，重点盯防 `沈青霜 >= 55%`、`六大掌门 50%+ 且 5..28 合`、`归墟双 Boss 65%+ 且单派 >= 50%` 与 `7 流派 DPS 偏差 <= ±18%`。
2. **`check-balance.mjs` 选招顺序提示**：
   - `scripts/check-balance.mjs:300` 按 `deck.specials.find((sp) => sp.enabled)` 顺序放招；在 YAML 中编写一门武学的 `actives[]` 数组时，建议将**高频核心/先手铺垫招（如破防/破闪/定身/二连）置于前位，高耗自定终结招置于次位**，既符合人类玩家从低级解锁到高级解锁的直觉顺序，也令测试脚本模拟出合理的先手铺垫节奏。
3. **须同步更新的既有单元测试（仅测试代码，不占 `code_gzip9`）**：
   - `packages/engine/tests/v105-exp-pacing-and-specials-vm.test.ts:634-684`：将绝招盘点硬断言从 `22` 门 / `26` 招更新为 `v1.1.1` 实际数量（`36` 门 / `51` 招或 `37` 门 / `52` 招），并核验常态最大同场绝招 `<= 4`、临时缴械 `<= 6`。
   - `apps/mobile-web/tests/v105-flat-specials-and-combat-help.test.tsx:318`：若启用 Tier B 为 `skill_guiyuan_force` 补绝招，须将该行「无绝招行」断言改测另一门 0 招功（如 `basic_force` 或知识功）或更新为校验 `归元固气`。
4. **洁净室与零图形门禁自检**：
   - 所有新增 26 个绝招名、描述、`cast_prose` 落地后须一并跑通 `content:lint`、`check:cleanroom`、`check:zero-graphics`、`content:balance-check`、`check:pwa-artifacts -- --all` 与 `anping-demo.bundle.json` SHA-256 逐字节比对。
