# `wuxia-mud` `v1.1.6` 仓内单一真源实施详表（附表 A~E）

本文档与 [v116-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.6/v116-design-spec.md)（Spec v1.2）配套冻结，固化全部 5 张精确实施详表，确保 Wave 1 / Wave 2 开发者及独立 CR 审查员**零依赖临时 scratch 文件**即可按仓内真源 100% 精准施工。全部 ID 均已对照 `wuxia-world.bundle.json` 逐条验真。

---

## 附表 A：`bounty_pool` 24 套正邪流派精确单字段 ID 表（放 `pack3_jianghu_finale/patches.yaml`）

### A.1 4 档兵刃自动映射表（按 `scaledEffLv <45 / <105 / <180 / >=180`）

| `weapon_type` | Tier 1 (`<45`) | Tier 2 (`45..104`) | Tier 3 (`105..179`) | Tier 4 (`>=180`) |
| :--- | :--- | :--- | :--- | :--- |
| `sword` | `item_long_sword` (12) | `item_qiushui_sword` (24) | `item_weapon_hanmei_sword` (46) | `item_weapon_liangyi_sword` (64) |
| `blade` | `item_iron_blade` (13) | `item_steel_blade` (22) | `item_weapon_zhenyuan_blade` (52) | `item_weapon_duanchao_blade` (78) |
| `staff` | `item_oak_staff` (12) | `item_oak_staff` (12) | `item_weapon_panlong_staff` (54) | `item_weapon_chilian_staff` (84) |
| `whip` | `item_leather_whip` (11) | `item_leather_whip` (11) | `item_weapon_silver_whip` (36) | `item_weapon_liuxia_whip` (66) |

### A.2 24 套流派精确单字段 ID 表（闭环 `ENG-P0-03`：`R8/E6 min_tier=3`，全流派配同档 `unarmed_skill`）

> 校验说明：采用恒等式 `sp = ceil(2*eff/3)`、`b = (eff - sp)*2` 后，Tier 2（`eff 45..104` -> `sp 30..70`）与 Tier 3（`eff 105..179` -> `sp 70..120`）下全部 24 套在解锁档起均可真实施放门派绝招。

| `id` | `track` | `name` / `title` | `gender` | `min_tier` | `weapon_type` | `atk_skill` | `unarmed_skill` | `dodge_skill` | `force_skill` |
| :--- | :---: | :--- | :---: | :---: | :---: | :--- | :--- | :--- | :--- |
| `r_changquan` | righteous | 翻山虎 · 草莽恶霸 | male | 1 | null | `skill_wuguan_changquan` | `skill_wuguan_changquan` | `skill_wuguan_yanhui_step` | `skill_guiyuan_force` |
| `r_qingshuang` | righteous | 厉三刀 · 黑风悍匪 | male | 1 | blade | `skill_xuanzhen_qingshuang_blade` | `skill_bagua_zhuanbu_palm` | `skill_bagua_tagang_step` | `skill_bagua_zhenyue_force` |
| `r_chuxue` | righteous | 断魂客 · 叛门剑匪 | male | 1 | sword | `skill_lingxue_chuxue_sword` | `skill_lingxue_shuofeng_claw` | `skill_lingxue_jinghong_step` | `skill_lingxue_hanyu_force` |
| `r_wuding` | righteous | 独行鼠 · 飞贼惯盗 | male | 1 | null | `skill_xuanying_wuding_fist` | `skill_xuanying_wuding_fist` | `skill_xuanying_mizong_step` | `skill_xuanying_cangming_force` |
| `r_pozhen` | righteous | 铁头陀 · 恶僧狂徒 | male | 1 | null | `skill_chilian_pozhen_fist` | `skill_chilian_pozhen_fist` | `skill_chilian_yunhe_step` | `skill_chilian_huyuan_force` |
| `r_zhemei` | righteous | 采花贼 · 淫邪浪子 | male | 2 | null | `skill_huajian_zhemei_hand` | `skill_huajian_zhemei_hand` | `skill_huajian_jingdie_step` | `skill_huajian_fanghua_force` |
| `r_chisha` | righteous | 枯骨手 · 毒掌逃犯 | male | 2 | null | `skill_xiaoyao_chisha_claw` | `skill_xiaoyao_chisha_claw` | `skill_xuanying_mizong_step` | `skill_xuanying_cangming_force` |
| `r_duanchao` | righteous | 青面豺 · 劫道刀魁 | male | 2 | blade | `skill_xuanying_duanchao_blade` | `skill_xuanying_wuding_fist` | `skill_xuanying_mizong_step` | `skill_xuanying_cangming_force` |
| `r_pojun` | righteous | 铁面枭 · 邪道护法 | male | 2 | null | `skill_xiaoyao_pojun_fist` | `skill_xiaoyao_pojun_fist` | `skill_xiaoyao_liufeng_step` | `skill_xiaoyao_yangyuan_force` |
| `r_liuxia` | righteous | 血煞姬 · 叛逃邪婢 | female | **3** | whip | `skill_huajian_liuxia_whip` | `skill_huajian_zhemei_hand` | `skill_huajian_jingdie_step` | `skill_huajian_fanghua_force` |
| `r_liangyi` | righteous | 阴风道 · 叛教妖道 | male | 3 | sword | `skill_xuanzhen_liangyi_sword` | `skill_xuanzhen_liangyi_fist` | `skill_xuanzhen_tayun_step` | `skill_xuanzhen_liangyi_force` |
| `r_jinglan` | righteous | 鬼影煞 · 惊澜逃凶 | male | 3 | blade | `skill_xiaoyao_jinglan_blade` | `skill_xiaoyao_pojun_fist` | `skill_xiaoyao_liufeng_step` | `skill_lingxue_hanyu_force` |
| `e_changquan` | evil | 铁衣捕头 · 郡府缉捕 | male | 1 | null | `skill_wuguan_changquan` | `skill_wuguan_changquan` | `skill_wuguan_yanhui_step` | `skill_guiyuan_force` |
| `e_qingshuang` | evil | 金刀护院 · 世家武师 | male | 1 | blade | `skill_xuanzhen_qingshuang_blade` | `skill_bagua_zhuanbu_palm` | `skill_bagua_tagang_step` | `skill_bagua_zhenyue_force` |
| `e_chuxue` | evil | 清风剑卫 · 名宿门徒 | male | 1 | sword | `skill_lingxue_chuxue_sword` | `skill_lingxue_shuofeng_claw` | `skill_lingxue_jinghong_step` | `skill_lingxue_hanyu_force` |
| `e_wuding` | evil | 巡风暗探 · 官府密探 | male | 1 | null | `skill_xuanying_wuding_fist` | `skill_xuanying_wuding_fist` | `skill_xuanying_mizong_step` | `skill_xuanying_cangming_force` |
| `e_pozhen` | evil | 赤胆校尉 · 巡城武官 | male | 1 | null | `skill_chilian_pozhen_fist` | `skill_chilian_pozhen_fist` | `skill_chilian_yunhe_step` | `skill_chilian_huyuan_force` |
| `e_shuofeng` | evil | 寒霜剑姬 · 凌雪巡使 | female | 2 | sword | `skill_lingxue_hanmei_sword` | `skill_lingxue_shuofeng_claw` | `skill_lingxue_jinghong_step` | `skill_lingxue_hanyu_force` |
| `e_liangyi` | evil | 义盟游侠 · 正道巡察 | male | 2 | sword | `skill_xuanzhen_liangyi_sword` | `skill_xuanzhen_liangyi_fist` | `skill_xuanzhen_tayun_step` | `skill_xuanzhen_liangyi_force` |
| `e_kaishan` | evil | 镇关刀客 · 北境豪杰 | male | 2 | blade | `skill_bagua_kaishan_blade` | `skill_bagua_dingyue_palm` | `skill_bagua_tagang_step` | `skill_bagua_zhenyue_force` |
| `e_jifeng` | evil | 镇岳镖师 · 名门总镖 | male | 2 | staff | `skill_chilian_jifeng_staff` | `skill_chilian_pozhen_fist` | `skill_chilian_yunhe_step` | `skill_chilian_huyuan_force` |
| `e_liuxia` | evil | 梅影女侠 · 栖霞游侠 | female | **3** | whip | `skill_huajian_liuxia_whip` | `skill_huajian_zhemei_hand` | `skill_huajian_jingdie_step` | `skill_huajian_fanghua_force` |
| `e_liangyi_f` | evil | 松鹤义士 · 护道名宿 | male | 3 | null | `skill_xuanzhen_liangyi_fist` | `skill_xuanzhen_liangyi_fist` | `skill_xuanzhen_tayun_step` | `skill_xuanzhen_liangyi_force` |
| `e_dingyue` | evil | 青莲长老 · 南疆义首 | male | 3 | null | `skill_bagua_dingyue_palm` | `skill_bagua_dingyue_palm` | `skill_bagua_tagang_step` | `skill_bagua_zhenyue_force` |

---

## 附表 B：驿道 4 档护镖匪首与 2 件赃物完整 YAML 字段表（闭环 `ENG-P1-02` + `UX-P1-03`）

### B.1 新增 2 件可典当赃物（`content/packs/pack3_jianghu_finale/items.yaml`）

| `id` | `name` | `type` | `price` (7 折当价) | 标志 | 描述 |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `item_misc_stolen_ingot` | `劫掠官银锭` | `misc` | `1500` (`1050`) | `sellable: true, droppable: true, key_item: false` | `自劫镖匪首处夺回的私铸官银，可赴当铺或行商处兑银。` |
| `item_misc_tribute_jade` | `贡银玉匣` | `misc` | `4000` (`2800`) | `sellable: true, droppable: true, key_item: false` | `劫匪自商队抢掠的雕花玉匣，赴当铺或行商处可兑重金。` |

### B.2 4 名孤立护镖匪首全字段数值表（`content/packs/pack3_jianghu_finale/npcs.yaml`，不挂 `node.npcs`）

> 全部共同字段：`gender: male`、`alignment: evil`、`role_tag: hostile`、`can_spar: false`、`killable: false`、`kill_morals_delta: 0`、`ai_profile: master`、`combat_stats.maxmp: 0`、`mp: 0`、`exp_reward: 0`、`pot_reward: 0`（成长由 `combat.ts` 动态按 `0.4x` 结算，防刷爆经验潜能）。

| 档位 / 显现条件 / 对话选项标签 | `id` / `name` / `title` | 基础属性 (`exp/hp/atk/pdef/hit/eva`) | 四维与内力 (`str/agi/int/bon/fp/fpp`) | 兵器与装配 (`equipped_weapon_id` / `equipped_skills` / `skill_levels`) | 战利 (`gold_drop` + `drops`) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **一档 · 初镖**<br>`3,000 <= exp < 150,000`<br>`初镖·护安平商车（决斗·宜1万经验·900两）` | `npc_p3_escort_bandit_1`<br>拦路山魁 · 劫道头目 | `12000 / 420 / 18 / 12 / 12 / 10` | `26 / 24 / 20 / 26 / 320 / 14` | 无兵器；`unarmed/parry: skill_chilian_pozhen_fist`、`dodge: skill_wuguan_yanhui_step`、`force: skill_guiyuan_force`；对应基本功全 `55`、专精全 `45` | `900` + `item_jinchuang_yao` (0.70) |
| **二档 · 中镖**<br>`50,000 <= exp < 800,000`<br>`中镖·护中原商队（决斗·宜10万经验·4200两+赃银）` | `npc_p3_escort_bandit_2`<br>赤风刀魁 · 官道悍匪 | `120000 / 1050 / 34 / 26 / 24 / 22` | `36 / 34 / 28 / 36 / 1050 / 26` | `item_weapon_zhenyuan_blade`；`weapon/parry: skill_bagua_kaishan_blade`、`unarmed: skill_bagua_zhuanbu_palm`、`dodge: skill_bagua_tagang_step`、`force: skill_bagua_zhenyue_force`；基本全 `125`、专精全 `105` | `4200` + `item_med_shengji_paste` (0.60) + `item_misc_stolen_ingot` (0.45) |
| **三档 · 重镖**<br>`200,000 <= exp < 1,200,000`<br>`重镖·押剑炉玄铁（决斗·宜40万经验·10500两+赃银）` | `npc_p3_escort_bandit_3`<br>寒鸦毒首 · 幽谷毒客 | `420000 / 1650 / 46 / 36 / 34 / 32` | `44 / 46 / 38 / 44 / 1850 / 38` | 无兵器；`unarmed/parry: skill_xiaoyao_chisha_claw`、`dodge: skill_xuanying_mizong_step`、`force: skill_xuanying_cangming_force`；基本全 `185`、专精全 `160` | `10500` + `item_med_jiedu_pill` (0.70) + `item_misc_stolen_ingot` (qty 2, 0.45) |
| **四档 · 大镖**<br>`exp >= 1,000,000`<br>`大镖·护六派贡镖（决斗·宜100万经验·2万两+玉匣）` | `npc_p3_escort_bandit_4`<br>沧溟总魁 · 九州镖枭 | `1050000 / 2750 / 58 / 48 / 42 / 40` | `54 / 54 / 48 / 54 / 2900 / 56` | `item_weapon_duanchao_blade`；`weapon/parry: skill_xuanying_duanchao_blade`、`unarmed: skill_xuanying_wuding_fist`、`dodge: skill_xuanying_mizong_step`、`force: skill_xuanying_cangming_force`；基本全 `230`、专精全 `205` | `20000` + `item_med_huiyang_pill` (0.35) + `item_misc_tribute_jade` (0.50) |

> 挂载方式：`pack3_jianghu_finale/patches.yaml` 通过 `dialogue_patches` 向 `dlg_p2_shen_shaoyou` 的 `start` 节点 `append_choices` 追加 4 项（不改原 `ask_cake_quest` / `deliver_osmanthus_cakes` / `spar_shen` / `leave`）。

---

## 附表 C：29 条全传闻 `rumor_guides` 多阶段映射表（统一放 `pack3_jianghu_finale/patches.yaml`，闭环 `ENG-P1-03` & `ENG-P2-01`）

> 永久风物传闻 `rumor_anping_mingxin_merit` 与 `rumor_anping_well` 不纳入导引（共 31 条传闻中 29 条可推进）。所有多阶段条件自上而下命中首条，末步无 `when` 兜底。

| `rumor_id` | `title` (`<=8`字) | 阶段规则（`when` -> `node_id` / `npc_id` / `hint`） |
| :--- | :--- | :--- |
| `rumor_wuguan_badge` | `武馆内功` | 兜底 -> `anping_wuguan` / `npc_wu_instructor` / `出示木牌` |
| `rumor_anping_bounty_ruffian` | `缉疤面徒` | `npc_defeated(npc_evil_ruffian>=1)` -> `anping_yamen`/`npc_anping_chen_butou`/`领赏`；兜底 -> `anping_north_road`/`npc_evil_ruffian`/`击退恶徒` |
| `rumor_anping_bounty_heifeng` | `缉黑风匪` | `npc_defeated(npc_anping_heifeng_bandit>=1)` -> `anping_yamen`/`npc_anping_chen_butou`/`领赏`；兜底 -> `anping_north_road`/`npc_anping_heifeng_bandit`/`击退悍匪` |
| `rumor_anping_q1_glasses` | `寻老花镜` | `has_item(item_old_glasses>=1)` -> `anping_market`/`npc_anping_zhang_tailor`/`交还老花镜`；`has_item(item_tanghulu>=1)` -> `anping_academy`/`npc_anping_gu_xiansheng`/`换老花镜`；兜底 -> `anping_inn`/`npc_anping_liu_sanniang`/`买冰糖葫芦` |
| `rumor_anping_q2_pork` | `捎鲜猪肉` | `has_item(item_fresh_pork>=1)` -> `anping_smithy`/`npc_anping_tie_laohan`/`赠鲜猪肉`；兜底 -> `anping_market`/`npc_anping_sun_butcher`/`买鲜猪肉` |
| `rumor_anping_q3_qingli` | `钓十五鲤` | 兜底 -> `anping_south_pond` / `npc_anping_old_angler` / `垂钓换剑` |
| `rumor_p2_q4_chenbo` | `陈伯残卷` | `npc_defeated(npc_p2_bagua_traitor>=1)` -> `zhenyuan_gate`/`npc_p2_bagua_chenbo`/`换拳谱`；兜底 -> `zhenyuan_gate`/`npc_p2_bagua_traitor`/`夺回残卷` |
| `rumor_p2_q5_qingyan` | `桂花米糕` | `has_item(item_osmanthus_cake>=10)` -> `central_crossroads`/`npc_p2_shen_shaoyou`/`赠米糕`；兜底 -> `anping_inn`/`npc_anping_liu_sanniang`/`买十份米糕` |
| `rumor_p2_q6_hanmei_cliff` | `雪崖剑碑` | `npc_defeated(npc_p2_lingxue_leopard>=1)` -> `hanmei_cliff`/-/ `察看剑碑`；兜底 -> `hanmei_cliff`/`npc_p2_lingxue_leopard`/`压服雪豹` |
| `rumor_p2_yuntai_hollow` | `幽谷微刻` | `any(has_item(item_old_glasses>=1), has_item(item_acc_brass_glasses>=1))` -> `yuntai_hollow`/-/ `察微刻石壁`；兜底 -> `anping_market`/`npc_anping_zhang_tailor`/`购铜框镜` |
| `rumor_p3_jianlu_valley` | `剑炉试炼` | `npc_defeated(npc_p3_jianlu_shen_qingshuang>=1)` -> `jianlu_gate`/`npc_p3_jianlu_shen_qingshuang`/`复命入炉`；兜底 -> `jianlu_gate`/`npc_p3_jianlu_shen_qingshuang`/`四兵试炼` |
| `rumor_p3_q8_zihao` | `紫毫换经` | `has_item(item_misc_zihao_brush>=1)` -> `huajian_path`/`npc_p3_huajian_qingmo`/`换养元录`；兜底 -> `anping_academy`/`npc_anping_gu_xiansheng`/`答诗谜` |
| `rumor_p3_q9_duanchao` | `肉包换诀` | `has_item(item_steamed_bun>=10)` -> `xuanying_ferry`/`npc_p3_xuanying_lu_xiaopang`/`赠热肉包`；兜底 -> `anping_inn`/`npc_anping_liu_sanniang`/`买十只肉包` |
| `rumor_p3_q10_gold_scale` | `培元换甲` | `any(has_item(item_med_peiyuan_pill>=1), flag(flag_p3_xuanying_chest_opened=true))` -> `chilian_post`/`npc_p3_chilian_yishi`/`换细鳞甲`；兜底 -> `xuanying_ferry`/-/ `寻暗礁木箱` |
| `rumor_p3_q10_liuxia_whip` | `玉笛换鞭` | `has_item(item_misc_purple_flute>=1)` -> `huajian_pavilion`/`npc_p3_huajian_sang_feihong`/`换流霞鞭`；兜底 -> `chilian_post`/`npc_p3_chilian_yishi`/`寻紫竹玉笛` |
| `rumor_p2_xuanzhen_trial` | `玄真试炼` | `npc_defeated(npc_p2_yuntai_traitor>=1)` -> `yuntai_courtyard`/`npc_p2_yuntai_heting`/`复命`；兜底 -> `yuntai_foot`/`npc_p2_yuntai_traitor`/`清剑匪` |
| `rumor_p2_lingxue_trial` | `凌雪试炼` | `npc_defeated(npc_p2_lingxue_bandit>=1)` -> `hanmei_garden`/`npc_p2_lingxue_qin_fengjian`/`复命`；兜底 -> `hanmei_pass`/`npc_p2_lingxue_bandit`/`驱匪首` |
| `rumor_p3_huajian_trial` | `花间试炼` | `npc_defeated(npc_p3_huajian_qingmo>=1)` -> `huajian_pavilion`/`npc_p3_huajian_su_wanci`/`拜师深造`；兜底 -> `huajian_path`/`npc_p3_huajian_qingmo`/`切磋考校` |
| `rumor_p3_chilian_trial` | `赤莲试炼` | `npc_defeated(npc_p3_chilian_bully>=1)` -> `chilian_square`/`npc_p3_chilian_tangzhu`/`复命`；兜底 -> `chilian_post`/`npc_p3_chilian_bully`/`清恶霸` |
| `rumor_p3_xuanying_trial` | `玄影试炼` | `npc_defeated(npc_p3_xuanying_pirate>=1)` -> `xuanying_cliff`/`npc_p3_xuanying_shen_moyi`/`复命`；兜底 -> `xuanying_ferry`/`npc_p3_xuanying_pirate`/`压服海寇` |
| `rumor_p3_liuling_campaign` | `连破六岭` | 依次判密图：`key_p3_map_heifeng`->`heifeng_stronghold`/`npc_p3_liuling_heifeng_chief`；`key_p3_map_shuanglang`->`shuanglang_cove`/`npc_p3_liuling_shuanglang_chief`；`key_p3_map_tieji`->`tieji_slope`/`npc_p3_liuling_tieji_chief`；`key_p3_map_duanhun`->`duanhun_ravine`/`npc_p3_liuling_duanhun_chief`；`key_p3_map_chiyan`->`chiyan_fort`/`npc_p3_liuling_chiyan_chief`；`key_p3_map_hanya`->`hanya_ridge`/`npc_p3_liuling_hanya_chief`；兜底->`anping_yamen`/`npc_anping_chen_butou`/`领密图` |
| `rumor_p3_stele_xuanzhen` | `两仪古碑` | 兜底 -> `yuntai_hall` / `npc_p2_yuntai_xuanwei` / `切磋请碑` |
| `rumor_p3_stele_bagua` | `镇远古碑` | 兜底 -> `zhenyuan_hall` / `npc_p2_bagua_yan_zidian` / `切磋请碑` |
| `rumor_p3_stele_lingxue` | `寒梅古碑` | 兜底 -> `hanmei_hall` / `npc_p2_lingxue_bai_chenshuang` / `切磋请碑` |
| `rumor_p3_stele_huajian` | `栖霞古碑` | 兜底 -> `huajian_chamber` / `npc_p3_huajian_li_qingyi` / `切磋请碑` |
| `rumor_p3_stele_chilian` | `赤莲古碑` | 兜底 -> `chilian_hall` / `npc_p3_chilian_yu_canglan` / `切磋请碑` |
| `rumor_p3_stele_xuanying` | `沧溟古碑` | 兜底 -> `xuanying_hall` / `npc_p3_xuanying_xie_wuying` / `切磋请碑` |
| `rumor_anping_six_steles` | `六块古碑` | 集齐 6 碑（`key_p3_stele_{xuanzhen,bagua,lingxue,huajian,chilian,xuanying}`）且 `morals < 100` -> `guixu_altar`/`npc_p3_guixu_mingxin`/`归墟渡劫`；集齐 6 碑 -> `guixu_altar`/`npc_p3_guixu_shadow`/`归墟决战`；否则依次按缺哪块碑指向对应上表 6 座掌门殿与掌门（玄真->八卦->凌雪->花间->赤莲->玄影） |
| `rumor_p3_mingxin_guixu` | `归墟之约` | 集齐 6 碑 -> `guixu_altar`/`npc_p3_guixu_mingxin`/`赴归墟坛`；兜底 -> `central_south_road`/-/ `察六碑槽` |

---

## 附表 D：12 枚全活高频 `combat_prose.pt` 态势签与三态协议表（闭环 `ENG-P0-05` + `UX-P0-01/P0-02`）

> 放置于 `content/packs/anping_town/patches.yaml` `combat_prose.pt`（精确 12 元组，索引 `0..11` 对应态势码 `1..12`）。引擎 `CombatFrameSnapshot.pt = [selfCode, enemyCode]`：`1..12` 更新、`0` 沿用该侧上拍、`-1` 显式清零（`hp <= 0` 或战初）。样式类：`'p'` -> `.vs-pt.span-parry`、`'a'` -> `.vs-pt.span-accent`、`'d'` -> `.vs-pt.span-damage`，统一 `font-weight: 400`。

| 码 `id` | 短词 | 白话释义（入 `combat_help`） | `sev` | 阵营 | 精确触发条件（按侧优先级自上而下命中首条） |
| :---: | :--- | :--- | :---: | :---: | :--- |
| `1` | `背水反扑` | `危血反击，攻势骤烈` | `'a'` | 攻方 | 攻方 `< 30%` 满血且刚打出 `relTier >= 2` 直接伤害 |
| `2` | `破其门户` | `破防透劲，抢得破口` | `'p'` | 攻方 | 攻方刚触发 `brokeStance` 或 `ignore_pdef_pct > 0` 直接命中 |
| `3` | `连击压制` | `多段连中，攻势如潮` | `'p'` | 攻方 | 攻方多段绝招 `landed >= 2` |
| `4` | `势如破竹` | `劲力透体，占得上风` | `'p'` | 攻方 | 攻方刚打出 `relTier >= 3`（>=26% 满血）或血量压制拐点 `pv[0]`（攻 >50% 将守压破 <=50%） |
| `5` | `稳步进招` | `招式绵密，伺机进逼` | `'p'` | 攻方 | 攻方直接命中 `relTier >= 1`（常规实劲，保每场前 2 合双卡即活、零跳动） |
| `6` | `刚遭重创` | `重手透骨，气血翻涌` | `'d'` | 守方 | 守方吃 `relTier >= 3`（>=26%）**或** `getInjuryScaleIndex` 跨入重伤档（`prevScale < 4 && nextScale >= 4`，即跌破 `40%`） |
| `7` | `受创吃痛` | `硬吃一记，身形微晃` | `'a'` | 守方 | 守方吃 `relTier === 2`（11%~25%）且仍 `>= 40%` 血（彻底防 `略受微伤` + `刚遭重创` 打架） |
| `8` | `运劲蓄势` | `提气架势，蓄力待发` | `'p'` | 攻/施招方 | 刚施放 0 段自益架势技，或普通/绝招满足 **`fpSpent > 0 && maxFpPlus > 0 && fpSpent >= maxFpPlus * 0.67`**（且未命中 1~5） |
| `9` | `硬架微震` | `勉力格挡，腕臂发麻` | `'a'` | 守方 | 守方重击招架（`out === 'parry' && hpDmg / fullHp > 0.015`） |
| `10` | `稳守卸力` | `门户严整，巧劲化开` | `'p'` | 守方 | 守方轻卸招架（`out === 'parry' && !heavy`） |
| `11` | `身法游走` | `步履轻灵，避过锋芒` | `'p'` | 守方 | 守方闪避成功（`out === 'dodge'`） |
| `12` | `吐纳调息` | `吐纳归元，气息渐复` | `'p'` | 施动方 | 刚执行 `吸气平复` 或 `战中服药`（彻底与 `回稳 1合` 去撞名） |

---

## 附表 E：Step 0 `world_copy` 精确白名单与 `demo/mock` 关键字兜底表（闭环 `ENG-P0-02`）

> `world_copy` 放于 `content/packs/anping_town/patches.yaml`，严禁写入 `anping-demo.bundle.json`。

### E.1 显式排除（绝对保留在 TS/TSX 中，不下沉）
- `ending.ts` 11 条 `epitaphTitle` + 4 条 `defaultTitle`；
- **`forge.ts:L71, L79`**（单参 `validateCustomWeaponBaseName` 线上校验）与 **`forge.ts:L212`**（`FORGE_TRIAL_HINT`）；
- `ContextQuickTextRow.tsx` `'正邪分界：侠义满...'`；`PureTextOverlaySheet.tsx` `'装后可在「休整」...'`；`engine.ts:L612` `'床榻小憩无法治愈内伤'`；`stats.ts:L270` `'手持兵刃时无法用空手武功招架'`；`TextBlockView.tsx:L89` `'· 见：'`。

### E.2 `world_copy.ui[0..12]`（13 条，**`wuxia-world` 文案必须与现行源码逐字完全一致**）

| 索引 | 源码精确锚点 | `anping-demo` 安全短兜底 |
| :---: | :--- | :--- |
| `0` | `ContextQuickTextRow.tsx:L226` | `'武学装配招式，缺内回休整打坐。'` |
| `1` | `ContextQuickTextRow.tsx:L238` | `'未装配带绝招的门派武功。'` |
| `2` | `ContextQuickTextRow.tsx:L468` | `'需先装内功'` |
| `3` | `ContextQuickTextRow.tsx:L586` | `'潜能不足'` |
| `4` | `ContextQuickTextRow.tsx:L635` | `'请输入2~4字神兵名'` |
| `5` | `ContextQuickTextRow.tsx:L800` | `'切磋复原涨历练；决斗分生死'` |
| `6` | `ContextQuickTextRow.tsx:L843` | `'分四档运劲增伤'` |
| `7` | `PureTextOverlaySheet.tsx:L192` | `'属性 · 基本功 · 打坐 · 战斗速查'` |
| **`8`** | **`PureTextOverlaySheet.tsx:L329`** | **`'身负内伤，请先疗伤。'`** *(强制含 `身负内伤`，守 `storage-and-shell.test.tsx:L233`)* |
| `9` | `PureTextOverlaySheet.tsx:L339` | `'当前仅以基本功应敌'` |
| `10` | `PureTextOverlaySheet.tsx:L378` | `'其余槽位暂按基本功'` |
| `11` | `PureTextOverlaySheet.tsx:L380` | `'暂按基本功应敌'` |
| `12` | `CharacterCreateView.tsx:L267` | `'八卦限男，花间限女'` |

### E.3 `world_copy.m[0..25]`（26 条引擎静态提示句，`wuxia-world` 逐字不变）

| 索引 | 源码精确锚点 | `demo/mock` 安全短兜底（加粗项为硬测试关键字守卫） |
| :---: | :--- | :--- |
| `0..7` | `forge.ts: L235, L274, L275, L301, L323, L324, L361, L365` | `'无铸剑名师'` / `'已有神兵'` / `'兵刃不符'` / `'（暂存临时存放）'` / `'请先初铸'` / `'尚有待选重铸'` / `'战中不可选'` / `'无待选神兵'` |
| `8..12` | `cultivation.ts: L533, L777, L793, L813, L816` | `'身负内伤，请先疗伤'` / `'请先打坐修内'` / `'潜能不足'` / `'非安全区'` / **`'身负内伤，请先疗伤'`** *(`L816` 守 `cultivation-clock-replay:L248`)* |
| `13..18` | `cultivation.ts: L884, L888, L908, L923, L952, L998` | `'外伤已满'` / `'内力不足'` / **`'战中不可运功疗伤'`** *(`L908` 守 `combat.test:L147`)* / `'内伤过重，请服药'` / `'战中不可恢复'` / **`'请先打坐修内'`** *(`L998` 守 `cultivation-clock-replay:L240`)* |
| `19..21` | `cultivation.ts: L1038, L1040, L1041` | `'请先装门派内功'` / `'需装门派内功'` / `'请吃药或休息'` |
| `22..25` | `queries.ts: L347, L1438, L1440, L1441` | `'室内禁飞'` / `'身负内伤且非安全区'` / **`'身负内伤，请先疗伤'`** *(`L1440` 守 `L248`)* / **`'回安全区打坐修内'`** *(`L1441` 守 `L241`)* |
