# 《武侠文字坛（wuxia-mud）》M1+ 内容扩充与长期可扩展总规划独立工程 CR（`20261229_content_master_plan`）

> **审查角色**：`cr-engineering`（软件架构、Schema 与状态机契约、包体与存档边界、静态图论/数值校验及长期可维护性独立审查员）  
> **审查对象**：
> 1. 上篇：[m1-content-expansion-master-plan.md](file:///D:/projects/wuxia-mud/docs/plans/m1-content-expansion-master-plan.md)（`@content-planner`，`80,430 B` / `774` 行）
> 2. 下篇：[m1-skills-and-items-design.md](file:///D:/projects/wuxia-mud/docs/plans/m1-skills-and-items-design.md)（`@combat-loot-designer`，`88,386 B` / `511` 行）
> 3. 架构篇：[m1-extensibility-and-maintenance-architecture.md](file:///D:/projects/wuxia-mud/docs/plans/m1-extensibility-and-maintenance-architecture.md)（`@mobile-architect`，`58,308 B` / `567` 行）

---

## Round 1 独立架构与工程审计报告（`2026-12-29`）

- **本轮裁决**：**`SIGN-OFF: CHANGES_REQUESTED`**（检出 **`P0 = 0, P1 = 6, P2 = 1`**）

### 1. 一手基线核验与总体架构评价

1. **文档与仓库卫生核验**：
   - 三份规划文档均验证为纯 **UTF-8 无 BOM、`CR = 0`（纯 LF）、`Emoji = 0`**；未违规触碰已封存业务源码或执行 Git 写操作。
2. **奥卡姆剃刀与核心架构肯定项（`0 P0`）**：
   - **双目标构建与代码/数据双预算解耦方向完全正确**：以 `content/bundles.yaml` + 白名单 `balance_overrides` 隔离 M0 冻结夹具 `anping-demo.bundle.json` 与正式世界包 `wuxia-world.bundle.json`，并将内容 JSON 外置为 `dist-pwa/content/wuxia-world.<hash12>.json` 复用现有 Workbox `globPatterns` + 12 行 `sha256` SRI（单文件 `<= 400 KiB` gzip-9 前不拆区域懒加载分片），既让代码包从 `149.49 KiB` 回落至 `~136 KiB`，又彻底规避了运行期懒加载 404 与 CDN 半新半旧投毒；
   - **严格只增式补丁（`patches.yaml`）与禁止内嵌脚本引擎红线清晰**：仅支持 `node_patches` / `dialogue_patches` 编译期展开，坚决拒绝 JSON-Patch 覆写/删除与 Lua/QuickJS/`eval` 表达式引擎，契合单人 + AI 长期低心智负担维护诉求；
   - **底层公式实码核验准确**：下篇对 [formulas.ts](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts) `pdef` 内伤门槛机制、`eva` 双入 `dp/pp` 三次方放大、持械加力 `/6` 衰减及 [effects.ts#L28](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L28) `manual` 必须设 `key_item: false` 的源码推演均与仓库实码一致。

---

### 2. 检出问题清单与可验证修改标准

#### `[P1] M1-PLAN-E-01` — 《读书识字》`tuition_mode: 'per_level'` 以 `learned.progress === 0` 触发扣费存在跨级溢出漏扣漏洞（实码推演漏收 `> 90%` 等级束脩）

- **责任作者**：`combat-loot-designer`（主改 `m1-skills-and-items-design.md` §2.4 / §3.1）
- **实码依据与数学复现**：
  - 下篇 §2.4（第 378 行）与 §3.1（第 416 行）规定：*“`learnSkillInPlace` 在 `'per_level'` 下仅当 `learned.progress === 0` 时扣一次阶梯束脩”*。
  - 核对 [cultivation.ts#L224-L230](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L224-L230) 真实实现：
    ```ts
    learned.progress += gain;
    if (learned.progress >= threshold) {
      learned.progress -= threshold; // 保留溢出余量进入下一级！
      learned.level += 1;
    }
    ```
  - 当角色升级时，`learned.progress` 是减去本级 `threshold` 后的**非零溢出余量**（例如 `0 -> 1` 级 `threshold = 1`，单次 `gain = 16` 后进入 `1` 级时 `learned.progress = 15 !== 0`，连跨多级乃至后续 `10..179` 级中约 `93%` 的升级时刻均满足 `oldProgress + gain > threshold`，使新等级起始 `learned.progress > 0`）。
  - 若按 `learned.progress === 0` 判定收费，玩家在 `0 -> 180` 级中会跳过超 `90%` 等级的学费（仅付约 `3~4 万两` 而非账本设计的 `47.82 万两`），且高悟性单次 `gain` 更大、跳过比例更高，直接击穿 §2.4 五阶段经济回收总账。
- **修改验收标准**：
  在 [m1-skills-and-items-design.md](file:///D:/projects/wuxia-mud/docs/plans/m1-skills-and-items-design.md) §2.4 与 §3.1 将扣费判据修正为基于已缴等级水位：在 `LearnedSkillState` 增加 Tier 1 可选字段 `tuitionPaidLevel?: number`（旧档缺省按 `learned.progress > 0 ? learned.level + 1 : learned.level` 兼容推断），在 `'per_level'` 模式下每当 `paidUpTo <= learned.level` 时收取一次 `getLiteracyTuitionCost(learned.level, reg)` 并更新 `learned.tuitionPaidLevel = learned.level + 1`（若单 Tick 罕见连跨两级亦逐级结清或限制单 Tick 最多升 1 级），确保无论悟性高低与进度溢出，`0 -> 180` 级严格精确累计收取 `478,200` 两。

---

#### `[P1] M1-PLAN-E-02` — `WXM1 <= 3,000` 字符预算漏算「传闻蛛网」中文文本熵值（Python `deflate-9` 实测 Pack 3 满档达 `5,580` 字符，超红线 `+86%`）

- **责任作者**：`mobile-architect`（主改 `m1-extensibility-and-maintenance-architecture.md` §2.3）、`combat-loot-designer`（同步 `m1-skills-and-items-design.md` §2.3 / §3.1）
- **实测证据**：
  - 下篇 §3.1（第 424 行）断言*“满收集终盘存档导出的 `WXM1` 江湖密令稳居 `~1,700` 字符”*，架构篇 §2.3（第 303–309 行）亦未处理 `state.rumors`。
  - 核对 [state-types.ts#L124-L127](file:///D:/projects/wuxia-mud/packages/engine/src/state-types.ts#L124-L127) 与 [save.ts#L454-L468](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L454-L468)：当前 `RumorEntry` 将完整中文描述 `text`（每条 `40~60` 汉字）存入 `GameState.rumors`，且 `encodeSaveCode` 仅清空了 `recentLogs: []`。
  - 使用与 `save.ts` 完全一致的 `raw deflate (level 9) + Base64URL` 对真实 Pack 3 终盘状态（42 已访节点、28 已查景物、20 门武学、16 格行囊、14 信物、32 条 `npcOverrides`、55 个 `flags`、12 个 `vars`、1 件 `customWeapon` 及上篇「传闻蛛网 + 客栈夜话」产出的 **30 条非模板真实中文传闻**）实测：
    - **保留 `rumors[].text` 时**：仅 30 条传闻自身就占 **`2,476` 字符**，整份终盘 `WXM1` 高达 **`5,580` 字符**（远超 `MAX_WXM1_LENGTH = 3000` 红线，甚至在 Pack 2 中期即会超限）；
    - **在 `encodeSaveCode()` 剥离静态传闻 `text`（置 `""`，由 `ContentRegistry` 回填）时**：30 条传闻骤降至 **`180` 字符**（立省 `2,296` 字符），整份 Pack 3 满档立刻回落至 **`2,917 <= 3,000` 字符**（若同时省略 `npcOverrides/skills` 中的零值默认键可进一步稳落 **`~2,350` 字符**）。
- **修改验收标准**：
  1. 在架构篇 §2.2 / §2.3 明确增补 **`WXM1` 静态传闻文本剥离与回填契约**：`createContentRegistry()` 预建 `rumorTextById: ReadonlyMap<string, string>`（扫描全包 `add_rumor` 效果，并在 L2a 强制同一 `rumor_id` 文案唯一）；`encodeSaveCode()` 对命中静态表的 `rumors` 剥离 `text: ''`（保留 `id` 与非默认 `status: 'resolved'`，无需升 `schema_version`），读档/导入时由 `reconcileStateWithRegistry()` 自动用 `reg.rumorTextById` 无损回填 `text`（IndexedDB 本地存档仍完整保留原文）。
  2. 同步修正下篇 §2.3 / §3.1 中未经实测的 `~1,700` 字符表述，对齐上述剥离回填后的真实终盘预算（`~2,350–2,900 <= 3,000` 字符）。

---

#### `[P1] M1-PLAN-E-03` — 自铸神兵挂载于顶层 `GameState.customGear` 与 `derivePlayerStats(player, reg)` 签名冲突，且会被 `reconcileStateWithRegistry()` 误隔离卸下

- **责任作者**：`combat-loot-designer`（`m1-skills-and-items-design.md` §3.1）、`mobile-architect`（`m1-extensibility-and-maintenance-architecture.md` §2.2）
- **实码依据**：
  1. **签名断裂**：下篇 §3.1（第 422 行）将自铸神兵定义为 `GameState.customGear?: Record<string, CustomWeaponSpec>`，并称用 `resolveItemDef(state, reg, itemId)` 查询。但核查引擎核心派生入口 `derivePlayerStats(player: PlayerState, reg: ContentRegistry)`（全仓引擎、UI 与测试 25+ 处调用，如 [conditions.ts#L33](file:///D:/projects/wuxia-mud/packages/engine/src/conditions.ts#L33)、[effects.ts#L168](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L168)、`PureTextStatusHeader.tsx`、`ContextQuickTextRow.tsx`），其入参仅有 **`PlayerState`** 而无外层 `GameState`！若 `customGear` 放在外层 `GameState`，`derivePlayerStats` 根本无法读取神兵的 `atk / hit / eva / 五维后缀`。
  2. **前端直查 `registry.getItem` 漏显**：[PureTextOverlaySheet.tsx#L801](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L801) 的「已穿戴披挂」当前直接调用 `registry.getItem(itemId)`，若 `custom_weapon_player` 为动态派生不在静态 `registry.items` 中，玩家装备神兵后在行囊披挂栏会直接消失且无法点击卸下。
  3. **读档自愈误杀**：架构篇 §2.2 规则 6（第 274 行）规定对 `reg.getItem(itemId)` 查不到且无别名的装备/行囊条目“安全卸下为 `null` 并隔离移入 `extensions.quarantined_v1`”——若未对自铸神兵 ID 豁免，玩家每次刷新读档都会被自动缴械并把神兵关进隔离区！
- **修改验收标准**：
  1. 下篇 §3.1 将单件自铸神兵统一挂载于 **`PlayerState.customWeapon?: CustomWeaponSpec | null`**（及重铸待确认 `PlayerState.pendingCustomWeapon?: CustomWeaponSpec | null`，固定 `id: 'custom_weapon_player'`），保持 `derivePlayerStats(player, reg)` 二元签名 100% 不变；
  2. `@wuxia/engine` 统一导出纯函数 `resolvePlayerItemDef(player, reg, itemId)` 覆盖 `stats / combat / effects / queries`，且 `selectInventoryTextList` 直接输出包含 `equippedEntries` 的完整视图模型供 `PureTextOverlaySheet.tsx` 消费（消除 UI 侧裸调 `registry.getItem`）；
  3. 架构篇 §2.2 `reconcileStateWithRegistry()` 规则 6 显式声明豁免 `itemId === state.player.customWeapon?.id`（并校验 `customWeapon` 结构合法性）。

---

#### `[P1] M1-PLAN-E-04` — 世界 JSON 外置异步 `loadWorldRegistry()` 与现行 `createGameStore()` 同步初始化、`App.tsx` 首帧契约及弱网重试保护不匹配

- **责任作者**：`mobile-architect`（`m1-extensibility-and-maintenance-architecture.md` §1.4）
- **实码依据**：
  架构篇 §1.4（第 214 行）假设*“`loadWorldRegistry()` 仅在 `boot()` 阶段执行一次（此时 `App.tsx` 已处于 `booted=false` 初始化态，呈现 `< 30 ms` 的纯文字开卷提示 `展卷中……`）”*。核对实码发现三处断层：
  1. [gameStore.ts#L103,#L336-L339,#L1309](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L336-L339) 在模块加载顶层同步执行 `export const gameStore = createGameStore()`，且 `GameStoreState.registry` 为非空 `ContentRegistry`；
  2. [App.tsx#L24-L28,#L82-L102](file:///D:/projects/wuxia-mud/apps/mobile-web/src/App.tsx#L82-L102) 当前**没有任何 `if (!s.booted)` 渲染守卫**——首帧（`booted === false`）直接渲染 `<CharacterCreateView registry={s.registry} />` 读取 `registry.balance.character` 与 `registry.naming`；
  3. 若首次冷启动在弱网/地铁断网（SW 尚未完成首次安装）时 `fetch('./content/wuxia-world.<hash12>.json')` 抛错，`App.tsx#L24-L28` 的 `useEffect(() => { if (!s.booted) void s.boot(); }, [s])` 若无 `bootError` 状态锁，要么永久卡死在无按钮的“展卷中……”，要么因状态变更陷入无限 `fetch` 死循环。
- **修改验收标准**：
  在架构篇 §1.4 补齐精确的 Store / UI 启动与容错契约：
  1. **双模注入零破测试**：`createGameStore(adapter, initialRegistry?: ContentRegistry, loadRegistryFn?: () => Promise<ContentRegistry>)`——当传入同步 `initialRegistry`（现有全部 23 条 Vitest 单测）时零异步直通；生产环境未传 `initialRegistry` 时在 `boot()` 内并发执行 `Promise.all([loadWorldRegistry(), adapter.initEnv(), ...])`；
  2. **首帧守卫与断网重试闭环**：`GameStoreState` 增 `bootError: string | null`；当 `!s.registry` 时 `App.tsx` 渲染极简纯文字页（正常态显示 `展卷中……`；`bootError !== null` 时停止自动重触发 `useEffect`，展示错误说明与 `>= 44px` 纯文字 `[重新展卷]` 重试按钮）。

---

#### `[P1] M1-PLAN-E-05` — 跨三篇文档存在拓扑出口超限（`9 > 4`）、示范 YAML 违反命名空间与满级上限、新机制缺 `GameCommand` 签名及 `AUD-14` 解毒丹拦截冲突

- **责任作者**：`content-planner`、`combat-loot-designer`、`mobile-architect`（三方协同对齐）
- **具体冲突证据**：
  1. **枢纽节点出口数击穿 `<= 4` 硬红线**：上篇 §4.5 拓扑图（第 515–545 行）将安平南郊、云台山、北境堡寨、寒玉山寨、栖霞峰、五指山、东海舟渡、剑炉山谷、归墟古坛共 **9 条出口**全部挂在单一 `central_crossroads` 上，并将西街、镇远堡与六岭匪寨 **8 条出口**挂在 `anping_north_road` 上——直接违反上篇 §4.2/§5.2（`exits <= 4`）与架构篇 §1.2（同向 `dir` 禁重复）硬红线。
  2. **上篇 §3.4 标准 YAML 示范与下篇/架构篇 ID、价格、等级上限不一致**：
     - 命名空间前缀冲突：上篇 §3.4 使用 `npc_innkeeper_liu`、`npc_xuanzhen_master`、`npc_yuntai_traitor`（违反架构篇 §1.3 `npc_<region_or_pack>_<slug>`，会被 `L1_NAMESPACE_VIOLATION` 拦截）；且下篇使用 `key_p3_stele_xuanzhen / key_p3_map_hanya / flag_p1_*`，架构篇 §1.2–1.3 却混用 `key_pack3_stele_xuanzhen / key_pack3_map_hanya` 与 `flag_p1_*`；
     - 实体 ID 与数值不一致：上篇 §3.4 `item_candied_haws(12两)` vs 下篇 `item_food_candied_haw(15两)`、`item_nuerhong_wine(30两)` vs `item_drink_nuerhong_wine(120两)`、`item_fresh_pork` vs `item_misc_fresh_pork`、`item_steel_heavy_blade` vs `item_weapon_thick_cleaver`、`item_liangyi_sword` vs `item_weapon_liangyi_sword`、`key_stele_xuanzhen` vs `key_p3_stele_xuanzhen`；
     - **玄真观掌门传授上限数学锁死**：上篇 §3.4 玄微真人 `teachable_skills` 写为 `skill_liangyi_quan / sword / force / tayun_dodge` 且 `max_level: 200`（下篇 §1.1 为 `skill_xuanzhen_liangyi_fist` 等且 `max_level: 245`）——若掌门仅授至 `200` 级，玄真观弟子综合境界分最高仅 `(125+200)=325 -> score 216 < 245`，**永远无法达成第 49 阶「返璞归真」**！
  3. **剑炉自定名/重铸、动态悬赏与终局缺少确定性 `GameCommand` / `EffectExpr` 契约**：下篇 §3.1 明确了 `BUY_ITEM / SELL_ITEM / STUDY_MANUAL`，但剑炉输入 `2~4` 汉字本名与重铸新旧二选一（纯函数引擎不可弹 `window.prompt`）、县衙/药铺动态悬赏接取交付、归墟三结局触发尚未定义明确的 `GameCommand`（如 `FORGE_CUSTOM_WEAPON` / `REFORGE_CUSTOM_WEAPON` / `RESOLVE_REFORGE`、`ACCEPT_BOUNTY` / `ABANDON_BOUNTY`）或 `EffectExpr` 参数结构，且架构篇 §2.4 写的 `Effect <= 20` 与下篇 §3.1 实计 `21+` 需统一口径。
  4. **`AUD-14` 满状态保护误拦战中服【清心解毒丹】**：下篇 §2.2（第 345 行）`item_med_jiedu_pill` 定义为 `clear_combat_status: 'poison'` + `add_stat: hp +35`；核对 [effects.ts#L211-L260](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L211-L260) `checkItemUseEffectiveness`，若玩家在战中身中寒毒但当前 `hp === maxhp`，`totalGain === 0` 会被 `AUD-14` 判定为“气血充盈无需服用”而拒绝解毒！
- **修改验收标准**：
  1. 上篇 §4.5 将中原官道枢纽明确拆为 2~3 个正交四向节点（如 `central_north_post` / `central_crossroads` / `central_south_ferry`，每节点叠加 `patches.yaml` 后严格 `exits.length <= 4` 且 `dir` 不撞车），并明确六岭匪寨采用逐寨递进连接或县衙密图 `teleport` 进入（不往 `anping_north_road` 塞 8 个出口）；
  2. 三篇统一短包前缀正则（推荐统一允许 `p1|p2|p3|p\d+` 或 `anping|<region>`，如 `key_p3_*`、`flag_p1_*`、`rumor_p1_*`），并将上篇 §3.4 两段标准示范 YAML 的所有 ID、价格及玄微真人 `max_level: 245` 与下篇完全拉齐；
  3. 下篇 §3.1（并与架构篇 §2.4 封顶口径对齐）补齐剑炉锻造/重铸二选一、动态悬赏与 `trigger_ending` 的精确 `GameCommand` / `EffectExpr` 签名，同时注明 `checkItemUseEffectiveness` 对 `clear_combat_status` 在战中命中对应负面状态时视为 `effective: true`（脱战满血时仍拦截防浪费）。

---

#### `[P1] M1-PLAN-E-06` — 自动化质检防线存在两处算法漏洞（`fly_anchor` 掩盖孤岛软锁、`Gate-M4` 重甲+护体 `100%` 免内伤断崖）及跨文分级阈值不一致

- **责任作者**：`mobile-architect`（`m1-extensibility-and-maintenance-architecture.md` §3.1–3.2）、`combat-loot-designer`（`m1-skills-and-items-design.md` §1.3 / §2.1 / §3.2）、`content-planner`（`m1-content-expansion-master-plan.md` §4.2 / §5.2）
- **具体依据**：
  1. **`L2A_GRAPH_UNREACHABLE` / `L2A_GRAPH_TRAP_NODE` 误将 `fly_anchor` 作为可达边**：上篇 §4.4（第 493 行）明确规定 M1 轻功飞渡必须先徒步踏足（`visitedNodeIds.includes(nodeId)`）且消耗 `180~280` 内力。架构篇 §3.2（第 346 行）若按*“沿全部 `exits + teleport + fly_anchor` 做 BFS”*实现，当新区域根节点配有 `fly_anchor` 却漏写外部 `node_patches.add_exits` 时，BFS 会经 `fly_anchor` 假阳性通过，而实机玩家永远无法初访解锁该锚点；同理反向逃生 BFS 若依赖 `fly_anchor`，`0` 内力或轻功未满 `30` 级的玩家落入单向节点即永久死档。
  2. **`Gate-M4` $\rho_{\text{pdef}} \le 1.05$ 与重甲叠「玉霜护体」触发 `0%` 内伤膀胱局**：核对 [formulas.ts#L190-L192](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts#L190-L192) `nextInt(rng, hpDamage) > targetPdef`，当 `targetPdef >= hpDamage - 1` 时内伤概率恒为 **`0.00%`**。下篇 §2.1 后期重装套静态 `pdef = 152`，叠 §1.3「玉霜护体」（`max_delta: 60`，第 326 行计 `+55`）后达 **`TotalPdef = 207`**，对阵 Pack 3 均值 `145~160`（峰值 `~195`）的首领将全程 **100% 免疫内伤**，靠吸气即可拖入 200 合膀胱局；且 `computePhysicalDamage` 为含 PRNG 的随机函数，`Gate-M4` 需定义确定性闭式均值/峰值公式而非裸调单次随机值。
  3. **跨文质检层级命名与字数阈值打架**：上篇 §4.2/§5.2 将图论/视口字数划为 `L2b` 且设 `brief_desc <= 32`（硬错误）、`dialogue.line.text <= 100`（硬错误）、`exits <= 4`（硬错误）；架构篇 §3.1–3.3 则将视口字数划为 `L1`、图论划为 `L2a`、平衡划为 `L2b`，且设 `brief_desc > 45`（警告）、`dialogue.line.text > 90`（警告）、`exits > 4`（警告），未统一按“纯汉字数 `countHanzi`”还是“总字符码点数”计量。
- **修改验收标准**：
  1. 架构篇 §3.2 修正 `L2A_GRAPH_UNREACHABLE`（正向初访可达）与 `L2A_GRAPH_TRAP_NODE`（反向零内力安全撤离）算法：二者**仅遍历 `exits` 与可触发 `teleport`，严格排除 `fly_anchor`**；
  2. 下篇 §3.2 `Gate-M4` 给出基于 `formulas.ts` 的确定性闭式期望单发伤 $\mu_{\text{hit}}$ 公式，将常态静态护甲 $\rho_{\text{pdef}}$ 黄金窗口收紧为 `[0.55, 0.92]`（与 §2.1 表值一致），并下调战中 `+pdef` 姿态 `max_delta`（如 `<= 35`）或赋予高阶 Boss 破甲绝招，防止 `TotalPdef` 盖过敌方峰值伤；
  3. 上篇 §4.2/§5.2 与架构篇 §3.1 统一采用架构篇 `L1 / L2a / L2b / L3` 四级命名，并统一字数计量单位（明确 `countHanzi` 或总可见全角宽度）与 `Error / Warning` 阈值表。

---

#### `[P2] M1-PLAN-E-07` — Workbox 默认 `2 MiB` 文件预缓存上限对未来 `Pack N` 单文件世界 JSON 的静默跳过隐患

- **责任作者**：`mobile-architect`（`m1-extensibility-and-maintenance-architecture.md` §1.4 / §3.4）
- **具体依据**：
  架构篇 §1.4 将单文件 `wuxia-world.<hash12>.json` 的拆分阈值定为 `<= 400 KiB` GNU `gzip -9`（对应原始未压缩 JSON 约 `1.6~2.2 MiB`）。`vite-plugin-pwa` / Workbox 的 `maximumFileSizeToCacheInBytes` 默认值恰好为 `2 * 1024 * 1024`（`2.09 MB`），一旦原始 JSON 超过该值，Workbox 不会令 `vite build` 报错退出，而是静默将该 JSON 移出 `sw.js` `precacheAndRoute` 清单，导致玩家离线冷启动白屏。
- **修改验收标准**：
  在架构篇 §1.4 与 §3.4 `scripts/check-pwa-artifacts.mjs` 规范中补充：① `vite.config.ts` `workbox` 显式配置 `maximumFileSizeToCacheInBytes: 4 * 1024 * 1024`；② `check-pwa-artifacts.mjs` 硬断言 `dist-pwa/content/wuxia-world.*.json` 必须存在于 `dist-pwa/sw.js` 的 `precacheAndRoute` 清单内且携带匹配字节的 `sha256` SRI。


---

## Round 2 独立复核终审结论（`2026-12-29`）

- **终审裁决**：**`SIGN-OFF: PASS`**（遗留 **`P0 = 0, P1 = 0, P2 = 0`**；Round 1 检出的 **`7/7` 项全部 `CLOSED`**）

### 1. 文档卫生与跨三篇一致性探针复核
- **编码与零图形红线**：
  - [m1-content-expansion-master-plan.md](file:///D:/projects/wuxia-mud/docs/plans/m1-content-expansion-master-plan.md)（`92,632 B` / `814` 行）：`BOM = False`、`CR = 0`、`Emoji = 0`；
  - [m1-skills-and-items-design.md](file:///D:/projects/wuxia-mud/docs/plans/m1-skills-and-items-design.md)（`100,239 B` / `534` 行）：`BOM = False`、`CR = 0`、`Emoji = 0`；
  - [m1-extensibility-and-maintenance-architecture.md](file:///D:/projects/wuxia-mud/docs/plans/m1-extensibility-and-maintenance-architecture.md)（`72,893 B` / `624` 行）：`BOM = False`、`CR = 0`、`Emoji = 0`；
  - 正文旧失效标识符（`key_pack3_*`、`npc_innkeeper_liu`、`npc_xuanzhen_master`、`item_candied_haws`、`item_steel_heavy_blade`、`skill_liangyi_quan`、`GameState.customGear`、非黑名单 `软猬`）静态扫描均为 **`0` 残留**。

### 2. Round 1 问题逐项核销表（`7/7 CLOSED`）

| 编号 | 原级别 | 核验章节与行号 | 一手复核结果 | 状态 |
| :--- | :---: | :--- | :--- | :---: |
| **`M1-PLAN-E-01`** | **P1** | 下篇 §0 #5 / §2.4 ① / §3.1（[m1-skills-and-items-design.md#L406-L461](file:///D:/projects/wuxia-mud/docs/plans/m1-skills-and-items-design.md#L406-L461)）；架构篇 §1.1 / §2.3 | 已摒弃会被进度溢出绕过的 `progress === 0` 判据，改为 `LearnedSkillState` 新增 Tier 1 可选水位 `tuitionPaidLevel?: number`（旧档缺省按 `progress > 0 ? level + 1 : level` 推断），`paidUpTo <= learned.level` 时精确扣一次本级定额束脩并置 `level + 1`，且架构篇 `bundles.yaml` `balance_overrides` 已显式放行 `economy.{tuition_mode, literacy_tuition_tiers}`，`0 -> 180` 级精确累计 `478,200` 两。 | **CLOSED** |
| **`M1-PLAN-E-02`** | **P1** | 架构篇 §2.2 规则 7 / §2.3 / §3.2（[m1-extensibility-and-maintenance-architecture.md#L276-L322](file:///D:/projects/wuxia-mud/docs/plans/m1-extensibility-and-maintenance-architecture.md#L276-L322)）；上篇 §5.2；下篇 §2.3 / §3.1 | 三文已补齐 `ContentRegistry.rumorTextById` 唯一静态索引（配 `L2A_RUMOR_ORPHAN` & `L2A_RUMOR_TEXT_CONFLICT`）、`encodeSaveCode()` 剥离静态传闻 `text: ''` 及零值默认键、`reconcileStateWithRegistry()` 规则 7 读档无损回填契约，终盘 `WXM1` 预算统一修正为实测 `~2,350–2,917 <= 3,000` 字符。 | **CLOSED** |
| **`M1-PLAN-E-03`** | **P1** | 下篇 §2.3 ① / §3.1（[m1-skills-and-items-design.md#L379,#L475](file:///D:/projects/wuxia-mud/docs/plans/m1-skills-and-items-design.md#L475)）；架构篇 §2.2 规则 6 / §2.3 | 自铸神兵已统一移入 `PlayerState.customWeapon?: CustomWeaponSpec \| null`（及 `pendingCustomWeapon?`），零破坏全仓 25+ 处 `derivePlayerStats(player, reg)` 二元签名；明确导出 `resolvePlayerItemDef(player, reg, itemId)`、`selectInventoryTextList` 输出 `equippedEntries`、`reconcileStateWithRegistry()` 规则 6 显式豁免 `state.player.customWeapon?.id`。 | **CLOSED** |
| **`M1-PLAN-E-04`** | **P1** | 架构篇 §1.4 第 3 步（[m1-extensibility-and-maintenance-architecture.md#L221-L236](file:///D:/projects/wuxia-mud/docs/plans/m1-extensibility-and-maintenance-architecture.md#L221-L236)） | 已明确 `createGameStore(adapter, initialRegistry?, loadRegistryFn?)` 双模注入（单测同步直通零改动，生产 `boot()` 并发异步加载）、`bootError` 断网状态锁阻断 `useEffect` 死循环，以及 `App.tsx` `if (!s.registry)` 纯文字 `展卷中……` 与 `>= 44px` `[重新展卷]` 按钮容错闭环。 | **CLOSED** |
| **`M1-PLAN-E-05`** | **P1** | 上篇 §3.4 / §4.5 / §5.1；下篇 §3.1；架构篇 §1.2–1.3 / §2.4 | ① 中原官道已拆为 3 节点四向官道链（`central_north_pass` / `central_crossroads` / `central_south_road`），六寨明确由 `anping_north_road` 单入口逐寨单链推进，全图 44 节点（`12+13+19`）每节点合包后严格 `1 <= exits <= 4`；② 三篇已统一 `p1/p2/p3` 短前缀、柳三娘商品 ID 与售价（糖葫芦 15 / 女儿红 120）、玄微真人 `npc_yuntai_xuanwei` 全系 `max_level: 245` 与 `key_p3_stele_xuanzhen`；③ 已补齐 `FORGE_CUSTOM_WEAPON / REFORGE_CUSTOM_WEAPON / RESOLVE_REFORGE`、`ACCEPT_BOUNTY / ABANDON_BOUNTY`、`trigger_ending` 签名及 `AUD-14` 战中放行 `clear_combat_status` 解毒丹契约，AST 总量统一锁定 `Condition 14 (<=15) / Effect 21 (<=22)`。 | **CLOSED** |
| **`M1-PLAN-E-06`** | **P1** | 架构篇 §3.1–3.2；上篇 §4.2–4.3 / §5.2；下篇 §1.3 / §3.2 `Gate-M4` | ① `L2A_GRAPH_UNREACHABLE` 与 `L2A_GRAPH_TRAP_NODE` 已明确**严格排除 `fly_anchor`**（仅遍历 `exits` 与可触发 `teleport`）；② `Gate-M4` 已改为基于 `formulas.ts`（含余内项）的零随机闭式均值 $\mu_{\text{hit}}$ 与峰值 $\text{MaxHit}$ 公式，护体 `+pdef` 封顶收紧至 `max_delta <= 35` 并增加 `Pdef + maxDelta <= 0.92 * MaxHit` 反膀胱局与 $\mu_{\text{inj}}/fullHp <= 18\%$ 防秒杀双重断言；③ 三篇已统一 `L1/L2a/L2b/L3` 命名、`codePointLength` 计量口径与唯一双级 Warn/Error 门禁表。 | **CLOSED** |
| **`M1-PLAN-E-07`** | **P2** | 架构篇 §1.4 第 2 步 / §3.4 / §5（[m1-extensibility-and-maintenance-architecture.md#L218,#L436](file:///D:/projects/wuxia-mud/docs/plans/m1-extensibility-and-maintenance-architecture.md#L218)） | 已显式规定 `workbox.maximumFileSizeToCacheInBytes: 4 * 1024 * 1024`（`4 MiB`），并在 `scripts/check-pwa-artifacts.mjs` 硬断言 `content/wuxia-world.*.json` 必在 `dist-pwa/sw.js` `precacheAndRoute` 清单内且 `SRI_MISMATCHES === 0`。 | **CLOSED** |
