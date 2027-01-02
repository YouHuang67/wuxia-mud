# 《武侠文字坛（wuxia-mud）》`v1.2.0` 仓内单一真源实施数据总表（Spec v1.1 · Tables A–H）

- **配套主规格书**：[v120-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md)（Spec v1.1）
- **数据来源**：100% 一手抽取自实时生产包 `apps/mobile-web/dist-pwa/content/wuxia-world.ea7bf1057aa3.json`（`v1.1.6` 基线）及 `packages/engine/src/*`，严禁任何虚构 NPC、节点、旗标、变量或含冒号 ID（全量严格符合 `NonEmptyIdSchema = /^[a-z0-9_]+$/`）。
- **覆盖校验指标**：静态 NPC **`63/63`**、动态悬赏流派 **`24/24 + 2` 兜底**、显式跨圈/同源边 **`12`** 条、江湖闲言枢纽 **`10`** 处（100% 真仓 `node_id`）、江湖事迹 **`20`** 项（`bits 0..19`，100% 可达）、声线 **`12 + 1`**、名宿专属覆写与跨组声线锚卡 **`22`** 名、仓内自包含 `BanterCtx`/`when` 枚举与 `Red-01..15` 总表（Table H）。

---

## Table A：全图 63 名静态 NPC 社交与声线总档案（100% 实盘无遗漏）

字段缩写：`圈层` = `A`(六派 31) / `B`(安平 16) / `C`(驿道·六岭·护镖 12) / `D`(剑炉·归墟 4)；`辈分` = `S0`(异兽) / `S1`(少青) / `S2`(壮年中坚) / `S3`(长老名宿/长辈) / `S4`(宗师掌门/终局 Boss)；`心性 tp` = `a`(arrogant 狂傲) / `p`(proud_polite 托大守礼) / `c`(cautious 谨慎老辣) / `v`(civilian 良民/异兽短路)；`灵通度 it` = `0`(闭塞异兽) / `1`(偏远匪众) / `2`(门人/乡邻) / `3`(掌门/总枢/百晓生)；`tone覆写` = 仅特例偏离声线默认 `tone` 时填写；`ref_title` = 供 `{refNpc}` 敬称展开（未填则取 `name`）；`名宿` = 22 名招牌专属覆写（`#01..#22`）。

| # | `npc_id` | 姓名 | 性别 | 岁 | 门派 | 圈层 | 辈分 | `tp` | `it` | `voice_id` | `tone覆写` | `{self}` | `ref_title` | 名宿 |
|---:|---|---|---|---:|---|---|---|---|---:|---|---|---|---|---|
| 01 | `npc_anping_wang_apo` | 王阿婆 | female | 62 | `sect_none` | B | S3 | v | 2 | `v_scholar_gentle` | — | 老婆子 | — | — |
| 02 | `npc_anping_mingxin` | 明心禅师 | male | 48 | `sect_none` | B | S3 | c | 3 | `v_zen_monk` | — | 老衲 | 明心大师 | **#01** |
| 03 | `npc_wu_instructor` | 周教头 | male | 42 | `sect_none` | B | S2 | p | 3 | `v_bold_hero` | — | 周某 | — | **#02** |
| 04 | `npc_anping_tie_laohan` | 铁老汉 | male | 54 | `sect_none` | B | S3 | v | 2 | `v_artisan_steady` | `formal` | 老汉 | — | — |
| 05 | `npc_anping_bai_yaoshi` | 白药师 | male | 56 | `sect_none` | B | S3 | v | 2 | `v_scholar_gentle` | — | 老朽 | — | — |
| 06 | `npc_anping_zhang_tailor` | 张裁缝 | male | 58 | `sect_none` | B | S3 | v | 2 | `v_scholar_gentle` | — | 老汉 | — | — |
| 07 | `npc_anping_sun_butcher` | 孙二屠夫 | male | 35 | `sect_none` | B | S2 | p | 2 | `v_bold_hero` | — | 咱 | — | **#03** |
| 08 | `npc_anping_pawn_boss` | 钱掌柜 | male | 46 | `sect_none` | B | S3 | v | 2 | `v_scholar_gentle` | `formal` | 小的 | — | — |
| 09 | `npc_anping_liu_sanniang` | 柳三娘 | female | 34 | `sect_none` | B | S2 | v | 3 | `v_scholar_gentle` | `formal` | 奴家 | — | — |
| 10 | `npc_anping_mysterious_guest` | 黑衣神秘客 | male | 38 | `sect_none` | B | S2 | c | 3 | `v_frost_blade` | — | 我 | — | **#04** |
| 11 | `npc_anping_gu_xiansheng` | 顾先生 | male | 52 | `sect_none` | B | S3 | v | 2 | `v_scholar_gentle` | — | 老夫 | — | — |
| 12 | `npc_anping_chen_butou` | 陈捕头 | male | 39 | `sect_none` | B | S2 | p | 3 | `v_bold_hero` | — | 本捕头 | — | **#05** |
| 13 | `npc_anping_old_angler` | 钓叟老沈 | male | 64 | `sect_none` | B | S3 | c | 2 | `v_jianghu_ranger` | — | 老朽 | — | — |
| 14 | `npc_evil_ruffian` | 疤面恶徒 | male | 29 | `sect_none` | B | S2 | a | 1 | `v_fierce_bandit` | — | 爷爷 | — | **#06** |
| 15 | `npc_anping_heifeng_bandit` | 黑风悍匪 | male | 34 | `sect_none` | B | S2 | a | 1 | `v_fierce_bandit` | — | 老子 | — | — |
| 16 | `npc_p2_lone_hero_chu` | 楚寒江 | male | 56 | `sect_none` | B | S4 | c | 3 | `v_grandmaster` | — | 老夫 | 楚前辈 | **#07** |
| 17 | `npc_p2_shen_shaoyou` | 沈少游 | male | 33 | `sect_none` | C | S2 | c | 3 | `v_jianghu_ranger` | — | 沈某 | — | **#08** |
| 18 | `npc_p2_yan_jiuzhen` | 阎九针 | male | 49 | `sect_none` | C | S3 | c | 3 | `v_venom_sinister` | — | 阎某 | — | **#09** |
| 19 | `npc_p2_yuntai_daotong` | 知客小道 | male | 17 | `sect_xuanzhen` | A | S1 | p | 2 | `v_scholar_gentle` | `taoist` | 小道 | — | — |
| 20 | `npc_p2_yuntai_traitor` | 叛门剑匪 | male | 31 | `sect_none` | A | S2 | a | 1 | `v_venom_sinister` | — | 某 | — | — |
| 21 | `npc_p2_yuntai_songfeng` | 松风道人 | male | 44 | `sect_xuanzhen` | A | S2 | c | 2 | `v_grandmaster` | `taoist` | 贫道 | 松风师叔 | — |
| 22 | `npc_p2_yuntai_heting` | 鹤亭道人 | male | 52 | `sect_xuanzhen` | A | S3 | c | 2 | `v_grandmaster` | `taoist` | 贫道 | 鹤亭长老 | — |
| 23 | `npc_p2_yuntai_xuanwei` | 玄微真人 | male | 68 | `sect_xuanzhen` | A | S4 | c | 3 | `v_grandmaster` | `taoist` | 贫道 | 玄微真人 | **#10** |
| 24 | `npc_p2_bagua_chenbo` | 老仆陈伯 | male | 63 | `sect_none` | A | S3 | v | 2 | `v_scholar_gentle` | — | 老奴 | — | — |
| 25 | `npc_p2_bagua_traitor` | 堡外叛徒 | male | 34 | `sect_none` | A | S2 | a | 1 | `v_venom_sinister` | — | 某 | — | — |
| 26 | `npc_p2_bagua_tie_zhenyue` | 铁震岳 | male | 41 | `sect_bagua` | A | S2 | p | 2 | `v_bold_hero` | — | 某家 | 铁教习 | — |
| 27 | `npc_p2_bagua_han_qianren` | 韩千刃 | male | 48 | `sect_bagua` | A | S3 | c | 2 | `v_bold_hero` | — | 韩某 | 韩副堡主 | — |
| 28 | `npc_p2_bagua_yan_zidian` | 严紫电 | male | 60 | `sect_bagua` | A | S4 | p | 3 | `v_bold_hero` | — | 严某 | 严堡主 | **#11** |
| 29 | `npc_p2_lingxue_guard` | 看山弟子 | male | 21 | `sect_lingxue` | A | S1 | p | 2 | `v_jianghu_ranger` | — | 在下 | — | — |
| 30 | `npc_p2_lingxue_bandit` | 寒岭匪首 | male | 36 | `sect_none` | A | S2 | a | 1 | `v_fierce_bandit` | — | 老子 | — | — |
| 31 | `npc_p2_lingxue_lingshuang` | 凌霜教习 | female | 34 | `sect_lingxue` | A | S2 | p | 2 | `v_frost_blade` | — | 我 | — | — |
| 32 | `npc_p2_lingxue_qin_fengjian` | 秦封剑 | male | 45 | `sect_lingxue` | A | S2 | c | 2 | `v_frost_blade` | — | 秦某 | 秦长老 | — |
| 33 | `npc_p2_lingxue_bai_chenshuang` | 白沉霜 | female | 54 | `sect_lingxue` | A | S4 | c | 3 | `v_frost_blade` | — | 我 | 白掌门 | **#12** |
| 34 | `npc_p2_lingxue_leopard` | 守碑雪豹 | unknown | 12 | `sect_none` | A | S0 | v | 0 | `v_beast` | `none` | （禁） | — | **#13** |
| 35 | `npc_p3_huajian_meipopo` | 梅婆婆 | female | 64 | `sect_huajian` | A | S3 | c | 2 | `v_grandmaster` | — | 老婆子 | — | — |
| 36 | `npc_p3_huajian_qingmo` | 侍墨清墨 | female | 22 | `sect_huajian` | A | S1 | p | 2 | `v_scholar_gentle` | — | 清墨 | — | — |
| 37 | `npc_p3_huajian_su_wanci` | 苏晚词 | female | 34 | `sect_huajian` | A | S2 | c | 2 | `v_heroine_swift` | — | 晚词 | 苏师叔 | — |
| 38 | `npc_p3_huajian_sang_feihong` | 桑飞虹 | female | 37 | `sect_huajian` | A | S2 | p | 2 | `v_heroine_swift` | — | 我 | 桑长老 | — |
| 39 | `npc_p3_huajian_li_qingyi` | 李清漪 | female | 46 | `sect_huajian` | A | S4 | c | 3 | `v_grandmaster` | — | 本阁 | 李阁主 | **#14** |
| 40 | `npc_p3_chilian_yishi` | 南疆义士 | male | 38 | `sect_none` | A | S2 | p | 2 | `v_bold_hero` | — | 某家 | — | — |
| 41 | `npc_p3_chilian_bully` | 伪冒恶霸 | male | 35 | `sect_none` | A | S2 | a | 1 | `v_fierce_bandit` | — | 老子 | — | — |
| 42 | `npc_p3_chilian_fang_zhishi` | 方执事 | male | 43 | `sect_chilian` | A | S2 | p | 2 | `v_bold_hero` | — | 方某 | — | — |
| 43 | `npc_p3_chilian_tangzhu` | 赤莲堂主 | male | 49 | `sect_chilian` | A | S3 | c | 2 | `v_bold_hero` | — | 本座 | — | — |
| 44 | `npc_p3_chilian_yu_canglan` | 余沧澜 | male | 58 | `sect_chilian` | A | S4 | p | 3 | `v_bold_hero` | — | 余某 | 余教主 | **#15** |
| 45 | `npc_p3_xuanying_lu_xiaopang` | 陆小胖 | male | 20 | `sect_xuanying` | A | S1 | c | 2 | `v_jianghu_ranger` | `peer` | 我 | — | — |
| 46 | `npc_p3_xuanying_pirate` | 海寇暗哨 | male | 33 | `sect_none` | A | S2 | a | 1 | `v_fierce_bandit` | — | 爷爷 | — | — |
| 47 | `npc_p3_xuanying_chenyuan` | 沉渊 | male | 39 | `sect_xuanying` | A | S2 | c | 2 | `v_shadow_assassin` | — | 某 | — | — |
| 48 | `npc_p3_xuanying_shen_moyi` | 沈墨衣 | female | 35 | `sect_xuanying` | A | S2 | c | 2 | `v_shadow_assassin` | — | 我 | 沈长老 | — |
| 49 | `npc_p3_xuanying_xie_wuying` | 谢无影 | male | 52 | `sect_xuanying` | A | S4 | c | 3 | `v_shadow_assassin` | — | 本座 | 谢岛主 | **#16** |
| 50 | `npc_p3_jianlu_shen_qingshuang` | 沈青霜 | female | 39 | `sect_none` | D | S2 | c | 2 | `v_frost_blade` | — | 我 | 沈夫人 | **#17** |
| 51 | `npc_p3_jianlu_feng_bailian` | 风百炼 | male | 57 | `sect_none` | D | S4 | c | 3 | `v_artisan_steady` | — | 老夫 | 风大匠 | **#18** |
| 52 | `npc_p3_liuling_hanya_chief` | 鸦羽寨主 | male | 37 | `sect_none` | C | S2 | c | 1 | `v_shadow_assassin` | — | 本寨主 | — | — |
| 53 | `npc_p3_liuling_chiyan_chief` | 赤岩悍首 | male | 41 | `sect_none` | C | S2 | a | 1 | `v_fierce_bandit` | — | 本寨主 | — | — |
| 54 | `npc_p3_liuling_duanhun_chief` | 断魂刀魁 | male | 43 | `sect_none` | C | S2 | a | 1 | `v_fierce_bandit` | — | 某 | — | — |
| 55 | `npc_p3_liuling_tieji_chief` | 铁棘重锤 | male | 46 | `sect_none` | C | S2 | a | 1 | `v_fierce_bandit` | — | 老子 | — | — |
| 56 | `npc_p3_liuling_shuanglang_chief` | 霜狼毒手 | male | 45 | `sect_none` | C | S2 | c | 2 | `v_venom_sinister` | — | 本寨主 | — | **#19** |
| 57 | `npc_p3_liuling_heifeng_chief` | 黑风总舵主 | male | 50 | `sect_none` | C | S4 | a | 2 | `v_fierce_bandit` | — | 本舵主 | — | **#20** |
| 58 | `npc_p3_guixu_shadow` | 黑衣剑尊 | male | 48 | `sect_none` | D | S4 | c | 3 | `v_frost_blade` | — | 我 | — | **#21** |
| 59 | `npc_p3_guixu_mingxin` | 明心禅师 | male | 58 | `sect_none` | D | S4 | c | 3 | `v_zen_monk` | — | 老衲 | 明心大师 | **#22** |
| 60 | `npc_p3_escort_bandit_1` | 拦路山魁 | male | 34 | `sect_none` | C | S2 | a | 1 | `v_fierce_bandit` | — | 爷爷 | — | — |
| 61 | `npc_p3_escort_bandit_2` | 赤风刀魁 | male | 38 | `sect_none` | C | S2 | a | 1 | `v_fierce_bandit` | — | 老子 | — | — |
| 62 | `npc_p3_escort_bandit_3` | 寒鸦毒首 | male | 42 | `sect_none` | C | S2 | a | 1 | `v_venom_sinister` | — | 某 | — | — |
| 63 | `npc_p3_escort_bandit_4` | 沧溟总魁 | male | 48 | `sect_none` | C | S3 | c | 2 | `v_fierce_bandit` | — | 本魁 | — | — |

> **核对与隔离注记（`UX-P0-03` 闭环）**：
> - `A=31` + `B=16` + `C=12` + `D=4` = **`63`**；`S0=1, S1=4, S2=32, S3=15, S4=11` = **`63`**；名宿专属覆写 = **`22`**；
> - 全图 **8 名良民/商贩**（`#01 王阿婆, #04 铁老汉, #05 白药师, #06 张裁缝, #08 钱掌柜, #09 柳三娘, #11 顾先生, #24 老仆陈伯`）全部归 `tp=v` + `formal` 极性，并由 L1 `R9_CIVILIAN_DUEL` **全阶段覆盖决斗槽位**（绝不回落任何粗豪/侠女 L3 池）；`#45 陆小胖` 移至 `v_jianghu_ranger (tone: peer)` 与 `采花贼 / 独行鼠` 物理切割；
> - `#60..#63` 护镖劫匪显式豁免个体旧败锁且 `combat.ts` 禁写 `m`。

---

## Table B：全图 24 套动态悬赏流派 + 2 项缺省兜底档案（零冒号 ID `bty_<archId>`）

全部动态悬赏以 **`bty_<archId>`** 建档于 `combat_banter.meta`（100% 符合 `NonEmptyIdSchema = /^[a-z0-9_]+$/`）；每单均为新鲜陌生人（`seenRealm = 63`，不入 `npcOverrides`）；`tp ∈ {a, p}` 均享对称盲区放宽线（`UX-P1-04`）。

| # | `meta` 键（无冒号） | 路线 | 名号 · 身份 | 性别 | 辈分 | `tp` | `voice_id` | `{self}` | 传闻归口 `gossip_tie` |
|---:|---|---|---|---|---|---|---|---|---|
| 01 | `bty_r_changquan` | righteous | 翻山虎 · 草莽恶霸 | male | S2 | a | `v_fierce_bandit` | 爷爷 | `group_liuling`, `bounty_r` |
| 02 | `bty_r_qingshuang` | righteous | 厉三刀 · 黑风悍匪 | male | S2 | a | `v_fierce_bandit` | 老子 | `group_liuling`, `bounty_r` |
| 03 | `bty_r_chuxue` | righteous | 断魂客 · 叛门剑匪 | male | S2 | a | `v_frost_blade` | 某 | `sect_lingxue`, `bounty_r` |
| 04 | `bty_r_wuding` | righteous | 独行鼠 · 飞贼惯盗 | male | S2 | c | `v_market_shrewd` | 咱 | `sect_xuanying`, `bounty_r` |
| 05 | `bty_r_pozhen` | righteous | 铁头陀 · 恶僧狂徒 | male | S2 | a | `v_fierce_bandit` | 洒家 | `sect_chilian`, `bounty_r` |
| 06 | `bty_r_zhemei` | righteous | 采花贼 · 淫邪浪子 | male | S2 | a | `v_market_shrewd` | 本公子 | `sect_huajian`, `bounty_r` |
| 07 | `bty_r_chisha` | righteous | 枯骨手 · 毒掌逃犯 | male | S3 | a | `v_venom_sinister` | 老夫 | `group_liuling`, `bounty_r` |
| 08 | `bty_r_duanchao` | righteous | 青面豺 · 劫道刀魁 | male | S2 | a | `v_fierce_bandit` | 老子 | `sect_xuanying`, `bounty_r` |
| 09 | `bty_r_pojun` | righteous | 铁面枭 · 邪道护法 | male | S2 | a | `v_fierce_bandit` | 本护法 | `group_liuling`, `bounty_r` |
| 10 | `bty_r_liuxia` | righteous | 血煞姬 · 叛逃邪婢 | female | S2 | a | `v_venom_sinister` | 本姑娘 | `sect_huajian`, `bounty_r` |
| 11 | `bty_r_liangyi` | righteous | 阴风道 · 叛教妖道 | male | S3 | c | `v_shadow_assassin` | 贫道 | `sect_xuanzhen`, `bounty_r` |
| 12 | `bty_r_jinglan` | righteous | 鬼影煞 · 惊澜逃凶 | male | S2 | c | `v_shadow_assassin` | 某 | `group_liuling`, `bounty_r` |
| 13 | `bty_e_changquan` | evil | 铁衣捕头 · 郡府缉捕 | male | S2 | p | `v_bold_hero` | 本官 | `yamen`, `bounty_e` |
| 14 | `bty_e_qingshuang` | evil | 金刀护院 · 世家武师 | male | S2 | p | `v_bold_hero` | 某家 | `sect_xuanzhen`, `bounty_e` |
| 15 | `bty_e_chuxue` | evil | 清风剑卫 · 名宿门徒 | male | S2 | a | `v_jianghu_ranger` | 在下 | `sect_lingxue`, `bounty_e` |
| 16 | `bty_e_wuding` | evil | 巡风暗探 · 官府密探 | male | S2 | c | `v_jianghu_ranger` | 在下 | `yamen`, `bounty_e` |
| 17 | `bty_e_pozhen` | evil | 赤胆校尉 · 巡城武官 | male | S2 | p | `v_bold_hero` | 本官 | `yamen`, `bounty_e` |
| 18 | `bty_e_shuofeng` | evil | 寒霜剑姬 · 凌雪巡使 | female | S2 | p | `v_frost_blade` | 我 | `sect_lingxue`, `bounty_e` |
| 19 | `bty_e_liangyi` | evil | 义盟游侠 · 正道巡察 | male | S2 | p | `v_jianghu_ranger` | 在下 | `sect_xuanzhen`, `bounty_e` |
| 20 | `bty_e_kaishan` | evil | 镇关刀客 · 北境豪杰 | male | S2 | p | `v_bold_hero` | 某家 | `sect_bagua`, `bounty_e` |
| 21 | `bty_e_jifeng` | evil | 镇岳镖师 · 名门总镖 | male | S2 | p | `v_bold_hero` | 某家 | `sect_chilian`, `bounty_e` |
| 22 | `bty_e_liuxia` | evil | 梅影女侠 · 栖霞游侠 | female | S2 | p | `v_heroine_swift` | 我 | `sect_huajian`, `bounty_e` |
| 23 | `bty_e_liangyi_f` | evil | 松鹤义士 · 护道名宿 | male | S3 | c | `v_grandmaster` | 老夫 | `sect_xuanzhen`, `bounty_e` |
| 24 | `bty_e_dingyue` | evil | 青莲长老 · 南疆义首 | male | S3 | c | `v_grandmaster` | 老夫 | `sect_bagua`, `bounty_e` |
| FB1 | `bty_default_r` | righteous | 悍匪（无池兜底） | male | S2 | a | `v_fierce_bandit` | 老子 | `bounty_r` |
| FB2 | `bty_default_e` | evil | 游侠（无池兜底） | male | S2 | p | `v_jianghu_ranger` | 在下 | `bounty_e` |

> **创作守卫注记（`UX-P2-02`）**：`bty_r_zhemei`（采花贼）专属规则必须加 `gender` 与 `age` 守卫（绝不对男/`隐` 或 `elder` 玩家说轻佻调戏词，恪守传统武侠尺度）。

---

## Table C：社会关系图谱边表（4 圈自动推导 + 12 条显式边）与 10 处闲言枢纽

### C.1 零冗余自动推导边规则（引擎启动预索引，0 手写边）

| 边类 | 自动推导规则 | 传播跳数与默认识面态 |
| :--- | :--- | :--- |
| `E1_MASTER_CHAIN` | 同一 `sect_id !== 'sect_none'` 的门派成员（含同区山门守门/叛徒归组） | 1 跳全派可达；同门/师徒为 `face_known`，外客为 `name_heard` |
| `E2_SECT_PACT` | 6 位门派掌门（`is_boss && sect_id !== 'sect_none'`）互为完全团 | 1 跳互认战绩与古碑进度 |
| `E3_TOWN_CIRCLE` | `region_id === 'anping_town' && alignment !== 'evil'`（14 名安平熟人） | 全镇邻里默认 `face_known`；`柳三娘/陈捕头/周教头` 为信息锚点 |
| `E4_FACTION_CHAIN` | `group_liuling`（6 寨 + 北郊 2 匪）↔ `escort`（4 劫匪）↔ `bounty_pool`（按 `gossip_tie` 归口） | 1~2 跳闻风，天然 `name_heard` 支撑扮猪吃虎 |
| `E7_GLOBAL_LEGEND` | `scope === 'jianghu'` 的全图事迹对所有 `it >= min_it` 非异兽 NPC 广播 | 熟人敬服，陌生人闻名未识面 |

### C.2 全图仅需显式维护的 12 条跨圈/同源边（零冒号 ID）

| # | 边类型 | 节点 A（`npc_id`） | 方向 | 节点 B（`npc_id` / 群组） | 原版对白依据与联动效果 |
|---:|---|---|:-:|---|---|
| 01 | `E6_ALIAS_OF` | `npc_anping_mingxin` | ↔ | `npc_p3_guixu_mingxin` | 明心双身：归墟通关后回安平西街揭面呼应 |
| 02 | `E6_ALIAS_OF` | `npc_anping_mysterious_guest` | ↔ | `npc_p3_guixu_shadow` | 黑衣双身：归墟通关后回悦来客栈揭面相视 |
| 03 | `E5_LORE_TIE` | `npc_anping_tie_laohan` | → | `npc_p3_jianlu_feng_bailian` | 铁老汉引路剑炉：携百炼神兵返铁铺大惊称赞 |
| 04 | `E5_LORE_TIE` | `npc_p3_jianlu_shen_qingshuang` | ↔ | `npc_p3_jianlu_feng_bailian` | 剑炉夫妻档：四兵试炼与极品神兵互通 |
| 05 | `E5_LORE_TIE` | `npc_p2_shen_shaoyou` | ↔ | `npc_anping_liu_sanniang` | 商旅与悦来客栈风声主干（桂花米糕暗线） |
| 06 | `E5_LORE_TIE` | `npc_p2_shen_shaoyou` | ↔ | `npc_p3_jianlu_feng_bailian` | 玄铁重镖往来，互通铸兵与商道平安 |
| 07 | `E5_LORE_TIE` | `npc_anping_gu_xiansheng` | ↔ | `npc_p3_huajian_qingmo` | 紫毫毛笔文墨暗线 |
| 08 | `E5_LORE_TIE` | `npc_p3_huajian_sang_feihong` | ↔ | `npc_p3_chilian_yishi` | 紫竹玉笛江湖之交 |
| 09 | `E5_LORE_TIE` | `npc_p3_xuanying_lu_xiaopang` | ↔ | `npc_anping_liu_sanniang` | 悦来客栈热肉包暗线 |
| 10 | `E5_LORE_TIE` | `npc_anping_chen_butou` | ↔ | `npc_p2_yan_jiuzhen` | 正邪双榜发榜人镜像知闻 |
| 11 | `E5_LORE_TIE` | `npc_anping_chen_butou` | → | `group_liuling` | 县衙发密图剿六岭，平寨立报安平 |
| 12 | `E5_LORE_TIE` | `npc_anping_wang_apo` | ↔ | `npc_wu_instructor` | 安平小院与武馆照拂故乡温度锚点 |

### C.3 全图 10 处江湖闲言枢纽节点（100% 实盘核实 `node_id`）

| # | `node_id` | 场景名 | 所属区域 | 缺省市井/门人说话称呼 `sp` | 优先开口在场具名 NPC |
|---:|---|---|---|---|---|
| 01 | `anping_inn` | 悦来客栈 | `anping_town` | 茶客 | `柳三娘` / `楚寒江` / `黑衣神秘客` |
| 02 | `anping_market` | 青石集市 | `anping_town` | 镇民 | `孙二屠夫` / `张裁缝` / `钱掌柜` |
| 03 | `central_crossroads` | 中原驿道 | `central_roads` | 过路镖师 | `沈少游` / `阎九针` |
| 04 | `yuntai_courtyard` | 玄真前庭 | `yuntai_mountain` | 玄真门人 | `松风道人` / `鹤亭道人` |
| 05 | `zhenyuan_yard` | 镇远演武场 | `zhenyuan_fort` | 堡中弟子 | `铁震岳` / `韩千刃` |
| 06 | `hanmei_pass` | 寒玉山门 | `hanmei_peak` | 巡山剑徒 | `看山弟子` |
| 07 | `huajian_path` | 栖霞山径 | `huajian_peak` | 花间女官 | `侍墨清墨` / `梅婆婆` |
| 08 | `chilian_square` | 赤莲广场 | `chilian_mountain` | 赤莲教众 | `方执事` / `赤莲堂主` |
| 09 | `xuanying_ferry` | 海雾渡口 | `xuanying_island` | 渡口水手 | `陆小胖` |
| 10 | `jianlu_gate` | 剑炉谷口 | `jianlu_valley` | 试剑过客 | `沈青霜` |

---

## Table D：20 项江湖事迹位图（`bits 0..19`，零冒号范围词）与 6 项小事迹一跳回响

### D.1 20 项核心江湖事迹表（`bits 0..15` 0 成本派生 + `bits 16..19` 存 `vars['jh_d']`）

| Bit (`ld=bit+1`) | 事迹 ID | 来源 | 100% 实盘判定真源 | 传播范围 `scope`（无冒号） | 最低 `it` | `pri` | 战中顿悟指纹 |
|---:|---|---|---|---|---:|---:|---|
| `0` (`1`) | `d_guixu_clear` | 派生 | `(completedEndings?.length ?? 0) >= 1`（按三结局细分） | `jianghu`, `alias` | 1 | 20 | `r>=47` 或高阶绝招 |
| `1` (`2`) | `d_beat_xuanwei` | 派生 | `ov['npc_p2_yuntai_xuanwei']?.defeatedCount >= 1 \|\| flags.flag_p3_stele_xuanzhen_claimed` | `sect_xuanzhen`, `pact`, `town`, `bty_xuanzhen` | 1 | 16 | 绝招 `unlock>=60` |
| `2` (`3`) | `d_beat_yanzidian` | 派生 | `ov['npc_p2_bagua_yan_zidian']?.defeatedCount >= 1 \|\| flags.flag_p3_stele_bagua_claimed` | `sect_bagua`, `pact`, `town`, `bty_bagua` | 1 | 16 | 绝招 `unlock>=60` |
| `3` (`4`) | `d_beat_baichenshuang` | 派生 | `ov['npc_p2_lingxue_bai_chenshuang']?.defeatedCount >= 1 \|\| flags.flag_p3_stele_lingxue_claimed` | `sect_lingxue`, `pact`, `town`, `bty_lingxue` | 1 | 16 | 绝招 `unlock>=60` |
| `4` (`5`) | `d_beat_liqingyi` | 派生 | `ov['npc_p3_huajian_li_qingyi']?.defeatedCount >= 1 \|\| flags.flag_p3_stele_huajian_claimed` | `sect_huajian`, `pact`, `town`, `bty_huajian` | 1 | 16 | 绝招 `unlock>=60` |
| `5` (`6`) | `d_beat_yucanglan` | 派生 | `ov['npc_p3_chilian_yu_canglan']?.defeatedCount >= 1 \|\| flags.flag_p3_stele_chilian_claimed` | `sect_chilian`, `pact`, `town`, `bty_chilian` | 1 | 16 | 绝招 `unlock>=60` |
| `6` (`7`) | `d_beat_xiewuying` | 派生 | `ov['npc_p3_xuanying_xie_wuying']?.defeatedCount >= 1 \|\| flags.flag_p3_stele_xuanying_claimed` | `sect_xuanying`, `pact`, `town`, `bty_xuanying` | 1 | 16 | 绝招 `unlock>=60` |
| `7` (`8`) | `d_six_steles` | 派生 | `keyCollectibles` 含全 6 块 `key_p3_stele_*` | `pact`, `alias`, `hubs` | 2 | 18 | 归墟前夕压迫感 |
| `8` (`9`) | `d_liuling_cleared` | 派生 | `ov['npc_p3_liuling_heifeng_chief']?.defeatedCount >= 1 \|\| killed` | `group_liuling`, `town`, `escort`, `bounty_r`, `sect_bagua`, `sect_lingxue` | 1 | 17 | `S1/S2` 或神兵 |
| `9` (`10`) | `d_liuling_progress` | 派生 | `!(bit 8)` 且前五寨至少 1 寨主 `defeatedCount>=1 \|\| killed` | `group_liuling`, `yamen` | 1 | 11 | 下游寨主顿悟 |
| `10` (`11`) | `d_forged_weapon` | 派生 | `player.customWeapon != null`（`atk>=110` 标极品） | `jianlu`, `smithy`, `pact`, `weapon_foes` | 1 | 14 | 佩自铸神兵破势 |
| `11` (`12`) | `d_sect_grad` | 派生 | `flags.flag_grad_cur === true` 或任意静态师父 `m & (1<<14)` | `cur_sect`, `town` | 1 | 12 | 跨派绝招印证 |
| `12` (`13`) | `d_bounty_righteous` | 派生 | `vars.bounties_righteous >= 10 \|\| (activeBounty?.track==='righteous' && vars.bounty_streak >= 4)` | `yamen`, `hubs`, `bounty_r` | 1 | 13 | 正道悬赏连缉 |
| `13` (`14`) | `d_bounty_evil` | 派生 | `vars.bounties_evil >= 10 \|\| (activeBounty?.track==='evil' && vars.bounty_streak >= 4)` | `yan_jiuzhen`, `hubs`, `bounty_e` | 1 | 13 | 邪道暗榜连杀 |
| `14` (`15`) | `d_morals_hero` | 派生 | `morals >= 200 \|\| (morals >= 160 && killedCount === 0)` | `jianghu` | 1 | 10 | 侠义威名 |
| `15` (`16`) | `d_morals_evil` | 派生 | `morals < 60 \|\| (morals < 100 && killedCount >= 8)` | `jianghu` | 1 | 15 | 魔威震慑 |
| `16` (`17`) | `d_oneshot_elite` | `vars.jh_d` | 1 合击败 `npcRealm >= 15` 强敌时置位 | `local`, `hubs` | 2 | 14 | 一合秒杀传闻 |
| `17` (`18`) | `d_unarmed_vs_armed` | `vars.jh_d` | `!derivePlayerStats().hasWeapon && Boolean(npc.combat_stats.equipped_weapon_id)` 胜 `npcRealm >= 15` 敌时置位 | `local`, `hubs` | 2 | 13 | 空手卸刃破势 |
| `18` (`19`) | `d_spared_boss` | `vars.jh_d` | 决斗击败并饶过 `group_liuling` 寨主或 `npcRealm >= 25` 可杀敌时置位 | `group_liuling`, `town` | 1 | 12 | 仁侠气度 |
| `19` (`20`) | `d_escort_master` | `vars.jh_d` | 击败 `npc_p3_escort_bandit_4`（老档回退查 `defeatedCount>=1`） | `central_roads`, `escort`, `anping_inn` | 1 | 14 | 镖路威名顿悟 |

### D.2 6 项既有旗标小事迹一跳回响（`0 B` 存档增量，直接读 `state.flags`）

1. `flag_anping_bounty_ruffian_done` / `flag_anping_bounty_heifeng_done` -> `柳三娘 / 王阿婆 / 周教头`
2. `flag_anping_q1_robe` / `flag_anping_q2_blade` -> `顾先生 / 孙二屠夫 / 柳三娘`
3. `flag_p2_q4_chenbo_done` -> `铁震岳 / 韩千刃 / 严紫电`（外客获镇远堡敬重）
4. `flag_p2_q6_verified` -> `看山弟子 / 凌霜教习 / 白沉霜`（寒梅玉简惊叹）
5. `flag_p3_q8_done` / `flag_p3_q10_whip_done` -> `顾先生 / 南疆义士 / 梅婆婆`
6. `flag_p3_q9_done` -> `柳三娘 / 沉渊`（陆小胖肉包暗线）

---

## Table E：12+1 声线、二维 `{addr}` 称谓表、19+3 渠道码与 22 名宿声线锚卡

### E.1 12+1 声线汇总表（`UX-P0-03 / UX-P0-05` 修订版）

| `voice_id` | 风格定位 | 默认 `tone` | 默认 `{self}` | 静态 NPC | 悬赏 | 允许 `poses` `mood` 键（每项 `3~5` 字，禁兵器名） |
|---|---|---|---:|---:|---:|---|
| `v_grandmaster` | 宗师沉稳 | `formal` | 老夫 | 6 | 2 | `calm, fierce, respect, bow` |
| `v_frost_blade` | 冰霜清冷 | `formal` | 我 | 6 | 2 | `calm, fierce, shock, respect` |
| `v_bold_hero` | 豪迈悍直 | `peer` | 某家 | 10 | 5 | `calm, fierce, shock, bow, cocky, aghast` |
| `v_zen_monk` | 禅门慈悲 | **`monk`** | 老衲 | 2 | 0 | `calm, respect, bow` |
| `v_heroine_swift` | 女侠飒爽 | `peer` | 我 | 2 | 1 | `calm, fierce, shock, bow, cocky, aghast` |
| `v_jianghu_ranger` | 江湖游侠 | `peer` | 在下 | 4 | 3 | `calm, wary, shock, bow, cocky, aghast` |
| `v_scholar_gentle` | 儒雅温良 | `formal` | 在下 | 9 | 0 | `calm, respect, wary, shock, bow` |
| `v_artisan_steady` | 守拙匠师 | `peer` | 老夫 | 2 | 0 | `calm, respect, bow` |
| `v_market_shrewd` | 市井滑徒 | `rough` | 咱 | 0 | 2 | `cocky, wary, aghast, dread` |
| `v_shadow_assassin` | 诡谲刺客 | `sinister` | 某 | 4 | 2 | `wary, fierce, shock` |
| `v_venom_sinister` | 阴鸷毒辣 | `sinister` | 某 | 5 | 2 | `cocky, fierce, aghast, dread` |
| `v_fierce_bandit` | 狂傲悍匪 | `rough` | 老子 | 12 | 5 | `cocky, fierce, aghast, dread` |
| `v_beast` | 异兽无言 | `none` | （禁） | 1 | 0 | `narration: true`（0 引号、0 `poses`） |

> **计数核实**：静态 NPC `6+6+10+2+2+4+9+2+0+4+5+12+1 = 63`；悬赏 `2+2+5+0+1+3+0+0+2+2+2+5+0 = 24`。良民 `钱掌柜`/`柳三娘` 已并入 `v_scholar_gentle` 且受 L1 `R9_CIVILIAN_DUEL` 全阶段隔离，`陆小胖` 并入 `v_jianghu_ranger`，`v_market_shrewd` 仅保留给 2 名滑头悬赏犯（`独行鼠`/`采花贼`），彻底杜绝良民/少年与采花贼串味。

### E.2 二维极性锁定 `{addr}` 称谓解析总表（`9 极性 × 3 性别 [男 m / 女 f / 隐 u] × 4 外貌龄`）

硬语法律：含 `{addr}` 句干严禁硬写年龄/性别词且禁前接 `你这/小/老/臭/好个` 修饰；`gender === 'u'` 100% 锁中性词；`S3/S4` 面对 `elder` 且非 `awe`（`gap ∉ {crush, strong_p}`）自动切用 `senior` 极性。

| `tone` 极性 | 性别 | `youth` (`apparentAge <= 28`) | `adult` (`29..49`) | `elder` (`>= 50`) | `ageless`（真驻颜高眼力识破） |
|---|---|---:|---:|---:|---:|
| `formal`（武侠通用敬礼/良民） | `m / f / u` | 少侠 / 姑娘 / 小友 | 阁下 / 女侠 / 阁下 | 老前辈 / 老夫人 / 前辈 | 高人 / 高人 / 高人 |
| `senior`（`S3/S4` 对中老非压制态） | `m / f / u` | 少侠 / 姑娘 / 小友 | 阁下 / 女侠 / 阁下 | 老兄 / 阁下 / 阁下 | 阁下 / 阁下 / 阁下 |
| `taoist`（仅玄真观道门） | `m / f / u` | 小友 / 姑娘 / 居士 | 居士 / 女居士 / 居士 | 老居士 / 居士 / 道友 | 道友 / 道友 / 道友 |
| `monk`（仅禅门 `v_zen_monk`） | `m / f / u` | 小施主 / 女施主 / 施主 | 施主 / 女施主 / 施主 | 老施主 / 老施主 / 老施主 | 施主 / 施主 / 施主 |
| `peer`（豪侠/游侠/门徒） | `m / f / u` | 少侠 / 姑娘 / 朋友 | 兄台 / 女侠 / 阁下 | 老前辈 / 前辈 / 前辈 | 高手 / 高手 / 高人 |
| `rough`（悍匪/狂徒顺风） | `m / f / u` | 小崽子 / 小丫头 / 愣头青 | 汉子 / 婆娘 / 蠢货 | 老匹夫 / 老太婆 / 老东西 | 怪胎 / 妖女 / 狂徒 |
| `sinister`（阴鸷/刺客） | `m / f / u` | 小辈 / 小丫头 / 小辈 | 来客 / 阁下 / 来客 | 老匹夫 / 老妪 / 老东西 | 阁下 / 阁下 / 阁下 |
| `mentor`（现役师尊 `R4`） | `m / f / u` | 徒儿 / 徒儿 / 徒儿 | 徒儿 / 徒儿 / 徒儿 | 徒儿 / 徒儿 / 徒儿 | 徒儿 / 徒儿 / 徒儿 |
| `awe`（惊变/讨饶/碾压） | `m / f / u` | 大侠 / 女侠 / 高人 | 大侠 / 女侠 / 前辈 | 老前辈 / 老夫人 / 老前辈 | 前辈 / 前辈 / 前辈 |

### E.3 19 战内阶段码 + 3 战外渠道码冻结表

- **战内 19 阶段码（`BanterStage`）**：
  - 开战：`os`（切磋开战）、`od`（决斗开战）
  - 战中：`ma`（敌放绝招，唯一允许 `『{skill}』`）、`ms_shock`（Act 2 惊变破功 / `fame_epiphany` 顿悟大名）、`mh`（敌受重创，`b0`）、`mc`（敌垂危 `<=20%`，`b1`）、`mp`（我方垂危，`b2`）、`mr`（绝境反扑，`b3`）、`ms`（久战胶着，`round>=6 && spokenCount===0`）
  - 战后与抉择：`esw`（切磋胜）、`esl`（切磋负）、`esf`（切磋止招）、`edp`（决斗生死抉择求饶）、`edw`（决斗胜退走/溃逃）、`eds`（决斗饶命）、`edk`（决斗斩杀遗言）、`edm`（决斗败正道留手）、`edf`（撤退/脱身反应）、`edrw`（久战平手）
- **战外 3 渠道码（`SocialChannel`）**：`room_ambient`（进房 `room_header.quote`，`<=22` 字）、`talk_open`（交谈 `start` 动态首句 `TextBlock.quote`，支持 4 处 `replaceOpeningLine`）、`look_suffix`（人物抽屉 `lookAttitude`，`8~14` 字行内 `--ink2` 轻提亮）。

### E.4 22 名宿跨组声线锚卡（Squad S 战外 & Squad B/C/D 战内共守铁律）

| # | 名宿 | 固定自称 | 气质与口癖关键词 | 绝对禁区 | 战内归组 |
|---:|---|---|---|---|---|
| #01 | 明心禅师·安平 | 老衲 | 阿弥陀佛、禅理因果、温和点化 | 禁俗世粗话、禁称道友 | Squad B |
| #02 | 周教头 | 周某 | 务实宽厚、桩功根基、启蒙师长亲和 | 禁江湖黑话、禁冒称六派师尊 | Squad C |
| #03 | 孙二屠夫 | 咱 | 嗓门洪亮、直爽爱笑、市井练拳爽快 | 禁文绉绉书卷气、禁杀气腾腾 | Squad C |
| #04 | 黑衣神秘客 | 我 | 低沉简短、斗笠藏锋、审视潜质 | 禁废话寒暄、禁未通关先直呼归墟真身 | Squad B |
| #05 | 陈捕头 | 本捕头 | 刚直铁面、官府缉凶、嫉恶如仇 | 禁绿林黑话、禁轻慢良民 | Squad C |
| #06 | 疤面恶徒 | 爷爷(顺)/小的(惊) | 街头恶霸、虚张声势、惊破胆秒怂 | 禁文雅评剑、惊变后禁嘴硬 | Squad D |
| #07 | 楚寒江 | 老夫 | 沧海沉雄、返璞归真、重八门基本功 | 禁傲慢轻敌、禁门派狭隘 | Squad B |
| #08 | 沈少游 | 沈某 | 摇扇精明、商路行商、爱聊风声米糕 | 禁蛮横匪气、禁失商贾礼数 | Squad C |
| #09 | 阎九针 | 阎某 | 阴冷药理、银针试脉、笑里藏刀 | 禁豪侠直爽、禁正道说教 | Squad D |
| #10 | 玄微真人 | 贫道 | 云台两仪、以柔克刚、仙风道骨不涉修仙 | 禁粗鲁急躁、禁仙侠法宝词 | Squad B |
| #11 | 严紫电 | 严某 | 雷霆豪迈、镇远重刀八方掌、护短痛快 | 禁阴阳怪气、禁收女徒语境 | Squad C |
| #12 | 白沉霜 | 我 | 寒梅冰雪、清冷惜字、直指剑理破绽 | 禁热情啰嗦、禁喊道友 | Squad B |
| #13 | 守碑雪豹 | （禁） | 纯第三人称野性体态、低吼刨雪扑击 | **绝对 0 引号、0 第一人称、0 人话** | Squad D |
| #14 | 李清漪 | 本阁 | 栖霞清雅、诗剑风骨、外柔内刚 | 禁市井粗口、禁喊道友、禁收男徒语境 | Squad B |
| #15 | 余沧澜 | 余某 | 气血如炉、五指山重杖、慷慨豪烈 | 禁阴森诡谲、禁扭捏作态 | Squad C |
| #16 | 谢无影 | 本座 | 孤岛暗潮、冷峻唯强、断潮快刀短促 | 禁正道虚礼、禁啰嗦说教 | Squad D |
| #17 | 沈青霜 | 我 | 试剑清朗、通晓四兵理路、重剑心 | 禁粗鄙轻浮、禁脱离兵刃评语 | Squad B |
| #18 | 风百炼 | 老夫 | 地火淬坯、匠师浑厚、以铸兵喻武道 | 禁酸腐文气、禁忽视自铸神兵 | Squad B |
| #19 | 霜狼毒手 | 本寨主 | 幽冷毒辣、血爪毒雾、阴狠忌惮 | 禁正道客套、惊变后禁嘴硬 | Squad D |
| #20 | 黑风总舵主 | 本舵主 | 绿林枭雄、豪悍霸气、认强敌死战不屈 | 禁街头混混秒跪求饶 | Squad D |
| #21 | 黑衣剑尊 | 我 | 归墟剑意、凛冽孤绝、按道德验侠道/心影 | 禁世俗寒暄、禁降智轻敌 | Squad B |
| #22 | 明心禅师·归墟 | 老衲 | 金刚渡劫、悲悯威严、止魔劫破执念 | 禁世俗骂街、禁偏离禅门 | Squad B |

---

## Table F：Wave 2 五组写手独占 6 份 YAML 分片与创作配额表

全部 6 份 YAML 置于 `content/packs/pack3_jianghu_finale/` 下，物理隔离零冲突；规则优先级强制分层（Squad A `pri: -1` 兜底，Squad B/C/D `pri: 0` 按独占 `voice` 认领）。

| 写手组 | 独占 YAML 文件（6 份） | 归属合并池与顶层键 | 核心交付内容与规则权属 | 最低句量 |
|---|---|---|---|---:|
| **Squad S**（图谱与战外组） | `social_graph.yaml` + `social_out_of_combat.yaml` | `jianghu_social` (`nodes/ties/deeds/hubs` + `social_lines/minor_echoes`) | 63 节点含 `ref_title`、12 边、20 事迹、10 枢纽、进房闲言 + 交谈首句（含 4 处 `replaceOpeningLine`）+ `look_suffix` 6 态（8~14 字）+ 6 小事迹回响 | `~340` 句 + 全图谱 |
| **Squad A**（骨架与兜底规则组） | `banter_core.yaml` | `combat_banter` (`meta/addr_table/settlements/rules`) | 87+2 `meta`、`addr_table`（9 极性）、结算多变体（`sw` 保双锚点、`dr/dw` 保原主句）、**`pri: -1` 兜底公共四幕/5 类 `LEAP_*`/`fame_epiphany`** | `~250` 句 + 骨架表 |
| **Squad B**（名门正道与儒雅组） | `banter_voices_orthodox.yaml` | `combat_banter` (`voices/overrides/rules`) | 5 声线（`v_grandmaster / v_frost_blade / v_zen_monk / v_scholar_gentle / v_artisan_steady`）+ 10 名宿（`#01,#04,#07,#10,#12,#14,#17,#18,#21,#22`）+ 本组声线 **`pri: 0`** 四幕/跃迁/师徒/道德规则 | `~270` 句 |
| **Squad C**（豪侠江湖与市井组） | `banter_voices_jianghu.yaml` | `combat_banter` (`voices/overrides/rules`) | 4 声线（`v_bold_hero / v_heroine_swift / v_jianghu_ranger / v_market_shrewd`）+ 6 名宿（`#02,#03,#05,#08,#11,#15`）+ 本组声线 **`pri: 0`** 四幕/跃迁/八卦赤莲师徒 + **8 良民全阶段 `R9_CIVILIAN_DUEL` 规则** | `~250` 句 |
| **Squad D**（反派黑道与异兽组） | `banter_voices_villain.yaml` | `combat_banter` (`voices/overrides/rules`) | 3 反派声线（`v_fierce_bandit / v_venom_sinister / v_shadow_assassin`）+ `v_beast`（`#13 守碑雪豹`）+ **5 枭雄名宿（`#06,#09,#16,#19,#20`）**+ 本组声线 **`pri: 0`** 四幕/跃迁/24 悬赏 5 环/4 护镖/斩杀遗言（含 `bty_r_zhemei` 性别年龄守卫） | `~270` 句 |

---

## Table G：Wave 0 前置瘦身目标清单与 Day-1 禁区核验表（实盘可读兜底校准版）

### G.1 授权下沉清单（目标实测压至 `code_gzip9 <= 180,800 B`，已彻底移除 `L-B3`）

| 档位 | 目标源码文件与实盘安全范围 | 预计下沉条数 | 带 4~5 字可读中文兜底实测降幅（`gzip-9`） | 下沉落点与要求 |
|---|---|---:|---:|---|
| **Tier S1（全量必做）** | 12 引擎文件实盘安全未测静态中文长句（已剔除 13 条单测断言串） | `135` 条 | **`-1,637 B`**（`181,927 B`） | 顺序追加 `anping_town/patches.yaml` `world_copy.x[138..272]`，全带可读短中文 `fb` |
| **Tier S2（主力必做，75~85%）** | 引擎 12 文件安全带参 `{0}/{1}` 模板串，含 `stats.ts:L678-686` **仅 `duelWarning`（兜底必含 `'生死决斗'` 且保留 `can_spar===false` 分支，严禁碰 `detailHint`）** | `~65 ~ 75` 条 | 叠加 S1 累计 **`~-2,650 ~ -2,850 B`**（`~180,714 ~ 180,914 B`） | 追加至 `world_copy.x[273..~347]`，经既有 `wcExt(reg, idx, fb, ...args)` 插值 |
| **Tier S3（按需补齐与应急垫）** | 前端 UI/Store 安全未测长句（`gameStore.ts` / `PureTextOverlaySheet.tsx` / `ContextQuickTextRow.tsx`，经全仓单测排除） | Wave 0 按需 `10~20` 条（余作应急垫） | 补齐 **`-250 ~ -500 B`** 稳压 **`<= 180,800 B`** | 同经 `world_copy.x` 读取并自带可读短中文 `fb` |

### G.2 绝对禁区与 Day-1 回归清单

1. **严禁改动**：`packages/engine/src/save.ts`、`vite.config.ts`、`scripts/check-pwa-artifacts.mjs`、**`apps/mobile-web/src/ui/TextBlockView.tsx:L132-L140`（`L-B3` 剩余回退链受 `v110-ui-stability:L401-417` 与 `v116-guidance:L75-102` 锁死）**、**`stats.ts` `detailHint`**、`anping-demo.bundle.json`、以及全仓单测断言白名单串（含 `cultivation.ts:L34`、`combat.ts:L471,473,854,1334,2431,2433`、`queries.ts:L825,929,1758`、`forge.ts:L211`、`stats.ts:L680`、`切磋点到为止`、`如常复原`、`FORGE_TRIAL_HINT` 等）。
2. **Day-1 强制检查项**：
   - 正则扫描所有 **新增下标 `idx >= 138`** 的 `wcExt(reg, idx, fb, ...)` 调用：`fb` 不含汉字、或为 `''`/`""`/`'!'`/裸 `'{0}'`/`'{1}'` 的数量 **`=== 0`**（不误伤 `idx < 138` 既有 7 处合法调用）；
   - 真实 `pnpm build:pwa && node scripts/check-pwa-artifacts.mjs` 实测 `code_gzip9 <= 180,800 B`；
   - `cli-runner --bundle demo` 端到端烟雾输出无空串/感叹号兜底残留；
   - 全仓 63 份单测 0 修改全绿 + `anping-demo.bundle.json` SHA-256 `0 diff`。

---

## Table H：仓内自包含引擎契约总表（`BanterCtx` / `when` 枚举 + `Red-01..15` & `G01..10`）

> 本表使仓内 `docs/plans/v1.2.0/` 100% 自包含，Wave 1 引擎/机检与 Wave 2 五组写手无需翻找任何外部 `scratch/` 调研稿即可零歧义对照开发。

### H.1 `BanterCtx` 与 `rules[].when` 全 16 项谓词冻结枚举表

| 谓词键 | 权重 | 合法精确值域（单值或同类型数组，严格合取匹配） |
|---|---:|---|
| `npc` | `+16` | Table A `npc_*` 或 Table B `bty_*` |
| `relEvent` | `+13` | `'ally_defeated' \| 'ally_killed' \| 'rival_beaten' \| 'master_beaten'` |
| `rel` | `+10` | 10 级严格互斥优先级栈（P0->P9）：`'R0_BEAST' > 'R1_BOUNTY_RIGHTEOUS' \| 'R1_BOUNTY_EVIL' > 'R2_ESCORT_BANDIT' > 'R3_GUIXU_FINALE' > 'R4_ACTIVE_TEACHER_GRAD' \| 'R4_ACTIVE_TEACHER' > 'R5_FORMER_MASTER' > 'R6_SAME_SECT_SENIOR' \| 'R6_SAME_SECT_PEER' > 'R7_TOWN_MENTOR' > 'R8_MORALS_CLASH' > 'R9_CIVILIAN_DUEL' \| 'R9_GUEST'` |
| `leap` | `+10` | `'none' \| 'LEAP_REALM_TOP' \| 'LEAP_ROLE_FLIP' \| 'LEAP_REALM_BAND' \| 'LEAP_CUSTOM_WEAPON' \| 'LEAP_CROSS_SECT'` |
| `percept` | `+9` | `'beast_instinct' \| 'know_disciple' \| 'recognize_victor' \| 'civilian_alarm' \| 'see_through_ageless' \| 'sense_unfathomable' \| 'accurate_gauge' \| 'sense_unease' \| 'underestimate_youth' \| 'underestimate_elder' \| 'underestimate_plain'` |
| `shocked` | `+8` | `0 \| 1` |
| `gap` | `+7` | `'crush'` (`realmGap<=-10 \|\| powerRatio<=0.05`) / `'strong_p'` (`-9..-4`) / `'peer'` (`-3..+3`) / `'strong_e'` (`+4..+11`) / `'overwhelm'` (`>=+12 \|\| powerRatio>=50`) |
| `deed` | `+6` | Table D.1 20 项事迹 ID（`d_guixu_clear .. d_escort_master`） |
| `age` | `+6` | `'youth'` (`apparentAge<=28 && !isVisuallyAgeless`) / `'adult'` (`29..49 && !isVisuallyAgeless`) / `'elder'` (`>=50`) / `'ageless'` (`isVisuallyAgeless === true`) |
| `morals` | `+5` | `'hero'` (`>=160`) / `'good'` (`128..159`) / `'grey'` (`100..127`) / `'evil'` (`<100`) |
| `voice` | `+4` | Table E.1 13 个 `voice_id`（`v_grandmaster .. v_beast`） |
| `rematch` | `+3` | `0` (`defeatedCount===0`) / `1` (`1..2`) / `2` (`>=3`) |
| `unarmed` | `+3` | `true \| false`（玩家未持兵且敌持兵） |
| `gender` | `+2` | `'m' \| 'f' \| 'u'`（对应 `0 / 1 / 2`） |
| `mode` | `+2` | `'spar' \| 'duel'` |
| `pri` | `±offset` | 整数微调（默认 `0`；Squad A 兜底公共规则强制 `-1`） |

### H.2 `Red-01 .. Red-15` 与 `G01 .. G10` 离线机检零容忍红线总表

| 红线编号 | 对应机检项 | 强制防违和约束与机检断言（违规 `=== 0`） |
|---|---|---|
| **`Red-01`** | `G02` | **异兽禁人话**：`npc_p2_lingxue_leopard` 战内外全部输出禁含 `「」` 引号及 `我/某/老夫/少侠/你/施主` |
| **`Red-02A`** | `G05a` | **Act 1 误判外貌与性别一致**：`underestimate_youth` 仅 `apparentAge<=28`、`underestimate_elder` 仅 `>=50`、`underestimate_plain` 仅 `29..49`；`gender==='u'` 禁一切男女专称 |
| **`Red-02B`** | `G05b` | **Act 2/3 惊变与落败禁嘴硬**：`shocked===1` 或敌方战败（`esw/edp/edw/eds/edk`）绝对禁用 `乳臭未干/小崽子/不经打/三脚猫/嫩雏儿/小白脸/老骨头/送上门/领死/爷爷/老子` |
| **`Red-02C`** | `G05c` | **Act 4 复战禁失忆**：静态 NPC `defeatedCount>=1`（非护镖）禁回落 `underestimate_*`，开战禁用 `哪来的/初见/无名小卒/不知天高地厚/小白脸/毛头小子/老骨头` |
| **`Red-02D`** | `G05a` | **高眼界与谨慎不降智**：`S4` 11 宗师、归墟双 Boss、花间驻颜师、`cautious` 角色产出 `underestimate_*` 次数 `=== 0`；宗师败北绝不发抖求饶 |
| **`Red-03`** | `G04` | **中年禁喊嫩娃**：`adult` / `elder` 禁用 `小娃娃/小毛孩/乳臭未干/少年/雏儿/小丫头` |
| **`Red-04`** | `G04` | **白发显老与年轻宗师防错龄**：`apparentAge>=50`（含 `78岁 r=18 = 51岁`）禁喊 `少侠/姑娘/小子/年轻人/后生`；`age=20, r=49`（`ageDelta=0`）禁触发 `see_through_ageless` 或喊 `百年老怪/驻颜老前辈` |
| **`Red-05`** | `G04` | **尊称与辈分对称**：`S3/S4` 对 `elder` 菜鸟不喊 `老前辈`；非道门角色（王阿婆/白沉霜/李清漪等）不喊 `道友`；`v_zen_monk` 锁 `monk` 喊施主 |
| **`Red-06`** | `G03` | **三态性别锁**：`gender==='u'`（隐匿）严禁产出 `男/女/少侠/姑娘/女侠/兄台/丫头/汉子/婆娘/老丈/老夫人` 等带性别称谓 |
| **`Red-07`** | `G03` | **门规与假师徒锁**：八卦门 `gender_lock: male`、花间阁 `gender_lock: female`；非 `teacherId` 同门长辈严禁自称 `为师`；`{refNpc}` 对掌门须用 `ref_title` 禁直呼裸名 |
| **`Red-08`** | `G06` | **出师禁骂叛徒**：`R4_ACTIVE_TEACHER_GRAD` / `R5_FORMER_MASTER` 严禁含 `叛徒/叛师/欺师灭祖/逐出师门` |
| **`Red-09`** | `G06` | **8 良民护栏**：8 名城镇良民/商贩全阶段锁 `R9_CIVILIAN_DUEL`，禁飙武夫杀气词（`杀你/扒皮/看刀/买路银/小崽子/婆娘/蠢货`） |
| **`Red-10`** | `G01/07/08/09/10` | **空洞/槽位/字数/洁净室**：`0` 空洞、`0` 槽位残留、`0` `{addr}` 修饰前缀与双称谓叠词、`0` `{self}` 叠词、`0` `pose` 兵器词/叠词、`0` 双 `「」` 嵌套（`ma` 强制 `『{skill}』`）、战斗 `<=24` 字 / 闲言 `<=22` 字 / 尾缀 `8~14` 字、`0` 数字、`0` Emoji、`0` Cleanroom 禁词、`0` 连战撞句 |
| **`Red-11`** | Layer 4 | **跃迁再震惊不无中生有不复读**：初见（`seenRealm===63`）禁触发 `LEAP_*`；单场触发并全量同步观测位后，同态次战必退回 Stage 2 排面；`LEAP_CROSS_SECT` 必满足 `curSect !== npcSectCode` |
| **`Red-12`** | Layer 4 | **闻名未识面零剧透零串熟人**：仅 `seenRealm===63 && defeatedCount===0` 且盲区陌生人可触发；未达成事迹时 `fame_epiphany` 与传闻闲言触发数 `=== 0` |
| **`Red-13`** | Layer 3B | **切磋 vs 决斗语域零串台**：`spar` 禁用 `饶命/杀你/买路银/扒皮/留全尸/风紧扯呼`；`duel` 禁用 `让三招/班门弄斧/切磋指点/点到为止` |
| **`Red-14`** | Layer 3A/4 | **安全名号门控零病句零外文泄露**：注入 `Test_001` / `无名侠客` / `林清风` 三组测试：前两组 `0` ASCII/数字/`无名侠客`/`那位那位`/`初露锋芒`/`风华绝代`/`博古通玄`，第三组直呼 `林清风` |
| **`Red-15`** | Layer 4 | **战外节制与零破坏旧功能**：日常进房闲言静默率 `>= 80%`、`0` 挤占反馈槽；交谈 `choices` 列表与开启前 100% 全等；`selectDialogueTextFrame`/`selectSceneTextView`/`selectNpcTextSheet` 0 状态修改 |
