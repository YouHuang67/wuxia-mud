# v0.2.0 Wave 2（`20261229_v020_content_anping_town`）领域、数值与可玩性独立 CR 报告

- **审查员**：`cr-domain`（Gemini Neon XHigh，100% 业务源码与内容包只读）
- **审查对象**：`content/bundles.yaml`、`content/packs/anping_town/{maps,skills,items,npcs,dialogues}.yaml`、`packages/content-schema/dist/{anping-demo,wuxia-world}.bundle.json` 及新增双测试套件
- **对标契约**：`#403` / `#404` / `#405` / `#406` / `#411` / `#412` / `#423`（方案 B）
- **当前结论**：**Round 2 — `SIGN-OFF: PASS`（`P0=0, P1=0, P2=1` 备忘无阻断）**；Round 1 `V020-W2-D1-01`（及工程 `W2-E1-01/02`）全部经实码核验与真包动态探针复跑闭环。

---

## 一、独立复跑门禁与实测对抗探针结果

1. **自动化门禁独立复跑（WSL `Ubuntu-24.04`）**：
   - `git diff -- packages/content-schema/dist/anping-demo.bundle.json content/core/`：**0 字节改动**（`anping-demo` 冻结夹具比特级完整保留）。
   - `gzip -9 -c packages/content-schema/dist/wuxia-world.bundle.json | wc -c`：**`32,672 B`**（`31.91 KiB <= 60 KiB` 门禁，余量充裕）。
   - `pnpm content:lint`：**PASS**（`anping-demo` `nodes=3, npcs=2, skills=8, items=6`；`wuxia-world` `nodes=12, npcs=15, skills=13, items=28, dialogues=15`）。
   - `pnpm --filter @wuxia/content-schema --filter @wuxia/engine --filter @wuxia/cli-runner test`：**97/97 PASS**（`17 + 74 + 6`）。
   - `pnpm check:cleanroom`：**PASS**（103 files, 0 violations）；`pnpm check:zero-graphics`：**PASS**（5 manifests + 67 files, 0 violations）。
2. **对抗式动态探针实测（`scratch/v020_wave2_probe.ts`，针对真实 `wuxia-world.bundle.json`）**：
   - **实战数值梯度（每组 20 组确定性随机种子全自动决斗）**：
     - `Lv5 + 领赠青钢长剑` vs `疤面恶徒`（`r=0`）：**`20/20` 胜（均 `3.4` 合）** — 新手出镇首战爽快顺滑；
     - `Lv20 + 青钢长剑 + 青绸劲装` vs `黑风悍匪`（`r=4`）：**`2/20` 胜（均 `12.5` 合）** — 需继续练功/换兵刃/备伤药，形成明确成长拉动力；
     - `Lv30 + 秋水青锋剑 + 青绸劲装` vs `黑风悍匪`（`r=4`）：**`20/20` 胜（均 `8.3` 合）** — 镇内奇遇与修为正反馈闭环极佳。
   - **15 位 NPC 新手（`r=0`）境界迷雾全盘核验**：
     - 平民商贩 + 疤面恶徒（9 位，`r=0..1`）：全部精确显示 `不堪一击 / 毫不足虑`（零平民误遮蔽）；
     - 黑风悍匪（`r=4`）、钓叟老沈（`r=5`）：显示 `看不透深浅`（`high_gap`）；
     - 陈捕头（`r=7`）、周教头（`r=9`）、明心禅师（`r=15`）、黑衣神秘客（`r=17`）：显示 `不可估量`（`overwhelming`）；
     - 门派名录核对：黑衣神秘客台词（[dialogues.yaml#L556](file:///D:/projects/wuxia-mud/content/packs/anping_town/dialogues.yaml#L556)）与 [content/core/naming.yaml](file:///D:/projects/wuxia-mud/content/core/naming.yaml) 六大门派 100% 精确一致。
   - **经济与防死锁核验**：
     - 全库食物饮品（冰糖葫芦/桂花米糕/行军酱牛肉/云台清露茶）严格脱战 `+hp / +fp`，**0 饱食/0 饮水/0 宿醉**；
     - `item_old_glasses` 锁死 `sellable: false, droppable: false` 防软锁，`item_bamboo_rod` 丢弃/典当后可经 `rebuy_rod` 按原价 `25` 两补买（当价 `17` 两，零套利）；
     - 0 银两下王阿婆义工、白药师晒药、老沈搬石皆可零成本启动经济循环；明心禅师布施受冷却与 `luck_cap=250 / morals<=255` 双重封顶，无刷爆漏洞。
   - **传闻闭环实测检出 P1 缺陷**：`RUMOR_WUGUAN_BADGE`、`Q2_OUT_OF_ORDER_RUMOR`、`B1_OUT_OF_ORDER_RUMOR` 3 组探针均复现永久残留 `status: active` 幽灵传闻（详见下文）。

---

## 二、发现问题清单（Round 1）

### `[V020-W2-D1-01]`（P1 重要缺陷 · 阻断 PASS）传闻闭环遗漏导致「下一步建议」顶栏与江湖录永久残留幽灵未结传闻

- **落点**：
  1. [content/packs/anping_town/dialogues.yaml#L207,#L244-L250](file:///D:/projects/wuxia-mud/content/packs/anping_town/dialogues.yaml#L207)（周教头 `show_badge_secret`）
  2. [content/packs/anping_town/dialogues.yaml#L283-L295](file:///D:/projects/wuxia-mud/content/packs/anping_town/dialogues.yaml#L283-L295)（铁老汉 `deliver_fresh_pork`）
  3. [content/packs/anping_town/dialogues.yaml#L618-L650](file:///D:/projects/wuxia-mud/content/packs/anping_town/dialogues.yaml#L618-L650)（陈捕头 `claim_bounty_ruffian` / `claim_bounty_heifeng`）
- **一手实测证据（`scratch/v020_wave2_probe.ts`）**：
  1. **新手必现误导**：玩家向周教头领木牌（`claim_starter_gear`）写入可行动传闻 `rumor_wuguan_badge`（`持安平武馆木牌可向周教头请教归元吐纳内功心诀。`），但紧接着执行 `show_badge_secret` 习得 `归元吐纳功` 并隐藏该选项后，因漏配 `resolve_rumor`，该传闻永远停在 `status=active`！探针实测：`CHECK [RUMOR_WUGUAN_BADGE] status=active | hint="传闻：持安平武馆木牌可向周教头请教归元吐纳内功心诀。"`——探索顶栏「下一步建议」会永远催促玩家去做一个已经完成且按钮永久消失的任务。
  2. **乱序结项复活幽灵传闻**：若玩家直接买鲜猪肉交给铁老汉（未先看红铁炉/问孙二），或直接打赢北郊匪徒去县衙领赏（未先看东街告示/北郊界碑），事后再点一次红铁炉或东街告示，因为领赏时该 `rumor_id` 尚不在 `state.rumors` 内导致 `resolve_rumor` 空操作，事后的 `add_rumor` 会重新生成永久无法消去的 `active` 幽灵传闻（探针实测 `Q2_OUT_OF_ORDER_RUMOR: flag=true | rumorStatus=active`、`B1_OUT_OF_ORDER_RUMOR: flag=true | rumorStatus=active`）。
- **验收修改标准（纯 YAML 零引擎改动）**：
  1. `dlg_wu_instructor` 的 `show_badge_secret` `effects` 补入 `{ type: resolve_rumor, rumor_id: rumor_wuguan_badge }`；
  2. `deliver_fresh_pork`、`claim_bounty_ruffian`、`claim_bounty_heifeng` 各自在 `resolve_rumor` 之前补对应的幂等 `add_rumor`（若已存在则不重复，若尚未接取则先入录再立即置 `resolved`，事后再点景物/闲聊绝不再复活为 `active`）；
  3. 重跑 `pnpm content:build` 刷新 `wuxia-world.bundle.json`，并在 `packages/engine/tests/anping-town-integration.test.ts` 补齐两项回归断言（① `show_badge_secret` 后 `rumor_wuguan_badge` 已结且 `selectNextStepHint` 不再提示该传闻；② 未看红铁炉先交猪肉、事后再察红铁炉仍维持 `resolved`）。

### `[V020-W2-D1-02]`（P2 建议优化）`anping_west` 与 `anping_inn` 背景民俗传闻体验提示（非阻断）

- **落点**：[maps.yaml#L67](file:///D:/projects/wuxia-mud/content/packs/anping_town/maps.yaml#L67)（`rumor_anping_well`）、[dialogues.yaml#L533](file:///D:/projects/wuxia-mud/content/packs/anping_town/dialogues.yaml#L533)（`rumor_anping_six_steles`）、[dialogues.yaml#L140](file:///D:/projects/wuxia-mud/content/packs/anping_town/dialogues.yaml#L140)（`rumor_anping_mingxin_merit`）
- **说明**：这 3 条属纯江湖风物/远景伏笔传闻，长期保留在江湖录中完全合理（与可行动任务不同）；仅记录备忘供 Wave 3 UI 参考，本波无需修改。

---

## 三、Round 2 复核与终审签字（`SIGN-OFF: PASS`）

1. **逐项修复实码与真包运行态验真**：
   - **`[V020-W2-D1-01]`（P1 已彻底闭环）**：[dialogues.yaml](file:///D:/projects/wuxia-mud/content/packs/anping_town/dialogues.yaml) 全部 6 处结项入口（`show_badge_secret`、`deliver_fresh_pork`、`return_glasses`、`trade_qingli_sword`、`claim_bounty_ruffian`、`claim_bounty_heifeng`）均已补齐幂等 `add_rumor + resolve_rumor`。复跑 `scratch/v020_wave2_probe.ts` 针对重编后的 `wuxia-world.bundle.json`（`hash=a212aada7d71…`）实测：
     - `CHECK [RUMOR_WUGUAN_BADGE] status=resolved | hint="null"`（新手领完归元吐纳功后顶栏不再误导提示木牌传闻）；
     - `CHECK [Q2_OUT_OF_ORDER_RUMOR] flag=true | rumorStatus=resolved`（乱序先交猪肉再看红铁炉不复活幽灵传闻）；
     - `CHECK [B1_OUT_OF_ORDER_RUMOR] flag=true | rumorStatus=resolved`（乱序先领悬赏再看东街告示不复活幽灵传闻）。
   - **顺带复核工程修补项**：`fish_done -> back_from_fish` 补齐 `advance_time(30)`（对话内丝滑连钓不卡冷却，[dialogues.yaml#L815-L820](file:///D:/projects/wuxia-mud/content/packs/anping_town/dialogues.yaml#L815-L820)）；`dlg_anping_heifeng_bandit.fight_heifeng_duel` 补齐 `requires_confirm: true`（防新手经交谈入口绕过决斗风险提示，[dialogues.yaml#L868-L876](file:///D:/projects/wuxia-mud/content/packs/anping_town/dialogues.yaml#L868-L876)）。
2. **Round 2 独立复跑门禁**：
   - `gzip -9 -c packages/content-schema/dist/wuxia-world.bundle.json | wc -c`：**`32,875 B`**（`32.10 KiB <= 60 KiB`）
   - `pnpm content:lint`：**PASS**（`anping-demo` 维持 `hash=9a356704a90a…` 冻结不变；`wuxia-world` `hash=a212aada7d71…` 通过）
   - `pnpm --filter @wuxia/content-schema --filter @wuxia/engine --filter @wuxia/cli-runner test`：**98/98 PASS**（`17 + 75 + 6`）
3. **最终签字**：**`SIGN-OFF: PASS`**（`cr-domain`，Gemini Neon XHigh，2026-12-29）。
