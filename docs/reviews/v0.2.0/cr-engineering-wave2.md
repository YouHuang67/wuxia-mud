# v0.2.0 Wave 2 独立工程与双 Bundle 审查报告（CR Engineering — Wave 2）

- **审查对象**：`/ws` 任务 `20261229_v020_content_anping_town`（分支 `feat/v0.2.0-plain-ux-and-anping-town`）
- **审查员**：`cr-engineering`（`Gemini Carbon (High)`）
- **责任作者**：`content-v020-dev`
- **最终结论**：**Round 2 `SIGN-OFF: PASS`（`P0 = 0, P1 = 0, P2 = 0`）**

---

## 一、一手门禁与边界复验记录（Round 2 最终代码态）

1. **`/ws` 与 `--scope` 物理边界 + 冻结夹具零破坏**：
   - `git diff` 实测冻结文件 `packages/content-schema/dist/anping-demo.bundle.json`（`sha256=9a356704a90a…`）、`content/core/{basic-skills,balance,common-items}.yaml` 及全部 `5` 份 `package.json` 均为 **`0` 字节差异**；
   - `OUT_OF_SCOPE = []`，`ws.py doctor` 输出 `Doctor OK: 0 errors, 0 warnings.`。
2. **包体预算、编码与白话纯度卫生**：
   - `packages/content-schema/dist/wuxia-world.bundle.json`（`sha256=a212aada7d714912594b728be973bb9ac1eff24da6c7703bfd5633c189a1cb83`）：原始 `196,632 B`，WSL GNU `gzip -9` 实测 **`32,875 B`（`32.10 KiB <= 60 KiB / 61,440 B`）**，预算余量 `+28,565 B`；
   - 全量 Wave 2 新增/变更文件实扫：`BOM = 0`、`CRLF = 0`、`Emoji = 0`、类型绕过 = `0`、内容包旧黑话/食水/宿醉残留 = `0`。
3. **12 节点拓扑、14 列全角舆图、经济防套利与老档自愈**：
   - 12 节点 11 条无向边 `100%` 双向互逆，`1 <= exits <= 4`，单房 `<= 3` NPC，BFS `12/12` 全连通；
   - `ascii_layout` 12 格 + 11 边与 `nodes[].exits` 集合 `100%` 对等，全角渲染列宽 `<= 14` 列；
   - 15 份对话树全节点可达，全部 `remove_item` / 扣银选项均带严格 `has_item` / `stat(gold >= N)` 前置门控，`item_old_glasses` 置 `sellable: false, droppable: false`，商店售价均高于 7 折典当价；
   - `v0.1.2` 老档三态（西街与周教头对话中存盘、客栈含旧 `open_inn_wooden_chest`、北郊与疤面恶徒交战中）迁入 `wuxia-world` 后经 `reconcileStateWithRegistry` `100%` 零报错自愈。
4. **WSL 全链路门禁独立实跑（`task-2717`）**：
   - `content:lint` & `content:build`：PASS（`anping-demo` `9a356704a90a…`、`wuxia-world` `a212aada7d71…`）
   - `typecheck`（`content-schema` / `engine` / `cli-runner` / `mobile-web` 4 包）：PASS
   - `lint`（前 3 包 `src` + `tests`）：PASS（`0` errors）
   - `test`：**`98/98` PASS**（`content-schema 17/17`、`engine 75/75`、`cli-runner 6/6`）
   - `check:cleanroom`：PASS（`103` files，`0` violations）；`check:zero-graphics`：PASS（`5` manifests + `67` files，`0` violations）
   - `play:cli --bundle world --commands "look,map,status,东,look,东,look,2,quit" --seed 42`：PASS（exit `0`）

---

## 二、Round 1 检出问题闭环复核（Round 2 全部解决）

1. **`[W2-E1-01]`（原 `P1`）— 已闭环 PASS**
   - **修复核验**：[dialogues.yaml#L814-L819](file:///D:/projects/wuxia-mud/content/packs/anping_town/dialogues.yaml#L814-L819) `dlg_anping_old_angler.nodes.fish_done.choices[0]`（`back_from_fish`：`歇息片刻，再抛一竿`）已补入 `effects: [{ type: advance_time, duration_sec: 30 }]`；[anping-town-integration.test.ts#L616-L657](file:///D:/projects/wuxia-mud/packages/engine/tests/anping-town-integration.test.ts#L616-L657) 实测在 `fast` 与 `classic` 双档下无需退出对话或注入 `RESOLVE_IDLE` 即可对话内顺畅连钓且实龄不变，而直接关对话绕行仍严格触发 `cd_anping_fishing` 冷却。
2. **`[W2-E1-02]`（原 `P2`）— 已闭环 PASS**
   - **修复核验**：[dialogues.yaml#L870-L878](file:///D:/projects/wuxia-mud/content/packs/anping_town/dialogues.yaml#L870-L878) `dlg_anping_heifeng_bandit.fight_heifeng_duel` 已补齐 `requires_confirm: true` 与 400ms 二次确认警示（切磋与疤面恶徒保持零弹窗直通），单测验证通过。
3. **`[V020-W2-D1-01]`（领域 `P1` 联动核验）— 已闭环 PASS**
   - **修复核验**：`show_badge_secret` 与全部 5 处奇遇/悬赏结项入口均已补齐幂等 `add_rumor + resolve_rumor`，乱序完成后再察景物/告示零幽灵未结传闻。
