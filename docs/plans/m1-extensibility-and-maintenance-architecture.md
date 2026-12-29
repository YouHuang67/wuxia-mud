# 《武侠文字坛（wuxia-mud）》长期维护与可扩展架构总纲（M1+）
> **【文档状态 · 主体有效（局部基线已更新）】**：全项目唯一单一真理源请以 [MASTER-BLUEPRINT.md](file:///D:/projects/wuxia-mud/docs/plans/MASTER-BLUEPRINT.md) 为准；本文多包分包、`patches.yaml`、外置 JSON、读档自愈与 L1–L3 门禁保持有效，包体基线、删茅山/万兽波次及 `preSpar? / idle_rate_bonus? / quest_exchange?` 已同步至总纲，逐行核对见 [PLAN-DRIFT-AUDIT.md](file:///D:/projects/wuxia-mud/docs/plans/PLAN-DRIFT-AUDIT.md)。  
> **文档定位**：与 [m1-content-expansion-master-plan.md](file:///D:/projects/wuxia-mud/docs/plans/m1-content-expansion-master-plan.md)（生态参考·剧情人物地图）、[m1-skills-and-items-design.md](file:///D:/projects/wuxia-mud/docs/plans/m1-skills-and-items-design.md)（武学·物品·经济）组成《武侠文字坛》三位一体 M1+ 扩充蓝图。本文立足仓库既有真实源码，回答一个核心工程问题：**当游戏从 3 节点 2 NPC（`v0.1.1`）持续扩展至 44 节点、59+ NPC、49+ 门武学与未来 `Pack N` 时，如何做到“添内容不改引擎、发新版不坏存档、包体稳守 `< 150 KiB`、单人 + AI 能长期轻松维护”**。  
> **设计原则**：第一性原理 + 奥卡姆剃刀——拒绝过度抽象与玩具型内嵌脚本引擎，每一条设计均绑定明确失败模式、仓库真实代码落点与自动化验证命令。  
> **基线状态**：本文为纯架构规划文档，不修改业务代码，不执行 `git commit` / `git push`。

---

## 0. 执行摘要：当前架构真实基线与四大演进支柱

### 0.1 一手代码基线盘点（2026-12-29 实测）

经逐行核读核心源码与 `v0.1.1` 实测产物，当前 M0/v0.1.1 底座已具备极佳的纯逻辑解耦能力，但在迈向 M1+ 长期内容扩充前存在 **6 处必须提前消除的扩展瓶颈**：

| 维度 | 当前实码基线（一手证据） | 长期扩充时的真实瓶颈 | 本文对应解法 |
|---|---|---|---|
| **内容编译入口** | [cli.ts#L312-L316](file:///D:/projects/wuxia-mud/packages/content-schema/src/cli.ts#L312-L316) 写死 `packIds: ['anping_demo']`，单输出 `anping-demo.bundle.json` | 无法同时保住 M0 冻结回归夹具与正式世界包；且 [balance.yaml#L23-L24](file:///D:/projects/wuxia-mud/content/core/balance.yaml#L23-L24) 写死 `starter_node_id: anping_west`，直接改 `anping_home` 会令 `anping_demo` 触发 `L2A_DANGLING_REF` 报错 | §1.1–1.2：`content/bundles.yaml` 双目标清单 + `pack.yaml` 元信息 + 极简追加式跨包补丁 |
| **前端包体与缓存耦合** | [vite.config.ts#L45-L151](file:///D:/projects/wuxia-mud/apps/mobile-web/vite.config.ts#L45-L151) 将 `anping-demo.bundle.json`（`63,983 B` raw / **`13,655 B` gzip-9**）内联进 `index-*.js`；`v0.1.1` 实测 `dist-pwa/assets` GNU `gzip -9` = **`153,081 B`（`149.49 KiB`，余量仅 `519 B`）** | 仅塞入 Pack 1（12 节点 15 NPC）就会立刻击穿 `150 KiB` 红线；改一句对白就让整份 JS 代码缓存失效，且拖慢低端机 JS AST 解析 | §1.4：代码包与内容 JSON 资产解耦（`dist-pwa/content/wuxia-world.<hash12>.json`），原生复用 Workbox SRI 预缓存，代码包立降至 `~136 KiB` |
| **跨版本存档内容对账** | [save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts) 已做 `schema_version` 前向保护、SHA-256、`migrations[]` 链与 `WXM1` 防炸弹解压；[storage.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/platform/storage.ts) 已做双表原子 `.bak` | 读档仅校验结构合法，**缺少对新版 `ContentRegistry` 的内容对账自愈**：若后续改版迁移节点/重排对话/退役道具，旧档会软锁在报错页；且 [save.ts#L13](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L13) `ENGINE_VERSION='0.1.0'` 已与根 `package.json` `0.1.1` 漂移 | §2.1–2.3：ID 永不乱改铁律 + `reconcileStateWithRegistry()` 读档自愈层 + 两级 Schema 演进契约 + 版本单一真理源 |
| **引擎扩展边界** | [types.ts#L130-L171](file:///D:/projects/wuxia-mud/packages/content-schema/src/types.ts#L130-L171) 现有 10 种叶子 `ConditionExpr`、14 种 `EffectExpr`，纯声明式零 `eval` | 内容增多后易滑向两个极端：要么为每个支线写死特判污染引擎，要么冲动引入脚本语言/表达式求值器毁掉静态校验与包体 | §2.4：声明式原语准入四准则（封顶 `Condition <= 15` / `Effect <= 22`，规划 14 / 21）+ 坚决禁止内嵌脚本引擎红线 |
| **静态质检盲区** | [schemas.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts) 已覆盖 L1 结构/14 列舆图/关键词 `>=4` 汉字间距与 L2a 悬空引用 | 尚缺**图论可达性/防死胡同/防单向软锁**、**对话无出口死循环**、**师承防断学**、**手机 360px 文案长度上限**与**经济防套利/数值断层检查** | §3：L1 / L2a / L2b / L3 四级自动化防线 + 历史存档回归矩阵 |
| **持续交付与运维** | [.github/workflows/deploy.yml](file:///D:/projects/wuxia-mud/.github/workflows/deploy.yml) 已实现 `main` 自动 Pages 部署，[pwa-update-audit.md](file:///D:/projects/wuxia-mud/docs/plans/pwa-update-audit.md) 已闭环 12 行原生 SRI | CI 尚未纳入 `eslint`、双包体预算、逐字节 SRI 校验与 `build:cap`；缺乏新 Pack 标准化模板、回滚存档安全边界与长周期 `/ws` 协作节奏 | §4：新 Pack 标准 5 步清单 + YAML 模板 + CI/SemVer/回滚演练 + `/ws` 波次协议 |

### 0.2 总体分层解耦蓝图

```mermaid
flowchart LR
    subgraph Authoring["1. 内容创作层（content/ 纯 YAML）"]
        Core["content/core/\n(naming/realms/balance/基础功/常备物)"]
        Demo["content/packs/anping_demo/\n(M0 冻结回归夹具)"]
        P1["content/packs/anping_town/\n(Pack 1 安平镇)"]
        P2["content/packs/pack2_sects/\n(Pack 2 三派+散人)"]
        PN["content/packs/packN_*/\n(Pack 3+ 持续扩展)"]
        Manifest["content/bundles.yaml\n(双目标编译清单)"]
    end

    subgraph Compiler["2. 构建与四级质检（@wuxia/content-schema）"]
        Merge["确定性合并 + 追加式补丁\n(node_patches / dialogue_patches)"]
        Gate["L1 Schema & 视口长度\nL2a 引用 & 图论 & 防断学\nL2b 数值/经济 & 洁净室/零图形"]
        OutDemo["dist/anping-demo.bundle.json\n(冻结单测/CLI回放专用)"]
        OutWorld["dist/wuxia-world.bundle.json\n(正式世界数据产物)"]
    end

    subgraph Runtime["3. 零耦合运行层（双预算独立计量）"]
        Code["dist-pwa/assets/index-hash.js + css\n代码+引擎+UI 严守 < 150 KiB gzip-9"]
        Data["dist-pwa/content/wuxia-world.hash12.json\n预缓存 + Workbox sha256 SRI 校验"]
        Engine["@wuxia/engine\n纯状态机 + reconcileStateWithRegistry"]
        Save["IndexedDB 双表原子档 + WXM1 密令\n向后兼容迁移链 + 高版本只读锁"]
    end

    Core --> Merge
    Demo --> Merge
    P1 --> Merge
    P2 --> Merge
    PN --> Merge
    Manifest --> Merge
    Merge --> Gate
    Gate --> OutDemo
    Gate --> OutWorld
    OutWorld -->|"Vite 静态资源发射 + index.html preload"| Data
    Code -->|"boot() 一次性本地拉取 → 冻结 ContentRegistry"| Data
    Code --> Engine --> Save
```

---

## 一、内容包模块化与零改代码扩展机制（Content-as-Data）

### 1.1 多内容包目录拓扑与声明式注册表

为兼顾**“M0 现有 88 条单测与 CLI 8 步黄金回放零破坏”**与**“正式江湖从 Pack 1 到 Pack N 平滑叠装”**，确立如下 `content/` 目录标准：

```text
content/
├── bundles.yaml                     # 声明式编译目标注册表（唯一构建入口清单）
├── core/                            # 全局共享底座（所有目标默认继承）
│   ├── naming.yaml                  # 世界观/门派目录（v0.2 清理玄幻 2 派后定型）
│   ├── realms.yaml                  # 50 档境界、伤势与纯文字战报词库
│   ├── balance.yaml                 # 全局默认数值公式、离散时钟与经济参数
│   ├── basic-skills.yaml            # 基础基本功（补齐刀/杖/鞭后共 8+1 门）
│   └── common-items.yaml            # 跨区域通用食水、金创药、粗布衣等
├── packs/
│   ├── anping_demo/                 # [冻结夹具] M0 3 节点 2 NPC，专供回归测试
│   ├── anping_town/                 # [Pack 1 · M1] 12 节点 15 NPC 安平镇完整版
│   ├── pack2_sects/                 # [Pack 2 · M1.5] 官道枢纽 + 首批 3 派 + 散人初阶
│   ├── pack3_jianghu_finale/        # [Pack 3 · M2+] 余下 3 派 + 剑炉 + 六寨 + 归墟古坛
│   └── pack4_<slug>/                # [未来扩展] 如青囊谷/铁衣门/塞外奇遇，零改代码挂载
└── templates/                       # 标准空白 YAML 模板（供人工与 AI 一键脚手架）
    ├── pack.yaml.tmpl
    ├── maps.yaml.tmpl
    ├── npcs.yaml.tmpl
    ├── skills.yaml.tmpl
    ├── items.yaml.tmpl
    ├── dialogues.yaml.tmpl
    └── patches.yaml.tmpl
```

#### ① 单包元信息 `pack.yaml`（每个内容包根目录必填，~12 行）
```yaml
pack_id: pack2_sects
pack_version: "1.0.0"
display_name: "三派问道与散人奇书"
namespace_prefix: pack2          # 或列出本包允许的区域前缀白名单
allowed_prefixes: [central, yuntai, zhenyuan, hanmei]
requires:
  - anping_town                  # 编译期显式校验前置依赖包已在前序加载
summary: "新增中原官道枢纽、两仪道观、镇远刀宗、寒梅剑宗及散人初阶三秘籍。"
```
- **编译器行为**：[cli.ts#L225](file:///D:/projects/wuxia-mud/packages/content-schema/src/cli.ts#L225)（当前 `allowedPackKeys` 仅放行 `npcs`/`skills`/`items`/`dialogues`）升级为专职识别 `pack.yaml`（元信息）与 `patches.yaml`（见 §1.2），校验 `pack_id` 与目录名严格一致、所有 `requires` 均已在当前目标的 `packs` 列表中**先序声明**（防循环依赖与隐式顺序假设）。

#### ② 双目标编译清单 `content/bundles.yaml`（彻底解耦 M0 夹具与正式世界）
```yaml
schema_version: 1
bundles:
  anping-demo:
    output: packages/content-schema/dist/anping-demo.bundle.json
    frozen_fixture: true
    packs:
      - anping_demo

  wuxia-world:
    output: packages/content-schema/dist/wuxia-world.bundle.json
    frozen_fixture: false
    balance_overrides:
      character:
        starter_node_id: anping_home
        respawn_node_id: anping_home
        max_learned_skills: 30
      economy:
        tuition_mode: per_level
        literacy_tuition_tiers:
          - { max_level: 20,  gold_cost: 40 }
          - { max_level: 40,  gold_cost: 120 }
          - { max_level: 60,  gold_cost: 350 }
          - { max_level: 80,  gold_cost: 800 }
          - { max_level: 100, gold_cost: 1600 }
          - { max_level: 120, gold_cost: 3000 }
          - { max_level: 255, gold_cost: 6000 }
    packs:
      - anping_town
      # - pack2_sects
      # - pack3_jianghu_finale
```
- **为何必须有 `balance_overrides`？（实码防踩坑 · 对齐下篇经济校准）**  
  [schemas.ts#L1647-L1662](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts#L1647-L1662) 强制校验 `balance.character.starter_node_id` 与 `respawn_node_id` 必须存在于 `bundle.nodes` 中。冻结夹具 `anping_demo` 没有 `anping_home` 节点，且需继续保持 M0 冻结经济单测不被破坏。在 `bundles.yaml` 允许**白名单字段级覆盖**（显式放行 `character.{starter_node_id, respawn_node_id, max_learned_skills}` 与 `economy.{tuition_mode, literacy_tuition_tiers}`），既保证 `anping_demo` 永远绿灯，又让 `wuxia-world` 零侵入切换出生点、武学槽上限与《读书识字》按级定额束脩表。
- **CLI 命令兼容**：
  - `pnpm content:lint` / `pnpm content:build` 默认遍历 `content/bundles.yaml` 校验并编译**全部目标**（支持 `--target wuxia-world` 单目标调试）；
  - 全部产物继续复用 [cli.ts#L266-L301](file:///D:/projects/wuxia-mud/packages/content-schema/src/cli.ts#L266-L301) 的 `writeBundleAtomic`（临时文件 + `fsync` + 原子 `rename`）与 `canonicalizeValue()` 确定性 `content_hash`。

---

### 1.2 跨包引用与“追加式补丁”合并协议（零改旧包即可接通新地图与新剧情）

当 Pack 2（`pack2_sects`）上线时，必须把 Pack 1 安平镇的 `anping_south_pond`（南郊柳塘）往南接通到 `central_crossroads`（中原驿道）、`anping_north_road`（北郊林道）往北接通到 `central_north_pass`（北境古道关口），或让 Pack 3 给 Pack 1 的县衙总捕头 `dlg_anping_constable_lei` 追加「领取寒鸦岭密图」对话选项。

**奥卡姆剃刀取舍**：
- **坚决否决**“直接回头硬改 `anping_town/maps.yaml` 写死 Pack 2 节点”——那样会令 Pack 1 失去独立可编译性，无法单独开关/裁剪 Pack 2；
- **坚决否决**“引入任意 JSON-Patch / 深度覆写 / 删除操作”——覆写和删除会产生隐蔽加载顺序 Bug，破坏可维护性；
- **唯一采用**：在内容包内支持**严格只增不改（Append-Only）**的两类声明式补丁文件 `patches.yaml`：

```yaml
# 示例：content/packs/pack2_sects/patches.yaml
node_patches:
  - target_node_id: anping_south_pond
    add_exits:
      - { dir: south, target: central_crossroads, label: 中原驿道 }
    add_npcs: []
  - target_node_id: anping_north_road
    add_exits:
      - { dir: north, target: central_north_pass, label: 北境古道 }

dialogue_patches:
  - target_dialogue_id: dlg_anping_constable_lei
    append_choices:
      - node_id: start
        choices:
          - id: claim_p3_bandit_map_1
            label: 打探「六岭匪寨」剿匪密图
            visibility_condition:
              all:
                - { type: stat, key: exp, op: ">=", value: 80000 }
                - { not: { type: has_key_item, item_id: key_p3_map_hanya } }
            next_node: p3_bandit_brief
    add_nodes:
      p3_bandit_brief:
        lines:
          - { text: "雷震山压低声音取出一卷火漆密图：「黑风六煞近来在寒鸦岭聚众作乱，侠士若有此胆魄，速往清剿！」" }
        choices:
          - id: accept_hanya_map
            label: 接下寒鸦岭密图
            end: true
            effects:
              - { type: give_item, item_id: key_p3_map_hanya, count: 1 }
```

**合并器的 5 条确定性铁律（编译期强校验，~45 行代码）**：
1. **严格按 `bundles.yaml` 声明的 `packs` 顺序合并**：所有基础实体先收集入表，再按序应用各包的 `node_patches` 与 `dialogue_patches`。
2. **绝不覆写、绝不删除**：若 `add_exits` 与目标节点既有出口 `dir` 冲突、或 `add_npcs` 与既有 NPC 重复、或 `append_choices` 与既有 `choice.id` 重复、或 `add_nodes` 与既有对话 `node_id` 重复，编译器**直接报 `L1_DUPLICATE_ID` 硬失败**。
3. **跨包目标必须存在**：`target_node_id` / `target_dialogue_id` / `node_id` 缺失时，直接报 `L2A_DANGLING_REF`。
4. **单向区域图不跨区硬拼**：各区域维持各自独立的 14 列 `ascii_layout`（如安平镇舆图、云台山舆图、寒玉山寨舆图），跨区出口由 `NodeExitDef` 与 `SHOW_MAP(scope: 'world')` / `fly_anchor` 衔接，无需改动旧区舆图坐标。
5. **合并后再跑全量校验**：所有补丁展开成最终扁平 `ContentBundle` 后，统一送入 `validateContentBundle()`，对运行期引擎与前端**完全透明（0 额外运行期复杂度）**。

---

### 1.3 ID 命名空间前缀规范（防冲突、易检索、对 AI 友好）

| 实体类别 | 统一命名正则与前缀规则 | Pack 1/2/3 正例 | M0 冻结豁免白名单（向后兼容旧档） |
|---|---|---|---|
| **区域 `region_id`** | `<region_slug>`（全小写蛇形） | `anping_town`, `yuntai_mount`, `hanmei_peak`, `jianlu_valley` | `anping_town` |
| **场景 `node_id`** | `<region_prefix>_<room_slug>` | `anping_home`, `yuntai_hall`, `hanmei_cliff`, `liuling_hanya` | `anping_west`, `anping_inn`, `anping_north_road` |
| **轻功锚点 `anchor_id`** | `anchor_<node_id>` | `anchor_anping_west`, `anchor_yuntai_foot` | `anchor_anping_west` |
| **NPC `npc_id`** | `npc_<region_or_pack>_<slug>` | `npc_anping_scholar_gu`, `npc_yuntai_songfeng` | `npc_wu_instructor`, `npc_evil_ruffian`（Pack 1 承接） |
| **对话 `dialogue_id`** | `dlg_<去掉 npc_ 后的主体>`（1:1 映射） | `dlg_anping_scholar_gu`, `dlg_yuntai_songfeng` | `dlg_wu_instructor`, `dlg_evil_ruffian` |
| **门派 `sect_id`** | `sect_<slug>` | `sect_xuanzhen`, `sect_bagua`, `sect_lingxue` | `sect_none`, `sect_xiaoyao` 及既有 6 派 |
| **基础功 `skill_id`** | `basic_<slot_or_weapon>` / `skill_literacy` | `basic_sword`, `basic_blade`, `basic_staff`, `basic_whip` | `content/core/basic-skills.yaml` 全量 |
| **门派/江湖武学 `skill_id`** | `skill_<sect_or_origin>_<slug>` | `skill_xuanzhen_liangyi_fist`, `skill_xiaoyao_pojun_fist` | `skill_guiyuan_force`, `skill_qingfeng_sword` |
| **绝招 `active.id`** | `act_<skill_short>_<move>` | `act_hanmei_diangxing`, `act_bagua_bafang_slash` | 既有 M0 绝招 ID |
| **普通物品 / 关键信物** | `item_<cat>_<slug>` / `key_<p1\|p2\|p3\|pN>_<slug>` | `item_food_osmanthus_cake`, `key_p3_stele_xuanzhen` | `content/core/common-items.yaml` 全量（`item_steamed_bun` 等）及 `key_wuguan_badge` |
| **剧情标记 / 变量 / 传闻** | `flag_<p1\|p2\|p3\|pN>_<slug>` / `var_<p1\|p2\|p3\|pN>_<slug>` / `rumor_<p1\|p2\|p3\|pN>_<slug>` | `flag_p1_tailor_glasses_done`, `var_p1_bounty_streak`, `rumor_p1_sword_valley` | 既有 M0 标记（`flag_got_wuguan_starter` 等） |

> **关键收益（三篇统一短前缀）**：跨三篇总纲统一锁定短包前缀 **`p1 / p2 / p3 / pN`**（彻底消除 `anping_` / `pack3_` / 无前缀混用），新物品统一 `item_<cat>_<slug>`，门派武学统一 `skill_<sect>_<slug>`，可从根源消灭“两个支线作者同时随手写 `flag_done` 或重名物品导致线上存档串态”的长周期维护灾难。

---

### 1.4 包体与缓存解耦方案：守住 `< 150 KiB` 代码包 + 承载百人百功纯离线世界

#### ① 问题量化（基于 `v0.1.1` 一手实测）
- 当前 `dist-pwa/assets/index-DUT1FFaT.js` = `467,068 B` raw / `150,030 B` GNU `gzip -9`；`index-n8EyBhwo.css` = `3,051 B` GNU `gzip -9`；合计 **`153,081 B`（`149.49 KiB < 150.00 KiB`）**，余量仅 **`519 B`**。
- 其中被 [vite.config.ts#L45-L151](file:///D:/projects/wuxia-mud/apps/mobile-web/vite.config.ts#L45-L151) 内联进 JS 的 M0 极简包 `anping-demo.bundle.json`（仅 3 节点 2 NPC）就独占 **`63,983 B` raw / `13,655 B`（`13.33 KiB`）gzip-9**！
- 推演内容扩充体量：
  - Pack 1（12 节点 / 15 NPC / ~35 物品）：预计 `~160–220 KiB` raw / **`~35–50 KiB` gzip-9**；
  - Pack 1+2（25 节点 / 34 NPC / ~30 武学）：预计 `~350–450 KiB` raw / **`~75–105 KiB` gzip-9**；
  - Pack 1+2+3（44 节点 / 59 NPC / 49 门武学 / ~85 物品）：预计 `~650–900 KiB` raw / **`~140–210 KiB` gzip-9**。
- **结论**：继续把内容 JSON 内联进 `index-*.js` 在 Pack 1 首日即会击穿 `150 KiB`，且每改一个错别字都要重下整个 React+Engine JS 并重新走 V8 JS 解析，**必须在 M1 立项首波完成代码包与内容数据包解耦**。

#### ② 极简解耦落地设计（复用既有 Workbox SRI，零自研下载器）

1. **构建期分离发射（改造 [vite.config.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/vite.config.ts) ~40 行）**：
   - 新增 Vite 插件 `emitPrevalidatedWorldBundlePlugin()`：
     1) 读取 `packages/content-schema/dist/wuxia-world.bundle.json`（已在 `pnpm content:build` 通过全量 L1/L2a 校验，客户端继续 100% Tree-Shake 掉 Zod 与 `schemas.ts`）；
     2) 做**单步无损去重**（仅将 `regions[].nodes` 去重为 `node_ids` 引用数组，消除 `regions[].nodes` 与顶层 `nodes[]` 约 25% 原始体积重复；不再需要脆弱的管道符/制表符手工拼串）；
     3) 用 `bundle.content_hash.slice(0, 12)` 作为内容哈希文件名，通过 Vite `this.emitFile({ type: 'asset', fileName: 'content/wuxia-world.<hash12>.json', source })` 发射到 `dist-pwa/content/` 与 `dist-cap/content/`；
     4) 通过 `transformIndexHtml` 自动向 `index.html` 注入 1 行并发预加载提示：
        ```html
        <link rel="preload" href="./content/wuxia-world.<hash12>.json" as="fetch" crossorigin="anonymous" />
        ```
     5) 虚拟模块 `@wuxia/content-schema/world-loader` 仅向前端 JS 导出一个极小异步函数 `loadWorldRegistry(): Promise<ContentRegistry>`（`< 0.4 KiB` gzip）——拉取 `./content/wuxia-world.<hash12>.json`、还原 `regions[].nodes`、调用 `createContentRegistry()` 并冻结缓存。
2. **原生 Workbox 预缓存 + 逐字节 SRI + 4 MiB 安全天花板（防静默漏缓存）**：
   - 现有 [vite.config.ts#L331-L344](file:///D:/projects/wuxia-mud/apps/mobile-web/vite.config.ts#L331-L344) 的 `globPatterns: ['**/*.{js,css,html,json,webmanifest}']` **原生包含 `.json`**，且既有 `manifestTransforms` 会自动为 `content/wuxia-world.<hash12>.json` 写入 `integrity: "sha256-..."`；
   - **关键防坑（`M1-PLAN-E-07`）**：Workbox 默认 `maximumFileSizeToCacheInBytes` 为 `2 MiB`（`2,097,152 B`），一旦未来 `Pack N` 未压缩 JSON 略超 `2 MiB`，Workbox 会**静默跳过预缓存而不报构建错误**，导致离线白屏！因此在 `vite.config.ts` 的 `workbox` 配置中必须显式写明 **`maximumFileSizeToCacheInBytes: 4 * 1024 * 1024`（`4 MiB`）**，并在 `scripts/check-pwa-artifacts.mjs` 硬断言 `content/wuxia-world.<hash12>.json` **必存在于 `dist-pwa/sw.js` `precacheAndRoute` 清单内**且 `sha256` 逐字节 `0` 误差；
   - **彻底免疫 `PWA-AUD-01` CDN 错位投毒**：因为文件名自带 `<hash12>`，且 `index.html`、`index-<hash>.js`、`wuxia-world.<hash12>.json` 三者在 `sw.js` 均受 `sha256` SRI 原子绑定，任一文件在 GitHub Pages CDN 上错位吐旧，SW `install` 直接原子回绝并保留旧版可用缓存。
3. **双模 Store 异步启封、弱网容错与 Capacitor 无缝兼容（`M1-PLAN-E-04`）**：
   - **实码断层直面**：当前 [gameStore.ts#L106](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L106)、[#L356-L358](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L356-L358) 与 [#L1328](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1328) 在模块顶层同步构造 `gameStore` 且假定 `registry` 恒非空；[App.tsx#L25](file:///D:/projects/wuxia-mud/apps/mobile-web/src/App.tsx#L25) 与 [#L83](file:///D:/projects/wuxia-mud/apps/mobile-web/src/App.tsx#L83) 首帧亦尚无 `!s.booted` 守卫。M1 解耦内容 JSON 时按以下精确契约演进：
     1) **双模注入零破单测**：`createGameStore(adapter, initialRegistry?: ContentRegistry, loadRegistryFn?: () => Promise<ContentRegistry>)`——Vitest / CLI 单测显式传入同步 `initialRegistry` 时 `registry` 立即可用，现有全部 23+ 前端测试零改动零 HTTP Mock；生产入口不传 `initialRegistry` 时，`GameStoreState` 持 `registry: ContentRegistry | null` 与 `bootError: string | null`，由 `boot()` 并发执行 `Promise.all([loadRegistryFn(), adapter.initEnv(), adapter.loadPreferences()])` 后再 `adapter.listSlots(reg)`，成功置 `{ booted: true, registry: reg, bootError: null }`；
     2) **首帧守卫与弱网断网重试闭环**：`App.tsx` 将 `useEffect` 守卫收紧为 `if (!s.booted && !s.bootError) void s.boot();`（断绝弱网首启失败时陷入无限重拉循环），并在 `if (!s.registry)` 提前返回极简纯文字页：正常态呈现 `< 30 ms` 的 `展卷中……`；遇首次冷装弱网拉取失败（`bootError !== null`）时显示清晰原因与 `>= 44px` 纯文字 **`[重新展卷]`** 按钮供用户一键重试；
     3) **零运行期懒分片 404**：一旦 `boot()` 完成，整局游玩 100% 走内存冻结的 `ContentRegistry`（`O(1)` 同步 `Map` 查询），**游玩期间依然保持 `0` 网络请求、`0` 懒分片 404 风险**；
   - **零外部联网守卫**：CI 静态扫描 `apps/mobile-web/src/` 确保 `fetch()` 仅允许调用编译期注入的相对路径常量 `WORLD_BUNDLE_URL`（`./content/wuxia-world.<hash12>.json`），严禁任何外域 `http://`/`https://` 请求，继续保持 100% 纯离线、零埋点、零账号合规底线；
   - **Capacitor（`dist-cap`）**：Android WebView 通过本地 `https://localhost/` 资产加载器直接秒读 APK 内的 `content/wuxia-world.<hash12>.json`，`0 sw.js`、纯离线 `< 5 ms`；
   - **Vitest / CLI 测试**：在 Node 环境直接经 `@wuxia/content-schema/bundle` 同步导入 JSON（`loadAnpingDemoRegistry()` / `loadWorldRegistrySync()`），无需任何 HTTP Mock。
4. **额外红利（消除脆弱工程债）**：
   - 将 `13.33 KiB` 内容 JSON 抽离后，前端代码包 `dist-pwa/assets/*.{js,css}` 将立即从 `149.49 KiB` 回落至 **`~136 KiB`（腾出 `~14 KiB` 余量）**！
   - 这让我们不仅能轻松容纳 M1–M3 商店/锻造/悬赏/终局卷轴等新 UI 代码，还可在 M1 评估**逐步撤除 [vite.config.ts#L229](file:///D:/projects/wuxia-mud/apps/mobile-web/vite.config.ts#L229)（`wuxia-react-client-esm-treeshake`）中依赖 React 19 内部压缩变量名的正则 Tree-Shake Hack**（前提是撤除后仍实测 `< 150 KiB`，显著降低未来升级 React 19 小版本的维护风险！）。
5. **双预算分级门禁（奥卡姆剃刀：过早拆分区域 JSON 是反模式）**：

| 计量维度 | 统计对象 | 门禁红线（GNU `gzip -9`） | 何时考虑再拆分 |
|---|---|---|---|
| **① 代码与 UI 运行时预算** | `dist-pwa/assets/*.{js,css}` | **严格 `< 150.00 KiB`（`153,600 B`）**，CI 硬拦截 | 永不放宽；逼近 `145 KiB` 时优先审视无用依赖与冗余样式 |
| **② 世界内容数据预算** | `dist-pwa/content/wuxia-world.*.json` | Pack 1 `<= 60 KiB`<br/>Pack 2 `<= 120 KiB`<br/>Pack 3 `<= 250 KiB`<br/>Pack N `<= 400 KiB` | **未达 `400 KiB` gzip-9（约 200+ 节点 / 300+ NPC）前坚决不拆按区懒加载 JSON**——单文件可保同步 `ContentRegistry` 零异步传染、零跨区查询断层、零分片 404；原生 `JSON.parse()` 解析 `1.5 MiB` 文本在千元安卓机亦 `< 15 ms` |

---

## 二、长期维护与存档永不损毁演进契约

### 2.1 发布实体 ID 永不破坏铁律与别名表

对所有已发版内容（自 `v0.1.0` 起）确立**“增而不删、改名留别名”**三条硬纪律：
1. **已发布实体 ID 不可静默重命名或删除**：`node_id`、`npc_id`、`skill_id`、`item_id`、`sect_id`、`flag_*`、`var_*` 一经合入 `main` 发布，即成为玩家本地 IndexedDB 与外部 `WXM1` 密令的持久化外键。
2. **显示文案可随时自由打磨**：只要保持 `id` 不变，NPC 姓名、门派雅号（如 `sect_xuanzhen` 显示名从 `玄真观` 改为 `两仪道观`）、房间描述、招式文风可任意迭代，**老存档 100% 无感自动更新为新文案**。
3. **万不得已合并/重构 ID 时启用 `deprecated_id_aliases`**：在 `content/core/aliases.yaml`（默认空表，编译入 `ContentBundle`）登记映射（如 `nodes: { old_node: new_node }`、`items: { old_item: new_item }`），由读档自愈层自动无损重写，且在至少 3 个大版本内不得移除旧映射。

### 2.2 读档后置内容自愈层：`reconcileStateWithRegistry()`（闭环跨 Pack 升级安全）

现有 [save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts) 的 `deserializeSaveEnvelope()` 仅验证**数据结构合法性**，尚未处理**旧存档遇到新版世界内容变化**的场景（例如：`v0.1.1` 玩家存盘在 `anping_demo`，升级 `v0.2.0` 加载 `anping_town`；或未来某次改版重构了一段对话节点）。

**极简架构**：在 `packages/engine/src/save.ts` 新增一个纯函数（~90 行，100% 确定性、幂等）：

```ts
export interface ReconcileResult {
  readonly state: GameState;
  readonly migratedIds: number;
  readonly notices: string[];   // 仅在发生实质修复时返回温和武侠提示，无事则空数组
}

export function reconcileStateWithRegistry(
  rawState: GameState,
  reg: ContentRegistry,
): ReconcileResult
```

**统一调用点**：仅在 `gameStore.ts` 的 `enterPlayingWithState()` 与 `apps/cli-runner` 的 `load` / `import` 入口调用一次，执行 **7 项确定性自愈与回填规则**：

| 序号 | 异常场景（旧档 vs 新内容包） | 确定性自愈策略 | 玩家可见提示 / 资产保护 |
|---:|---|---|---|
| 1 | `deprecated_id_aliases` 命中旧 ID | 按表重写 `currentNodeId`/`homeNodeId`/`previousNodeId`/`visitedNodeIds`/行囊/信物/已学与已配武学/装备/`sectId`/`teacherId`/`npcOverrides` | 静默无缝过渡，零资产损失 |
| 2 | `currentNodeId` 在新版世界已不存在 | 回迁至 `reg.balance.character.respawn_node_id`，清空 `previousNodeId = null` 并写入 `visitedNodeIds`；`homeNodeId` 缺失同步重置 | 「旧地风貌已改，已为你安顿回安平镇。」 |
| 3 | `activeDialogue` 指向已重构的对话/节点，或该 `npcId` 已迁至其他房间（例如 `v0.1.1` 在 `anping_west` 与周教头对话中存盘，升至 Pack 1 后周教头迁入 `anping_wuguan`） | 安全清空 `activeDialogue = null`，玩家平稳落回当前探索房间 | 「先前的谈话因江湖更迭而中断。」（绝不卡死对话态或隔空对话） |
| 4 | `activeCombat` 指向已移除的 `enemyId` | 安全结束 `activeCombat = null`，**零气血惩罚、零死亡判定** | 「旧战局因版本更迭已自动收兵。」 |
| 5 | `offlineSession` 指向已移除的 `skillId` | 若为 `practice` 且武学缺失，安全清空 `offlineSession = null` | 「闭关演练因武学更订提前收功。」 |
| 6 | 装备/行囊/信物/已学或已配武学存在无别名的缺失 ID；或纯武侠收口后旧档残留 `sect_tianshi`/`sect_wanshou`（**显式豁免自铸神兵 `M1-PLAN-E-03`**） | ① **显式豁免 `itemId === state.player.customWeapon?.id`**（仅校验 `CustomWeaponSpec` 字段范围合法，绝不误卸或隔离玩家自铸神兵）；② 其余缺失槽位安全卸下为 `null`，不可解析的行囊/信物/武学条目隔离暂存至 `state.extensions.quarantined_v1`（回滚或重装对应 Pack 时自动还原）；③ 异常废除门派回退为 `sect_none`；④ **未知 `flags` / `vars` / `extensions` 100% 原样保留**；⑤ 末尾统一调用 `syncPlayerDerivedCaps(state, reg)` 重算上限与三层血条合法性 | 不丢失任何铜钱、经验、潜能、自铸神兵、合法武学与信物，回滚亦零损毁 |
| 7 | `WXM1` 密令导入的 `state.rumors` 含被剥离的空串 `text: ''`（`M1-PLAN-E-02`） | 遍历 `state.rumors`，对 `text === ''` 的条目按 `reg.rumorTextById.get(r.id)` 无损回填静态中文传闻全文（保留自定义/非空原文） | 静默 100% 无损还原，支撑终盘 `WXM1 <= 3,000` 字符红线 |

> **自铸神兵跨模块读取统一契约（`M1-PLAN-E-03`）**：自铸神兵统一挂载在 **`PlayerState.customWeapon?: CustomWeaponSpec | null`**（及重铸待定 `PlayerState.pendingCustomWeapon?: CustomWeaponSpec | null`，固定 `id: 'custom_weapon_player'`），从而让全仓 25+ 处仅接收 `(player: PlayerState, reg: ContentRegistry)` 的 `derivePlayerStats` 签名 **100% 零破坏**；`@wuxia/engine` 导出统一查询函数 `resolvePlayerItemDef(player, reg, itemId)` 供 `stats / combat / effects / queries` 复用，并由 `selectInventoryTextList` 直接输出含已穿戴神兵的 `equippedEntries` 视图，消除 [PureTextOverlaySheet.tsx#L740](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L740) 裸调 `registry.getItem(itemId)` 漏显神兵的风险。

> **关键不变量**：`reconcileStateWithRegistry` 绝不修改原始 `slots_bak` 备份；并且只有在玩家继续操作触发常规自动存盘时才写回，彻底避免“读档即破坏备份”。

### 2.3 两级 `SaveEnvelope` 演进契约与 `WXM1` 3,000 字符护栏

| 演进层级 | 适用场景 | `schema_version` 策略 | 强制工程要求 |
|---|---|---|---|
| **Tier 1：零升版可选字段扩展（优先，覆盖 90% 迭代）** | 为 `GameState` / `PlayerState` / `LearnedSkillState` 新增可选字段（如 `v0.1.1` 的 `restCooldownUntilSec?`，以及 M1–M3 的 `PlayerState.teacherId?`、`PlayerState.customWeapon?`、`PlayerState.pendingCustomWeapon?`、`LearnedSkillState.tuitionPaidLevel?`、`RumorEntry.status?`、`GameState.cooldowns?`、`GameState.bounty?`、`GameState.completedEndings?`） | **保持 `schema_version: 1` 不变** | ① 引擎读取处必须提供确定性默认值（`?? null / {} / 0`）；<br/>② [state-utils.ts](file:///D:/projects/wuxia-mud/packages/engine/src/state-utils.ts) `cloneState()` 必须同步显式深拷贝（防 `v0.1.1` 曾踩过的漏拷缺陷复发）；<br/>③ [save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts) `isValidCoreGameState()` 仅在字段 `!== undefined` 时严格校验其结构；<br/>④ 未启用该字段时序列化省略，不膨胀老存档与 `WXM1` 体积 |
| **Tier 2：破坏性结构变更（极少使用）** | 修改既有必填字段类型、拆分核心嵌套对象、改变不可兼容语义 | **`CURRENT_SAVE_SCHEMA_VERSION += 1`**（如 `1 -> 2`） | ① 在 `save.ts` `DEFAULT_MIGRATIONS[1]` 注册纯函数迁移器（`v1 -> v2`，永不删除历史迁移器，串行链 `v1 -> v2 -> ... -> vN`）；<br/>② 新增冻结历史夹具 `packages/engine/tests/fixtures/saves/save-v1.json` 纳入 CI 永久回归；<br/>③ 高版本存档在旧版客户端继续受 `UNSUPPORTED_FUTURE_VERSION` 只读锁保护（[storage.ts#L285-L290](file:///D:/projects/wuxia-mud/apps/mobile-web/src/platform/storage.ts#L285-L290) 绝不覆写） |

- **`ENGINE_VERSION` 与全仓版本号单一真理源**：修复当前 [save.ts#L13](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L13) 手写 `'0.1.0'` 与根 `package.json` `'0.1.1'` 漂移的问题——在引擎单测中加 10 行断言强制校验 `rootPkg.version === contentSchemaPkg.version === enginePkg.version === mobileWebPkg.version === ENGINE_VERSION`（零引入复杂构建插件，同时保障 `v0.1.2` 注入的 `__APP_VERSION__` 与存档 `engine_version` 永远一致）。
- **`WXM1` 密令 `<= 3,000` 字符长期守卫与静态传闻剥离回填契约（微信单条消息安全上限 · `M1-PLAN-E-02`）**：
  - **实测风险揭示**：当前 `v0.1.1` 实测 `wxm1Length = 1,033` 字符（[viewport-smoke.mjs](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/viewport-smoke.mjs)），但 [state-types.ts#L116](file:///D:/projects/wuxia-mud/packages/engine/src/state-types.ts#L116) 的 `RumorEntry` 将完整中文描述写入 `state.rumors`；按 [save.ts#L452](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L452) 同口径（`raw deflate-9 + Base64URL`）对含 30 条真实中文传闻的 Pack 3 终盘满档实测：若保留 `rumors[].text`，仅 30 条传闻就占 **`2,476` 字符**，令整份 `WXM1` 飙升至 **`5,580` 字符**（击穿 `MAX_WXM1_LENGTH = 3,000` 红线）！
  - **零升版无损压缩四条护栏（实测立降至 `~2,350–2,917 <= 3,000` 字符）**：
    1. **静态传闻文本剥离与回填（核心）**：`createContentRegistry()` 编译加载期预建 `rumorTextById: ReadonlyMap<string, string>`（L2a 强制同 `rumor_id` 文案唯一）；`encodeSaveCode(state, { contentHash, savedAtIso, rumorTextById? })` 导出密令时，凡 `r.text === rumorTextById?.get(r.id)` 的静态传闻一律置 `text: ''`（仅保留 `id` 与非默认 `status: 'resolved'`），30 条传闻由 `2,476` 字符骤降至 **`180` 字符**（立省 `2,296` 字符）；读档/导入时由 `reconcileStateWithRegistry()` 规则 7 无损回填 `text`（**本地 IndexedDB 存档仍完整保留全文**）；
    2. **省略默认可选键**：`encodeSaveCode()` 剥离 `recentLogs: []` 并省略 `npcOverrides` 中 `killed: false` / `defeatedCount: 0` 与 `rumors` 中默认 `status: 'active'` 等零值可选键，令 Pack 3 终盘满档进一步稳落 **`~2,350` 字符**（余量 `> 600` 字符）；
    3. **`combatReplays` 永不入档**：战报回放继续严格保留在前端内存，永不写入 `GameState` 与 `WXM1`；
    4. **自铸神兵紧凑参数化**：`PlayerState.customWeapon` 仅存 `~120 B` 的 `CustomWeaponSpec`（`{ id, baseName, weaponType, prefixTier, infixKind, infixTier, suffixStat, suffixTier, reforgeCount }`），绝不把大段描述文本存进存档。

---

### 2.4 扩展边界与奥卡姆剃刀红线：声明式原语 vs 禁止内嵌脚本

随着剧情与玩法扩充，架构最容易腐化的时刻就是“觉得 YAML 表达不了某个小需求，于是顺手加了个表达式解析器或脚本钩子”。本架构立下**明确、可审计的边界铁律**：

#### ① 声明式 AST 原语准入 4 准则（硬封顶：`Condition <= 15` / `Effect <= 22`；三篇合规划为 `14 / 21`）
任何新增的 `ConditionExpr` 或 `EffectExpr` 必须**同时满足全部 4 条**，否则不得进入 Schema：
1. **跨场景复用性**：至少被 **2 个及以上独立任务/系统/内容包**复用；单一一次性彩蛋优先拆解为现有 `flag + var + narrative` 组合。
2. **100% 编译期可静态校验**：凡涉及 `node_id` / `npc_id` / `skill_id` / `item_id` / `sect_id` / `rumor_id` 的字段，必须同步在 [schemas.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts) `validateConditionRefs` / `validateEffectRefs` 补齐引用检查。
3. **100% 确定性**：只读/写 `GameState`（随机数一律走 `state.rngState`，时间一律走 `state.virtualTimeSec`），严禁 `Date.now()`、`Math.random()` 或任何外部 I/O。
4. **可自动翻译为人话**：新增 `ConditionExpr` 必须同步在 [conditions.ts](file:///D:/projects/wuxia-mud/packages/engine/src/conditions.ts) `explainConditions()` 提供自然武侠中文锁标说明（如 `需拜入【两仪道观】`、`冷却尚余 2 时辰`）。

**三篇总纲合并后的全量 AST 原语清单（严丝合缝对齐上、下两篇，零超限、零重复定义）**：

| AST 类别 | 现网 M0/v0.1.1 基线（[types.ts#L130-L171](file:///D:/projects/wuxia-mud/packages/content-schema/src/types.ts#L130-L171)） | M1+ 准入新增清单（含来源总纲） | 终态总量 / 封顶红线 |
|---|---|---|---|
| **叶子 `ConditionExpr`**<br/>*(不含逻辑组合 `all/any/not`)* | 10 种：`stat`, `stat_ratio`, `skill`, `has_item`, `has_key_item`, `flag`, `var`, `sect`, `gender`, `npc_killed` | **+4 种**：`has_rumor`（上篇·传闻蛛网）、`npc_defeated`（上篇·复用 `defeatedCount`）、`cooldown_ready`（下篇·虚拟时钟冷却）、`teacher`（下篇·门派升拜阶梯）<br/>*（另 `StatKey` 增 1 派生键 `'realm_index'`，不占新 AST 类型）* | **`14 / <= 15`** |
| **`EffectExpr`** | 14 种：`narrative`, `add_stat`, `set_stat`, `heal_pct`, `give_item`, `remove_item`, `set_flag`, `add_var`, `set_var`, `learn_skill`, `add_rumor`, `start_combat`, `teleport`, `rest_inn` | **+7 种**：`resolve_rumor`（上篇·传闻收束）、`random_branch`（下篇·确定性随机义工/垂钓）、`advance_time`（下篇·饮酒快进时辰）、`mark_cooldown`（下篇·冷却落标）、`join_sect`（下篇·拜师换师）、`clear_combat_status`（下篇·解毒丹清战中状态）、`trigger_ending`（上/下篇·终局卷轴结算） | **`21 / <= 22`** |

#### ② 三类需求的正确落点划分（拒绝“万物塞进 YAML”与“万物硬编码进引擎”）

| 需求类型 | 正确落点 | 实例 | 明确禁止的反模式 |
|---|---|---|---|
| **静态剧情、多态对白、换物奇遇、门派拜师条件、室内外探索与暗格** | **100% Content-as-Data YAML**（复用既有 + 少量准入原语） | 10 条连锁换物奇遇、NPC 随境界/道德变对白、雪崖剑碑参悟、六碑集齐检测 | 禁止在 `engine.ts` 里写 `if (npcId === 'npc_tailor_sun')` 剧情硬编码 |
| **需要数值算法、动态生成或状态机流转的系统机制** | **小型独立 TypeScript 引擎模块 + 强类型 `GameCommand` + YAML 参数表** | `shop.ts`（`BUY_ITEM / SELL_ITEM`）、`cultivation.ts`（`STUDY_MANUAL`）、`bounty.ts`（`ACCEPT_BOUNTY / ABANDON_BOUNTY`）、`forge.ts`（`FORGE_CUSTOM_WEAPON / REFORGE_CUSTOM_WEAPON / RESOLVE_REFORGE`）、`combat.ts`（有限声明式战中状态数组；且 `effects.ts` `checkItemUseEffectiveness` 在战中存在对应负面状态时放行 `clear_combat_status` 解毒丹，脱战满血仍拦截防误服） | 禁止在 YAML 里拼写算术公式字符串（如 `expr: "hp * 0.3 + str * 2"`）或在纯函数引擎中弹 `window.prompt` |
| **通用图灵完备脚本 / 动态代码执行** | **永久禁止（硬红线）** | — | **严禁引入** `eval` / `new Function` / Lua / QuickJS / WASM 脚本 VM / Handlebars 逻辑模板 / 节点化流图字节码（会直接摧毁安全 CSP、L2a 静态检查、确定性回放与 `< 150 KiB` 包体） |

- **引擎模块化与可维护性约束**：`packages/engine/src/` 新增子系统一律单文件职责单一（如 `shop.ts`、`bounty.ts`、`forge.ts`），单文件建议 `<= 600–800 LOC`，零 DOM / 零 React / 零 Node `fs` 依赖，引擎总测试覆盖率长期稳守 **`Lines >= 85%`**。

---

## 三、自动化内容质检与回归防线（L1 / L2a / L2b / L3）

> **跨三篇统一四级分层口径（`M1-PLAN-E-06`）**：全仓统一以本文 **`L1`（结构/格式/命名空间/视口字数）→ `L2a`（引用/图论连通/防软锁/传闻唯一性）→ `L2b`（数值经济/防套利/洁净室/零图形/纯武侠）→ `L3`（黄金回放/历史存档矩阵/视口与 SRI 烟测）** 作为唯一分层命名标准。

随着节点涨到 **44 节点**、NPC 涨到 **59 位**、对话选项涨到数百条，**人工通读 YAML 必漏死路与数值漏洞**。本架构将质量守卫固化为 4 级分层自动化门禁，全部可一键在本地 WSL 与 GitHub Actions 执行：

```mermaid
flowchart TD
    L1["L1 静态格式与视口约束（毫秒级 · content:lint）\nZod 严格模式 · 禁图形字段 · ID 唯一与命名空间\n14 列纯全角舆图 · 关键词 >=4 汉字 · 手机文案字数上限"]
    L2A["L2a 引用、图论连通性与防软锁（毫秒级 · content:lint）\n零悬空引用 · 徒步/传送全节点可达(禁含fly_anchor)\n对话必有出口 · 传闻文案唯一 · 门派师承防断学"]
    L2B["L2b 数值经济曲线、洁净室与零图形（秒级 · content:balance-check & check:*）\n复调 engine formulas 验战力边界 · 禁商店/当铺无限套利\n洁净室专名黑名单 · 零图形零 Emoji · 纯武侠无魔法校验"]
    L3["L3 确定性回放、存档迁移与真机视口（10–60 秒 · test & test:viewport）\nM0 冻结回放 + 各 Pack 固定种子黄金通关 · WXM1 <= 3000\n历史版本存档矩阵迁移自愈 · 360x780@2x 截图/烟测 · 双包体与逐字节 SRI"]

    L1 --> L2A --> L2B --> L3
```

### 3.1 L1：Schema、命名空间与手机视口文案预算（构建即拦截）

在现有 [schemas.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts)（Zod 严格模式、`scanForbiddenGraphicFields`、`validateProseTemplatePlaceholders`、`validateAsciiLayout`、`validateNodeInlineInspectables`）基础上，M1 追加 3 项确定性 L1 校验：

1. **命名空间前缀校验（`L1_NAMESPACE_VIOLATION`）**：对非冻结包（`frozen_fixture !== true`），核查全部新实体 ID 符合 §1.3 前缀规约（含 `flag_<p1|p2|p3|pN>_*` / `var_<p1|p2|p3|pN>_*` / `rumor_<p1|p2|p3|pN>_*`），杜绝跨包撞名。
2. **Pack 依赖序校验（`L1_PACK_DEPENDENCY_UNMET`）**：验证每个 `pack.yaml` 的 `requires` 均在 `bundles.yaml` 中先序加载，且所有 `node_patches`/`dialogue_patches` 严格只增不覆写。
3. **360×780 手机视口文案与密度双级门禁表（`L1_VIEWPORT_TEXT_BUDGET`，跨三篇唯一真相源）**：
   - **唯一计量口径**：下表全部字数阈值统一按 [schemas.ts#L1027](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts#L1027) 既有导出函数 **`codePointLength(text)`**（可见 Unicode 码点数，含标点；短名称中与 `countHanzi` 一致，长句含标点更贴近 360px 折行实宽）计量；`ascii_layout` 仍严格按 `isPureFullwidthCodePoint` 全角列计；内联关键词间距（`E_R2_03`）与含 `{weapon}` 占位符的招式模板（`Gate-M1`）沿用 `countHanzi` 计量，消除跨文档歧义：

| 校验字段 / 密度指标 | Warning（推荐线 · 提示审校） | Error（阻断线 · 构建硬失败） | 移动端 `360×780` 依据 |
|---|---|---|---|
| `node.name` / `skill.name` / `active.name` | — | **`> 8` 字符** | 顶栏/招式芯片 `21px` 单行不折行 |
| `ascii_layout.cells[].label` | — | **`> 4` 字符** | 渲染 `【label】` `<= 6` 全角列，严守 14 列舆图 |
| `exit.label` / `npc.name` | — | **`> 6` 字符** | 快捷行单行按钮防溢出 |
| `item.name`（含自铸神兵 `<前缀>·<名>`） | — | **`> 10` 字符** | 行囊/装备栏列表单行对齐 |
| `dialogue.choice.label` | — | **`> 24` 字符** | 对话选项按钮至多 2 行，触控清晰 |
| `node.desc`（单房正文） | **`> 120` 字符** | **`> 160` 字符** | 配合 1–3 个内联景物一屏可读 |
| `node.brief_desc`（复访简述） | **`> 32` 字符** | **`> 45` 字符** | 复访模式至多 2 行不挤占战报/反馈区 |
| `dialogue.lines[].text`（单条台词） | **`> 75` 字符** | **`> 100` 字符** | 手机窄屏每拍 3–5 行最佳阅读节奏 |
| 单房 `inline_inspectables.length` | — | **`> 3` 个** | 保证同段相邻关键词间距 `>= 4` 汉字且不杂乱 |
| 单房 `exits.length`（含 `patches.yaml` 合包后） | — | **`> 4` 个** | 严守四正方向直觉，永不触发 `CROWD_FOLD_THRESHOLD` 折叠 |
| 单房常驻 `npcs.length`（无 `spawn_condition`） | **`> 3` 人** | **`> 4` 人** | 避免首屏人物行折叠；Pack 1/2/3 目标 `<= 3` 人 |

### 3.2 L2a：跨引用、图论连通性与防软锁校验（构建即拦截）

在现有 `L2A_DANGLING_REF` 与 `L2A_SLOT_MISMATCH` 基础上，M1 在 `packages/content-schema/src/validators/graph.ts`（纯算法，零外部依赖，~200 行）补齐 **6 项硬核防软锁校验**：

| 校验代码 | 算法与不变量 | 拦住的真实灾难场景 |
|---|---|---|
| **`L2A_GRAPH_UNREACHABLE`** | 从 `starter_node_id` **仅沿 `exits` 与可触发 `teleport` 做结构化 BFS（严格排除 `fly_anchor`！** 因 M1 轻功飞渡限已访节点，纳为边会漏检孤岛；含带条件隐藏出口，其解锁信物另由 `L2A_UNOBTAINABLE_KEY` 保障），断言 `visited.size === bundle.nodes.length` | 写了新房间/新秘境却忘在外部节点补 `node_patches.add_exits`，即便该房配了 `fly_anchor` 玩家也永远无法初访解锁 |
| **`L2A_GRAPH_TRAP_NODE`** | 从所有节点向 `respawn_node_id` **仅沿 `exits` 与可触发 `teleport` 做反向可达校验（同样严格排除 `fly_anchor`！** 剔除终局触发节点），断言每个节点在 **0 内力、未满 30 级轻功** 状态下仍存在安全离开路径 | 复现原版 RMXP-Hero 铸剑谷无出口死档，或单向跳崖落点无回程导致低轻功/空内力玩家永久困死 |
| **`L2A_EXIT_ASYMMETRY`**（Warn / Opt-In Err） | 对非 `one_way: true` 的出口 `A -> B`，核查 `B.exits` 中存在指向 `A` 的返程出口 | 手工写 YAML 漏写返程出口，玩家走一步回不了头 |
| **`L2A_DIALOGUE_NO_EXIT`** | 对每段 `DialogueDef` 的每个可达对话节点做反向 BFS，断言至少能抵达 1 个 `end: true` 或 `start_combat` / `teleport` 选项；同时校验每个 `DialogueNodeDef.lines` 必含无条件兜底行或完备分区（防空屏） | 写了循环子对话节点却忘加“告辞”选项，或全条件未命中导致对话空白卡死 |
| **`L2A_TEACHER_SOFTLOCK` & `L2A_UNOBTAINABLE_KEY`** | ① 门派一代入门师父的 `teachable_skills[].condition` 禁止锁死仅限 `teacher == 一代师父`（对齐 08 蓝图 `V11-D1-07`）；<br/>② 所有非基础武学的 `required_basic` 必须至少有 1 位 NPC 传授或 1 本 `manual` 秘籍可学；<br/>③ 所有被 `has_key_item` 引用的关键信物必须至少存在 1 处 `give_item`/`drops`/`starter_items` 来源；被换物 `remove_item` 消耗的普通物品必须存在至少 1 处可重复获取源（防误卖绝版软锁） | 拜二师后覆盖 `teacherId` 导致基础功永久断学；或奇遇条件写了个没人掉落/会绝版的道具 |
| **`L2A_RUMOR_ORPHAN` & `L2A_RUMOR_TEXT_CONFLICT`**（`M1-PLAN-E-02`） | ① 每条 `has_rumor` / `resolve_rumor` 必存在对应的 `add_rumor` 生产源；<br/>② 全包内同 `rumor_id` 的所有 `add_rumor` 效果必须携带**完全一致的静态 `text`** | 保障 `reg.rumorTextById` 唯一映射，使 `WXM1` 剥离/回填静态传闻文本 100% 无损 |

> **附带轻告警 `L2A_REPEATABLE_REWARD_RISK`**：若对话选项 `effects` 含 `give_item`/`learn_skill`/`add_stat(delta > 0)` 但既不消耗物品/银两、又缺少 `flag` 或 `cooldown_ready` 门控，立即输出告警，防止上线无限刷银两/潜能漏洞。

### 3.3 L2b：数值经济曲线、洁净室与零图形门禁（`pnpm content:balance-check` + `check:*`）

1. **真实引擎公式驱动的数值平衡检查（`scripts/check-balance.mjs`，直接调用 `@wuxia/engine` 导出函数，零重复写公式！）**：
   - **NPC 战力与三层血条核验**：校验所有 NPC 满足 `hp <= maxhp <= full_hp`，且依据 `formulas.ts` 实算有效 `kf_ap`/`kf_dp` 与综合武艺境界，标记“新手镇出现 5000 血不可逃跑怪”或“宗师属性低于杂兵”的离群值；
   - **商店与 7 折当铺零套利数学证明**：遍历全部 NPC 商店商品，断言 `Math.floor(item.price * balance.economy.pawn_sell_rate) < shopBuyPrice`（对所有 `sellable: true && !key_item` 物品严格成立），100% 消灭无限倒卖刷钱 Bug；
   - **成长曲线无断层核验**：按 `exp >= floor(lv^3 / 10)` 核对各 Pack 阶段（Lv `0..40` / `40..70` / `70..115` / `115..170` / `170..255`）均存在对应区间的合法可重复经验/银两来源。
2. **纯武侠洁净室与零图形自动门禁升级**：
   - 保持 [scripts/check-cleanroom.mjs](file:///D:/projects/wuxia-mud/scripts/check-cleanroom.mjs) 与 [scripts/check-zero-graphics.mjs](file:///D:/projects/wuxia-mud/scripts/check-zero-graphics.mjs) 每次提交必过；
   - 随 Pack 1→3 落地，将 08 蓝图 `V11-D1-02` 及 M1 规划 CR `M1-D1-01` 审计拦截的涉版权/原库专有招式、器物与地名（如 `软猬甲`、`神倒鬼跌`、`三环套月`、`梅雪六出`、`化掌为刀`、`兰花点穴手`、`燕孤城`、`玄铁堡`、`青龙寨`、`寒潭蛇胆` 等）同步收录进 `FORBIDDEN_TERMS`；
   - 在 `wuxia-world` 目标校验中增加**纯武侠不变量断言**：`skills.filter(s => s.slot_category === 'magic').length === 0` 且 `npcs.filter(n => (n.combat_stats.maxmp ?? 0) > 0).length === 0`。

### 3.4 L3：确定性种子黄金回放、历史存档矩阵与真机视口回归

| 回归套件 | 文件位置 | 守卫的核心底线 |
|---|---|---|
| **M0 冻结黄金回放** | [apps/cli-runner/tests/cli-golden-replay.test.ts](file:///D:/projects/wuxia-mud/apps/cli-runner/tests/cli-golden-replay.test.ts) | 固定种子 `20261227` 8 步通关，断言连续两次运行 `finalStateJson` / `transcriptHash` / `wxm1Code` 100% 字节一致 |
| **分包世界黄金回放** | `packages/engine/tests/golden/pack1-anping.replay.test.ts`（每增 1 个 Pack 追加 1 份） | 零作弊跑通该 Pack 全部核心主支线（买物/打工/奇遇/拜师/试炼/战斗/存读档），断言确定性一致、零未替换 `{placeholder}`、末尾 `WXM1.length <= 3000` |
| **历史存档兼容性矩阵** | `packages/engine/tests/save-compat-matrix.test.ts` + `fixtures/saves/v*.json` | 每次发布 `MINOR` 版本保留 1 份匿名化真实存档（如 `v0.1.0`、`v0.1.1-offline`、`v0.2.0-pack1`），CI 逐一用最新引擎 + 最新 `wuxia-world` 执行 `deserialize -> reconcile -> 5 步真实交互 -> re-serialize`，断言零崩零丢资产 |
| **移动端视口与 PWA/Cap 门禁** | [apps/mobile-web/tests/viewport-smoke.mjs](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/viewport-smoke.mjs) + `scripts/check-pwa-artifacts.mjs` | ① `360×780@2x` 真实 Chromium 在 `17px`/`21px` 下零横溢、零 console error、零图形元素；<br/>② `dist-pwa/assets` GNU `gzip -9 < 153,600 B` + `dist-pwa/content/wuxia-world.*.json` 低于分期预算；<br/>③ **硬断言 `content/wuxia-world.*.json` 必在 `dist-pwa/sw.js` `precacheAndRoute` 清单内**（防 Workbox 超限静默漏缓存）且全量 precache 项 `sha256` SRI 与磁盘文件 **`SRI_MISMATCHES === 0`**；<br/>④ `dist-cap` 严格 `0 sw.js / 0 workbox-*.js` |

---

## 四、可持续迭代、发布运维与 `/ws` 协作工作流

### 4.1 新增城镇 / 门派 / 支线 / 武学 / 物品的「标准 5 步落地清单」

无论由人类开发者还是 AI 代理执笔，新增任意内容包均严格按以下 5 步闭环推进（纯内容扩充全程 **0 行引擎与前端代码改动**）：

1. **Step 1 · 边界核对与洁净室定名（10 分钟）**
   - 确定 `pack_id`、`allowed_prefixes`、`requires` 及实体清单；
   - 核对是否全部落入既有声明式 Schema（如确需新增 §2.4 引擎原语，先单开前置 Engine 小单封存，绝不把引擎改动与大块剧情写作揉在一个 PR 里）；
   - 全部人名/地名/招式过一遍洁净室黑名单与纯传统武侠审视。
2. **Step 2 · 脚手架建包与 YAML 填料**
   - 从 `content/templates/` 复制模板至 `content/packs/<pack_id>/`；
   - 编写 `pack.yaml`、`maps.yaml`（含 `<=14` 列全角舆图）、`npcs.yaml`、`skills.yaml`、`items.yaml`、`dialogues.yaml`，以及用于接通前置区域/NPC 的只增补丁 `patches.yaml`。
3. **Step 3 · 挂载注册与 L1+L2a/L2b 静态自检**
   - 在 `content/bundles.yaml` 的 `wuxia-world.packs` 末尾追加 `<pack_id>`；
   - 运行 `pnpm content:lint && pnpm content:build && pnpm content:balance-check && pnpm check:cleanroom && pnpm check:zero-graphics`，修清全部错误与红线告警。
4. **Step 4 · 编写单包黄金回放与全量门禁验证**
   - 新增 1 份固定种子黄金回放测试（覆及本包全部关键支线、商贸、师承、战斗与 `WXM1 <= 3000`）；
   - 在 WSL 中跑通 `pnpm typecheck && pnpm lint && pnpm test && pnpm build:pwa && pnpm build:cap && pnpm --filter @wuxia/mobile-web test:viewport` 与 `check-pwa-artifacts.mjs`（确认双包体预算与 `SRI_MISMATCHES=0`），并确认 `0 BOM / 0 CRLF / 0 孤儿进程`。
5. **Step 5 · `/ws` 交接、双模型 CR 与合入发布**
   - 通过 `/ws handoff` 移交独立 CR（领域玩法/文案洁净室 + 工程/数值/安全门禁）双签 PASS；
   - 存留 1 份本版黄金存档至 `fixtures/saves/`，用户拍板后更新根 `package.json` 版本号与 `CHANGELOG.md`，PR 合入 `main` 自动部署并打 `git tag vX.Y.Z`。

### 4.2 可直接复制的最小标准内容包 YAML 模板

```yaml
# 1) content/packs/<pack_id>/pack.yaml
pack_id: pack4_example
pack_version: "1.0.0"
display_name: "示例新区域"
allowed_prefixes: [examp]
requires:
  - anping_town
summary: "新增示例山谷 2 节点、2 位 NPC 与 1 条换物支线。"
```

```yaml
# 2) content/packs/<pack_id>/maps.yaml（14 列纯全角舆图 + 间距 >=4 汉字关键词）
region_id: examp_valley
region_name: 青松谷
ascii_layout:
  max_cols: 14
  legend: "【当前所在】　［已探之地］"
  cells:
    - { node_id: examp_gate, col: 0, row: 0, label: "松谷口", always_visible: true }
    - { node_id: examp_hut,  col: 6, row: 0, label: "听松庐", always_visible: false }
  edges:
    - { from: examp_gate, to: examp_hut }
nodes:
  - id: examp_gate
    name: 青松谷口
    outdoor: true
    safe_zone: true
    fly_anchor: { anchor_id: anchor_examp_gate, label: 青松谷, min_dodge_efflv: 30, fp_cost: 200 }
    desc: 谷口苍松遮日，青石道旁立着一块苔痕斑驳的【指路石碑】，山风穿林飒飒作响。
    brief_desc: 苍松夹道的山谷入口，东通听松庐，西回中原官道。
    inline_inspectables:
      - keyword: 指路石碑
        action_id: examp_read_stele
        once: false
        effects:
          - { type: narrative, text: "碑面刻着「松风听剑」四字，笔力苍劲。" }
    exits:
      - { dir: east, target: examp_hut, label: 听松庐 }
      - { dir: west, target: anping_south_pond, label: 南郊柳塘 }
    npcs: []
```

```yaml
# 3) content/packs/<pack_id>/patches.yaml（严格追加式，零改动旧包文件）
node_patches:
  - target_node_id: anping_south_pond
    add_exits:
      - { dir: east, target: examp_gate, label: 青松谷口 }
dialogue_patches: []
```

---

### 4.3 分支模型、SemVer、CI 补强、PWA 热更新与回滚演练规范

#### ① 分支与版本管理（完全承接 [release-and-deploy-plan.md](file:///D:/projects/wuxia-mud/docs/plans/release-and-deploy-plan.md)）
- **唯一常驻主干 `main`**：永远保持全套 CI 绿灯；合入 `main` 自动由 [.github/workflows/deploy.yml](file:///D:/projects/wuxia-mud/.github/workflows/deploy.yml) 构建并发布至 GitHub Pages。
- **短生命周期特性分支**：
  - `feat/pack-<slug>`：新内容包填充（如 `feat/pack-anping-town`、`feat/pack-sects-wave1`）；
  - `feat/engine-<slug>`：引擎原语或前端体验升级；
  - `fix/<slug>`：线上缺陷热修；
  - `exp/<slug>`：探索性实验（提 PR 仅触发 `verify-and-build`，**绝不触发 `deploy`**）。
- **SemVer 口径与单一版本源**：
  - `0.1.x`（`PATCH`）：缺陷修复、文案润色、数值微调、新增支线（零破坏、旧档直载）；
  - `0.2.0` / `0.3.0` / `0.4.0`（`MINOR`）：分别对应 Pack 1（安平镇完整版）、Pack 2（三派+散人）、Pack 3（全六派+剑炉+六寨+终局）；
  - `1.0.0`（`MAJOR`）：完整六派终局稳定版；
  - 发版时以根 `package.json` 为唯一版本源，同步更新子包 `package.json`、`packages/engine/src/save.ts` 的 `ENGINE_VERSION` 与 `CHANGELOG.md`（每版 3–6 行玩家可读变更），合并后打 `git tag vX.Y.Z`。

#### ② `.github/workflows/deploy.yml` M1 轻量补强清单
现有 [deploy.yml#L30-L37](file:///D:/projects/wuxia-mud/.github/workflows/deploy.yml#L30-L37) 仅包含 6 条命令，M1 立项后在 `Verify content, types, tests, and redlines` 步骤追加 **4 条耗时 `< 15s` 的关键门禁**（无新增 GitHub Actions 依赖）：
```bash
pnpm content:build                # 校验并生成 anping-demo + wuxia-world 双目标（含 L1+L2a 图论与防断学）
pnpm content:balance-check        # [M1新增] L2b 战力边界 + 商店/当铺防套利 + 纯武侠零魔法核验
pnpm -r typecheck
pnpm lint                         # [M1新增] 全仓 ESLint 零错误
pnpm -r test                      # 含 M0 回放 + 各 Pack 黄金回放 + 历史存档兼容矩阵
pnpm check:cleanroom
pnpm check:zero-graphics
pnpm build:pwa
pnpm build:cap                    # [M1新增] 确认 Capacitor 产物构建通过
node scripts/check-pwa-artifacts.mjs  # [M1新增] 核双包体预算(<150KiB代码 + 分期内容上限)、5+/5+ 逐字节 SRI=0 误差、dist-cap 0 sw.js
```

#### ③ PWA 无感热更新与回滚安全演练规范
- **正向热更新机制（承接 [pwa-update-audit.md](file:///D:/projects/wuxia-mud/docs/plans/pwa-update-audit.md) 与 `v0.1.2`「版本与更新」入口）**：
  - 发布后 GitHub Pages 经 Fastly CDN 推送，存在最坏 `<= 10 min` 边缘 TTL 窗口；
  - `index.html`、`assets/index-<hash>.js`、`content/wuxia-world.<hash12>.json` 全部纳入 `sw.js` 原生 `sha256` SRI 预缓存——即使遇 CDN 错位吐旧文件，浏览器直接原子拒装并保留可用旧版，待 CDN 对齐后自动无感升级；
  - 配合 `v0.1.2` 于「更多 → 系统设置」落地的原生纯文字「检查更新 / 立即切换」按钮（`navigator.serviceWorker` `reg.update()`），玩家无需划掉冷启两次，点击即可在 SRI 原子校验通过后由自己决定时机一键切入新版与新内容包（绝不自动刷新打断战斗/修炼）；
  - 线上更新验证：推送完成 2 分钟后执行一次 `curl -sI` 抽查线上 `sw.js` 与 `index.html` 的 ETag/长度变化，确认生效。
- **紧急回滚演练与“存档版本边界”铁律**：
  1. **常规回滚（Tier 1 变更，`schema_version` 未升，90%+ 情形）**：
     - 直接 `git revert -m 1 <bad_merge_sha> && git push origin main`（等待 ~90s CI 自动重新部署旧版产物）；
     - 玩家若在故障版本期间存了档，回到旧版后由旧版忽略新增可选字段 + `reconcileStateWithRegistry` 自动回迁缺失节点，**安全无损**。
  2. **高危回滚边界（Tier 2 变更，已升 `schema_version`）**：
     - **严禁直接 `git revert` 降级已升过的 `schema_version`！** 否则已存盘的高版本玩家在旧版会命中 `UNSUPPORTED_FUTURE_VERSION` 只读锁而暂时无法进档（虽保住了存档不毁，但影响游玩）；
     - 此类故障一律走 **向前热修（Roll-Forward `fix/`）** 保持新 `schema_version` 修复逻辑后再发布；且每次升 `schema_version` 前必须在 `exp/` 或 PR 预览环境做真机冷启+旧档导入演练。
  3. **常规玩家自保提示**：在设置页「江湖密令」旁保持温和常驻提示（大版本更新前顺手复制一串 `WXM1` 密令留存于微信收藏，iOS Safari 切主屏幕图标时亦用 `WXM1` 一键迁移）。

---

### 4.4 与 `/ws` 隔离任务板配合的多代理长期协作节奏

项目根下独立维护 `<project-root>/workspace/`（零跨项目耦合，JSON 为唯一事实源，`BOARD.md` 自动生成），面向 M1–M3 长期演进制定**四波次无冲突协作节奏**：

| 波次类型 | 独占 `/ws` Scope（严格物理隔离） | 负责角色与门禁 | 封存流转 |
|---|---|---|---|
| **Wave A · 引擎与编译底座** | `packages/content-schema/**`, `packages/engine/**`, `content/core/**`, `content/bundles.yaml`, `scripts/**` | 架构/引擎开发 → 跑 L1–L3 + 覆盖率 `>= 85%` → 双模型独立 CR（领域 + 工程） | `ws seal`（`0444`）后再开 Wave B，防接口漂移 |
| **Wave B · 内容包并行填充** | 每个子任务仅独占自己的内容包目录（如 `content/packs/anping_town/**` 或 `content/packs/pack2_sects/**`）+ 对应单包黄金回放文件 | 内容开发按 §4.1 5 步清单填料 → 跑 `content:lint` + `balance-check` + 洁净室 + 黄金回放 → 领域 CR 重点审文风/玩法/防断学 | `ws seal`（`0444`） |
| **Wave C · 前端解耦与真机打磨** | `apps/mobile-web/**`（及 M1 时的 `vite.config.ts` 资产解耦与 UI 适配，严守 4 底栏红线不增第 5 页签） | 前端开发 → 跑 `test:viewport` + 实拍 `360×780@2x` 截图逐张目检 + 双包体预算 & 逐字节 SRI 核验 → 双模型 CR | `ws seal`（`0444`） |
| **Wave D · 里程碑封板与卫生清理** | `docs/reviews/<ver>/**`, `CHANGELOG.md`, `package.json`, `.github/workflows/deploy.yml` | 汇总验收报告 → 核 `ws doctor`（`0 errors, 0 warnings`）+ `ws board --check` + `0 BOM / 0 CRLF` + `0 孤儿进程` → `ws gc`（dry-run 审核后再 `--fix` 清过期 `scratch/`/`logs/`） | 呈报用户拍板后执行 `git commit` / `tag` / `push` |

- **长期卫生底线**：
  - 严禁跨 OS（Windows vs WSL）混装 `node_modules`（继续统一经 WSL `/mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh` 执行 Node/pnpm，Windows PowerShell 仅执行 `ws.py` 与原生 `git`）；
  - 所有文本文件严格统一 **UTF-8 无 BOM + LF**；
  - 绝不向 Git 提交 `workspace/locks/`、`workspace/runs/**/scratch/`、`dist-*`、临时截图二进制或 `.saves/`。

---

## 五、M1 首波架构底座最小落地清单（与 Pack 1 同步开工）

为避免过度预支，将本文全部架构能力精准切分到 **M1 必做（护航 Pack 1）** 与 **M1.5/M2 按需增量** 两档：

| 落地波次 | 架构交付项 | 预估增量规模 | 直接解锁价值 |
|---|---|---|---|
| **M1 必做（`v0.2.0` 前置 Wave A）** | ① `content/bundles.yaml` 双目标编译 + `pack.yaml` + `node_patches`/`dialogue_patches`；<br/>② `vite.config.ts` 内容 JSON 抽离至 `dist-pwa/content/wuxia-world.<hash12>.json` + `workbox.maximumFileSizeToCacheInBytes: 4 MiB` + `index.html` preload + 双模 `createGameStore` 与 `App.tsx` 首帧/断网重试守卫；<br/>③ `reconcileStateWithRegistry()`（7 项自愈，含 `rumorTextById` WXM1 剥离回填与 `PlayerState.customWeapon` 豁免）+ `ENGINE_VERSION` 一致性单测；<br/>④ L1 视口字数/命名空间校验 + L2a 排 `fly_anchor` 图论连通/防困死/对话出口/传闻唯一/防断学校验；<br/>⑤ `check-balance.mjs` + `check-pwa-artifacts.mjs`（含 `wuxia-world.*.json` 必入 `sw.js` 清单断言）并接入 `.github/workflows/deploy.yml`；<br/>⑥ [App.tsx#L166](file:///D:/projects/wuxia-mud/apps/mobile-web/src/App.tsx#L166) 顺带闭环 `V11-W2-E-01`（`<PureTextOverlaySheet key={s.activeOverlay} ... />`） | 约 `500–650` 行洁净 TS/MJS（**0 新增第三方 npm 依赖**） | 代码包立降回 `~136 KiB`；Pack 1（12 节点 15 NPC）与 M0 冻结测试 100% 和平共存；`v0.1.x` 老档无缝迁移至 Pack 1；终盘 `WXM1` 稳守 `<= 3,000`；CI 自动拦死路、套利、断学、超长文案与 SRI/预缓存漏项 |
| **M1.5 / M2 按需（`v0.3.0+`）** | ① 评估在 `~136 KiB` 余量下移除 [vite.config.ts#L229](file:///D:/projects/wuxia-mud/apps/mobile-web/vite.config.ts#L229) React 19 正则 Hack（实测 `< 150 KiB` 则正式删去减债）；<br/>② 扩充 `fixtures/saves/` 历史存档回归矩阵（每发布一版追加 1 份）；<br/>③ Pack 3 `PlayerState.customWeapon` 紧凑锻造参数存储与 `resolvePlayerItemDef` 统一派生 | 增量维护，按需触发 | 保持长期代码轻量化与多版本玩家存档永不报废 |

---

## 六、证据分层与待确认项

### 明确结论（均经本地一手源码与实测产物核验）
1. **代码包与内容包解耦势在必行**：`v0.1.1` 实测 `dist-pwa/assets` GNU `gzip -9` 为 `153,081 B`（距 `153,600 B` 红线仅剩 `519 B`），其中内联的 3 节点 M0 内容占 `13,655 B`；将其外置为带内容哈希的 `dist-pwa/content/wuxia-world.<hash12>.json` 后，现有 Workbox `globPatterns` 与 12 行 `manifestTransforms` 可**零额外机制直接提供离线预缓存与逐字节 `sha256` SRI 校验**，同时让代码包立回 `~136 KiB`。
2. **双目标编译与 `balance_overrides` 精准化解 M0/M1 冲突**：保留 `anping-demo.bundle.json` 作为冻结回归夹具，独立输出 `wuxia-world.bundle.json`，并通过 `balance_overrides` 单独切换 `starter_node_id: anping_home`，避免改 `core/balance.yaml` 炸毁现有 88 条单测。
3. **只增式跨包补丁 + 读档自愈层是最低复杂度最优解**：仅引入 `node_patches` / `dialogue_patches`（严禁覆写与删除）与 `reconcileStateWithRegistry()`，即可在不引入任何脚本引擎、不复杂化 `ContentRegistry` 的前提下，支撑从 Pack 1 到 Pack N 的长期演进与老档永不损毁。

### 待验证项（M1 实施阶段实测核验）
- **移除 React 19 CJS-to-ESM 正则 Hack 后的精确包体**：**[待核]** 抽离 `13.33 KiB` 内容 JSON 后，需在 M1 Wave C 实测撤除 [vite.config.ts#L229](file:///D:/projects/wuxia-mud/apps/mobile-web/vite.config.ts#L229)（`wuxia-react-client-esm-treeshake`）后 `dist-pwa/assets` GNU `gzip -9` 是否仍稳落 `< 148 KiB`；若超过 `148 KiB` 则继续保留或仅做局部精简。
- **`wuxia-world` JSON 去重后的精确压缩比**：**[待核]** Pack 1（12 节点 15 NPC）编译落地后实测 `wuxia-world.<hash12>.json` 的 raw 与 GNU `gzip -9` 字节数，以实测数据校准 §1.4 分期预算表。

### 待用户拍板的 2 项架构口径确认
1. **单文件世界内容包上限阈值**：默认建议在世界内容 JSON `<= 400 KiB` GNU `gzip -9`（足够容纳 200+ 节点 / 300+ NPC，远超 Pack 3 完整六派体量）前**始终保持单文件整包预缓存**，换取 0 跨区加载延迟与 0 懒分片 404 风险；是否认可此阈值？
2. **代码与内容版本协同策略**：默认建议内容包与代码沿用统一 SemVer 随仓库发版（零独立内容 CDN / 零热更新服务器维护成本，纯静态 GitHub Pages + APK 一键打包）；是否确认保持零后端静态托管定位？

---

## 七、CR Round 1 修订追踪表（`cr-domain` + `cr-engineering` 双模型闭环）

| CR 编号 | 来源 / 级别 | 问题描述摘要 | 修订定位与闭环内容 | 状态 |
|---|---|---|---|---|
| **`M1-D1-01`** | `cr-domain` · **P0** | `check-cleanroom.mjs` 扩词清单需补入「软猬甲」防范第三方版权专名渗入 | §3.3 `FORBIDDEN_TERMS` M1 扩词清单已补入 `软猬甲` | **已闭环** |
| **`M1-D1-03`** | `cr-domain` · **P1** | 架构篇内 `key_pack3_*` 与 `flag_p1_*` 前缀不统一，需三篇收敛为唯一短包前缀 | §1.2 与 §1.3 全量收敛为 `p1 / p2 / p3 / pN` 短前缀（`key_p3_map_hanya`、`key_p3_stele_xuanzhen`、`flag_p1_*`、`item_<cat>_<slug>`、`skill_<sect>_<slug>`） | **已闭环** |
| **`M1-D1-05`** | `cr-domain` · **P1** | `balance_overrides` 漏放 `economy`；视口字数阈值与上篇打架；AST 封顶 `Effect <= 20` 与 21 项规划冲突 | ① §1.1 `bundles.yaml` 与白名单显式增放 `economy.{tuition_mode, literacy_tuition_tiers}`；② §3.1 确立跨三篇唯一双级 Warn/Error 手机视口文案与密度门禁表；③ §0.1/§2.4 更新 AST 封顶为 `Condition <= 15（规划 14）` / `Effect <= 22（规划 21）` 并附完整 4+7 准入对账表；同步核准全部源码行号锚点 | **已闭环** |
| **`M1-PLAN-E-02`** | `cr-engineering` · **P1** | 实测含 30 条真实中文传闻的 Pack 3 满档 `WXM1` 达 `5,580 > 3,000` 字符 | §2.2 规则 7 + §2.3 + §3.2 `L2A_RUMOR_COHERENCE`：增补 `ContentRegistry.rumorTextById` 唯一索引、`encodeSaveCode()` 剥离静态传闻 `text: ''` 与零值可选键、`reconcileStateWithRegistry()` 无损回填契约，实测终盘 `WXM1` 稳落 `~2,350–2,917 <= 3,000` 字符 | **已闭环** |
| **`M1-PLAN-E-03`** | `cr-engineering` · **P1** | `GameState.customGear` 与 `derivePlayerStats(player, reg)` 签名冲突，且易被 UI 裸调 `registry.getItem` 漏显或被 `reconcileStateWithRegistry` 误隔离 | §2.2 规则 6 + §2.3 + §5：统一挂载为 `PlayerState.customWeapon?: CustomWeaponSpec \| null`（及 `pendingCustomWeapon?`），导出 `resolvePlayerItemDef(player, reg, itemId)` 并由 `selectInventoryTextList` 输出 `equippedEntries`，`reconcileStateWithRegistry()` 显式豁免 `state.player.customWeapon?.id` | **已闭环** |
| **`M1-PLAN-E-04`** | `cr-engineering` · **P1** | 异步 `loadWorldRegistry()` 与 `gameStore.ts` 同步初始化、`App.tsx` 首帧直读 `s.registry` 及弱网重试保护断裂 | §1.4 第 3 步：定义双模 `createGameStore(adapter, initialRegistry?, loadRegistryFn?)` 零破单测、`bootError` 断网状态锁防 `useEffect` 死循环、`App.tsx` `!s.registry` 首帧 `展卷中……` 与 `>=44px` `[重新展卷]` 重试按钮 | **已闭环** |
| **`M1-PLAN-E-05`** | `cr-engineering` · **P1** | 补齐新系统 `GameCommand` 签名、解毒丹 `AUD-14` 放行说明，并统一短前缀与 AST 口径 | §1.2–1.3 短前缀收敛、§2.4 补齐商店/秘籍/悬赏/剑炉 `GameCommand` 落点与 `checkItemUseEffectiveness` 战中解毒丹放行契约 | **已闭环** |
| **`M1-PLAN-E-06`** | `cr-engineering` · **P1** | `L2A_GRAPH_UNREACHABLE` / `L2A_GRAPH_TRAP_NODE` 误含 `fly_anchor` 掩盖孤岛与零内力死档；跨文分层名与计量口径不统一 | §3.1–3.2：正反向图论 BFS **严格排除 `fly_anchor`**（仅遍历 `exits` 与可触发 `teleport`）；统一全仓 `L1/L2a/L2b/L3` 命名及 `codePointLength(text)` 唯一计量口径 | **已闭环** |
| **`M1-PLAN-E-07`** | `cr-engineering` · **P2** | Workbox 默认 `2 MiB` 上限会在 `Pack N` JSON 越界时静默漏缓存 | §1.4 第 2 步 + §3.4 + §5：显式配置 `workbox.maximumFileSizeToCacheInBytes: 4 * 1024 * 1024`，并在 `check-pwa-artifacts.mjs` 硬断言 `wuxia-world.*.json` 必在 `sw.js` `precacheAndRoute` 内且 `SRI_MISMATCHES=0` | **已闭环** |
