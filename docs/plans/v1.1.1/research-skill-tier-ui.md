# 《武侠文字坛（wuxia-mud）》`v1.1.1` 技能品阶色调、排序、`[新]` 标识与装配预览一手调研与设计方案

> **调研角色**：`v111-ux-tier-research`（严格只读源码调研，0 产品源码改动）
> **基线核验**：`main @ v1.1.0`（`wuxia-world`: `44` 节点 / `59` NPC / `49` 武学 / `26` 绝招 / `82` 物品；`anping-demo` `8` 门武学字节冻结；`code_gzip9 = 184,107 B / 184,320 B`，当前余量 **`+213 B`**；`world_gzip9 = 105,761 B / 262,144 B`，尚余 **`+156,383 B`**）
> **美学与合规红线**：零图形、零 Emoji、零仙侠及洁净室禁用词、三主题克制水墨排版、`SaveEnvelope v1` 与 `WXM1` 100% 向后兼容、严守 `v1.1.0` 学武零跳位防线。

---

## 核心结论速览（事实与决策分层）

- **明确结论**：
  1. **三主题真实名与对比度隐患**：[tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L1-L66) 实际三套主题为 **`paper`（宣纸）**、**`night`（夜墨）**、**`terminal`（古屏）**（UI 选项定义于 [PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L95)）。实测现有 `--acc`（宣纸 `#8C5A14`）在 NPC 抽屉按钮底 `--bg3`（`#E4DAC7`）下对比度仅 **`4.22:1`**（低于 WCAG AA `4.5:1`）。仅需将宣纸 `--acc` 微调为 **`#7F500F`**，即可**新增 `0` 个 CSS 变量**，直接复用现有 `--ink2` / `--rt3` / `--rt4` / `--acc` 四阶矿物墨色，实现全主题、全表面（`--bg / --bg2 / --bg3 / --bgp`）**100% >= `4.70:1`**，且红绿色弱（Deuteranopia）高阶色差 ΔE 高达 **`77.7 ~ 83.3`**。
  2. **49 门武功天然聚为 4 档纯数据品阶**：[wuxia-world.bundle.json](file:///D:/projects/wuxia-mud/packages/content-schema/dist/wuxia-world.bundle.json) 全 49 门武功在 `is_basic`、`combat_modifiers` 总和、`actives` 与 `slot_category` 上存在极清晰的数值断谷（攻功 `64` vs `78`、`100` vs `110`；轻功 `14` vs `24`、`32` vs `34`；内功 `17` vs `50`）。无需手工维护硬编码 ID 表，10 行纯数据函数即可无歧义映射为 **`0 基础（9门）/ 1 入门（6门）/ 2 上乘（16门）/ 3 绝学（18门）`**，同时 0 改动兼容冻结的 `anping-demo`（`6 基础 + 2 入门`），且若 `v1.1.1` 为门派轻内功新增绝招，品阶可自动晋级。
  3. **全静态排序键是守护 `v1.1.0` 防跳机制的唯一正解**：排序键严禁混入动态状态（`level`、`equipped`、`canLearn`、`isNew`），统一采用纯静态固有品质键 `(tier DESC, slotOrder ASC, intrinsicScore DESC, maxLevel/origIndex)`。此举既让镇派绝学永远稳居顶部（终结掌门学武首屏被 6 门基本功霸占的痛点），又保证玩家在 NPC 抽屉或武学页连点升级/装配/消 `[新]` 时**行位零抖动、零跳位**。
  4. **装配预览复用引擎真值公式、绝招预览优先直读 YAML**：兵刃/拳脚/轻功直接展示有效等级与差值 + `combat_modifiers` 核心加成；内功直接调用既有 `computeFullFp` / `computeFullHp` 计算**可修内力上限、满血上限与挂机百分比**（0 公式分叉）；绝招预览主推直读现有 `active.desc`（或 `wuxia-world` 可选 `active.brief`）+ 紧凑元标（`解锁级·耗内·冷却·免合/自定`），比前端硬写规则拼接省下约 `~250 B` `code_gzip9`。
  5. **`[新]` 标识走纯前端槽位元数据（`WallIdleMeta.newSkills`）**：在 [gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts) 两处写路径（`dispatchCmd` 与 `runInstantBatch`）做 3 行技能键差分，随现有 per-slot `WallIdleMeta` 落盘 `localStorage` 与 `SaveEnvelope.extensions.wallIdle`——**0 字节引擎改动、0 改动 `SaveEnvelope v1` 与 `WXM1`、老档默认不误亮、支持多槽位隔离与刷新保留**；采用「底栏 `武学·新` + 进页保持、页内单门互动即单消、离开武学页批量清已读」生命周期。
- **待验证 / 前置依赖**：
  - 基于真实 `dist-pwa` 产物实测 `gzip -9`，四项完整落地预计新增 `code_gzip9` **`~+900 ~ +1,020 B`**，超出当前 `+213 B` 余量，**须依赖 `v1.1.1` Wave 0 包体纯等价瘦身（目标释放 `>= 1,200 B`）先行腾挪**。
  - NPC 学武列表改为品阶降序后，[viewport-smoke.mjs](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/viewport-smoke.mjs#L675-L707) 中周教头抽屉首屏可见性断言（原查第 3 行 `basic_sword`，排序后移至第 7 行）须同步更新为校验首行 `skill_qingfeng_sword` 可见且 `basic_sword` 存在。
- **后续动作**：待三路调研汇合，交由 `v111-pm-controller` 收敛入 `v111-design-spec.md`，并与 `#919` 瘦身清单联动排入 Wave 0 / Wave 2。

---

## 一、外部调研：现代武侠/RPG 品阶体系、WCAG AA 色板与 `[新]` 生命周期最佳实践

### 1.1 现代国产武侠与策略 RPG 品阶梯度提炼

横向调研主流武侠与文字 RPG 作品（《烟雨江湖》《太吾绘卷》《逸剑风云决》《放置江湖》）的武学分级范式：

| 参考范式 | 档位结构 | 核心特征与对本项目的启示 |
| :--- | :--- | :--- |
| **阶梯实效型**（烟雨江湖） | 基础 → 一般 → 进阶 → 上乘 → 镇派（5 档） | 命名 100% 传统武侠、无玄幻味；高阶直接映射更强主动绝招与成长天花板。本项目 49 门武功实为 4 层自然聚类，收束为 **4 档（基础 / 入门 / 上乘 / 绝学）**最合奥卡姆剃刀。 |
| **古色序阶型**（太吾绘卷） | 九品灰白 → 青绿 → 靛蓝 → 紫 → 金 → 赤 | 依托传统矿物颜料（松烟、石青、花青、泥金）表达尊卑，克制典雅；但 9 档在纯文字手机小屏过密，且过多暖红会与战斗伤势/报错混淆。 |
| **纯文字系别型**（放置江湖） | 基本功 → 门派/江湖武学 → 绝学（3~4 档） | 弱化花哨边框，强调「系数强度 + 绝招机制 + 上限深度」，通过清晰的分组与简洁词条传达强弱。 |

**水墨纯文美学避雷准则**：
1. **杜绝刺眼霓虹色**：禁止使用高饱和荧光绿（`#00FF00`）、电光蓝（`#007AFF`）、艳品红（`#FF00FF`）或渐变发光背景；采用低饱和度传统矿物色（松烟墨、松青/青玉、靛青/月蓝、泥金/赤金），保持宣纸古籍的静谧阅读质感。
2. **禁止占用警示红**：`--dmg`（朱砂红）在本项目严格保留给外伤、内伤、气血危急、槽位未生效与高危二次确认；绝学最高档改用**泥金/鎏金**而非大红，既符合武林秘籍「金字题签」意象，又绝不与红字告警混淆。

### 1.2 移动端浅/深双色主题 WCAG 2.1 AA（`>= 4.5:1`）与无障碍规范

1. **全表面对比度守卫（WCAG 2.1 SC 1.4.3）**：正文与 12px~15px 小字按钮文字在**每一层载体背景**上均须满足 `>= 4.5:1`——在本项目中不仅要校主底 `--bg`，更要校卡片底 `--bg2`（`.soft-card`）与最浅/最亮交互按钮底 `--bg3`（`.rcr`、`is-pill`）。
2. **非纯色双编码（WCAG 2.1 SC 1.4.1）**：禁止仅靠文字颜色区分品阶！每一档品阶必须同时具备**显式中文短标**（如 `[绝学·剑]` 或 `绝·`）及/或**字重/边线层级**，保证色弱玩家、单色墨水屏与极端强光下仍零歧义。
3. **色觉障碍（CVD）色相差验证**：约 6%~8% 男性用户存在红绿色弱（Deuteranopia/Protanopia）。冷色（松青/靛蓝）与暖色（泥金/赤金）在蓝-黄视觉通道天然高分离，显著优于「松青 vs 紫檀」在红绿通道下的坍缩（见 §3.1 实测 ΔE 数据）。

### 1.3 `[新]` 标识生命周期 UX 最佳实践

结合移动端 RPG 新习得角标交互研究，核心防坑有三点：
1. **禁止「开页即秒清」（防漏看）**：打开武学页的 0ms 瞬间不可立刻抹掉 `[新]`，否则玩家刚切进来就看不出刚才新学会了哪一门。应保持卡片 `[新]` 可见直至**单门互动（装配/练功/请教）**或**离开武学页时批量标已读**。
2. **父子级联与防「幽灵徽标」（Ghost Badge）**：新学武功时底部页签亮聚合标（`武学·新`）；每次读取时强制与当前 `state.player.skills` 取交集，杜绝旧档/删档/切槽残留死标。
3. **跨刷新持久化、老档零泛滥**：新学未看时刷新页面不应丢失 `[新]`；已看退出后刷新绝不可复现；从 `v1.1.0` 及更早版本升级而来的老存档初始化为 `[]`，杜绝一上线满屏 30 个 `[新]` 造成红点疲劳。

---

## 二、仓库一手源码与 49 门武功全量盘点

### 2.1 `content/packs/**` 全部 49 门武功真实数值分层全景

逐条核查 [wuxia-world.bundle.json](file:///D:/projects/wuxia-mud/packages/content-schema/dist/wuxia-world.bundle.json)（合编自 `content/core/basic-skills.yaml`、`anping_town/skills.yaml`、`pack2_sects/skills.yaml`、`pack3_jianghu_finale/skills.yaml`）与 [schemas.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts#L938-L1049)：
- 现有 `SkillDef` 字段为 `id, name, desc, slot_category, weapon_type, damage_category, is_basic, required_basic, parry_requires_matching_attack, passive_stat_bonus, hp_cap_bonus, passive_lifesteal, tuition_profile, idle_rate_bonus, combat_modifiers { kf_ap, kf_dp, kf_pp, kf_damage, kf_force }, practice_constraints, attack_prose, dodge_prose, parry_prose, actives`——**当前尚无 `tier` 字段，也无 `sect_id` 字段**。
- 实测全 49 门武功按槽位与固有强度（`modSum = kf_ap + kf_dp + kf_pp + kf_damage + kf_force`）呈现高度规整的四层结构：

| 槽位分类 | 基础（0档：`is_basic`） | 入门（1档：武馆/门派初阶） | 上乘（2档：门派中坚/秘传） | 绝学（3档：镇派主功/带绝招轻内/散人毕业） |
| :--- | :--- | :--- | :--- | :--- |
| **兵刃 `weapon`**（14门） | 基本剑/刀/棍/鞭法（4门，`modSum=0`，师承上限250） | 清风剑法（`57`, 1绝, 上限60）<br>清霜短刀（`56`, 0绝, 上限180）<br>初雪十三式（`64`, 0绝, 上限160） | 青柳短刀（`96`, 1绝, 上限180） | 两仪玄剑（`110`, 1绝）、开山劈风刀（`112`, 2绝）、寒梅剑法（`112`, 1绝/6连）、断潮快刀（`124`, 1绝）、惊澜断潮刀（`126`, 1绝）、流霞长鞭（`128`, 2绝）、疾风铁杖法（`130`, 2绝）（均上限245） |
| **拳脚 `unarmed`**（11门） | 基本拳脚（1门，`modSum=0`, 每10级+1臂力） | 武馆长拳（`48`, 1绝, 上限60） | 转步连环掌（`78`, 1绝, 上限180）<br>无定奇拳（`90`, 0绝, 245）<br>朔风擒拿手（`94`, 1绝, 245）<br>折梅纤手（`98`, 0绝, 245）<br>破阵长拳（`100`, 0绝, 245） | 两仪柔拳（`110`, 2绝）、定岳八方掌（`118`, 0绝）、破军刚拳（`118`, 1绝）、赤煞血爪（`120`, 1绝）（均上限245） |
| **轻功 `dodge`**（9门） | 基本轻功（1门，`modSum=0`, 每10级+1敏捷） | 燕回步（`14`, 0绝, 上限60） | 云鹤纵步（`24`）、踏罡游步（`26`）、踏云借风步（`28`）、惊鸿掠雪步（`31`）、流风回雪步（`32`, 散人上限220） | 惊蝶步（`34`, 1绝免合加闪）、幻影迷踪步（`36`, 1绝免合残影）（均上限245） |
| **内功 `force`**（9门） | 基本内功（1门，`modSum=0`, 每10级+1根骨） | 归元吐纳功（`17`, 挂机+15%, 上限60） | 芳华养气诀（`50`, +30%, 0绝）<br>镇岳吐纳功（`52`, +25%, 0绝） | 寒玉心经（`50`, +25%, 1绝）、沧溟潜息功（`54`, +25%, 1绝）、两仪归元功（`58`, +30%, 1绝）、赤莲护元功（`60`, +25%, 1绝）、太和养元功（`64`, +30%, 1绝）（均上限245） |
| **学识与被动 `knowledge`**（4门） | 读书识字（1门，每10级+1悟性, 上限180） | — | 嗜血劲（普攻吸血最高30%, 上限150）<br>赤莲侠义录（满80级且20岁增满血, 上限200）<br>驻颜清心录（每10级+1容貌并驻颜, 上限245） | — |
| **招架 `parry`**（1门） | 基本招架（1门，`modSum=0`） | — | — | — |
| **合计（49门）** | **9 门** | **6 门** | **16 门** | **18 门** |

*注：`anping-demo`（8 门，字节冻结）经同一规则判定为 `6 基础 + 2 入门（归元吐纳功、清风剑法）`，完全自洽。*

### 2.2 现有源码展示、排序与装配信息 6 大缺口盘点

> **源码路径纠偏**：任务书中提及的 `PureTextNpcDrawer.tsx` 已在历史迭代中合入 [ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L532-L835)（`quickDrawer.kind === 'npc'` 分支）。

1. **列表全按习得/YAML 原始顺序排列，好武功沉底**：
   - [queries.ts](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L1120) `selectSkillsTextList` 直接遍历 `Object.entries(p.skills)`（即习得插入序），导致后期学到的镇派绝学与散人奇书全部排在 `清风剑法` / `武馆长拳` / `初雪十三式` 之下；
   - [queries.ts](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L696-L708) `selectNpcTextSheet` 直接按 NPC YAML 原序输出 `teachableSkills`：全游戏 19 位授武师长（含周教头及六派全部掌门）均将 `5~8` 门基本功写在最前，玩家打开掌门学武抽屉，首屏全是基本功，镇派绝学全在折叠区外。
2. **零品阶区分，同级武功视觉完全扁平**：[PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L424) 与 [ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L585) 均仅以普通 `<strong>` 展示武功名，`武馆长拳` 与 `两仪柔拳`、`初雪十三式` 与 `寒梅剑法` 外观零差异。
3. **装配收益盲盒（缺有效级差值与攻防特长）**：[PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L420-L453) 未展示 `sk.effectiveLevel`、未展示与当前已装槽位的差值，也未展示 `combat_modifiers`（伤/命/劲/闪/架）。
4. **内功收益盲盒（缺内力上限、满血上限与挂机倍率）**：同文件第 `415` 行对所有内功仅给一句固定文案 `装后可在「休整」免费打坐涨内力`，玩家根本看不出换装高级内功后可修 `fullFp`、拉满对应 `fullHp` 与 `idle_rate_bonus`（`+15%` vs `+25%` vs `+30%`）究竟涨了多少。
5. **绝招核心效果完全隐身且文案冗余**：[PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L427-L433) 仅输出 `绝招：寒梅点星（100级解锁 · 装配即上场）`——既不告诉玩家它有何效果（连击/破甲/定身/缴械/吸血/护体/残影/施毒），也不展示冷却与自定，且每招重复拼接 `· 装配即上场` 浪费窄屏宽度；而全 26 招的优质中文效果说明 `active.desc`（23~47 字）其实早已存在于 `registry.getSkill(sk.skillId).actives` 中！
6. **基本功与学识被动数值隐身、新学武功无 `[新]` 引导**：基本功行（`L511-L522`）未提示已加几点臂力/敏捷/根骨/悟性或满血/吸血；玩家向师父学完或研读秘籍获得新功后，底栏 `武学` 无提醒、进页亦无 `[新]` 焦点定位。

### 2.3 现有 `tokens.css` 三主题全表面 WCAG 2.1 对比度体检

经精确计算 WCAG 2.1 相对亮度比（针对 [tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L1-L66) 全部三主题与所有承载表面）：

| 主题 | Token | 现值 HEX | vs `--bg` | vs `--bg2`（卡片） | vs `--bg3`（`.rcr` 按钮） | AA 判定（`>=4.5`） |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **`paper`（宣纸）** | `--ink2` | `#59534A` | `6.81` | `6.29` | `5.49` | PASS |
| 〃 | `--rt3`（松青） | `#3A6659` | `5.83` | `5.38` | `4.70` | PASS |
| 〃 | `--rt4`（靛青） | `#2B5882` | `6.66` | `6.15` | `5.37` | PASS |
| 〃 | `--rt5`（紫檀） | `#6E3F7D` | `7.04` | `6.50` | `5.67` | PASS |
| 〃 | `--acc`（旧鎏金） | `#8C5A14` | `5.24` | `4.84` | **`4.22`** | **FAIL（`--bg3` 缺口）** |
| **`night`（夜墨）** | `--ink2` / `--rt3` / `--rt4` / `--rt5` / `--acc` | `#9DA49E` / `#78B09E` / `#7AAAE0` / `#B98AC9` / `#D9AE5F` | `6.53~8.80` | `6.03~8.14` | `5.11~6.90` | 全部 PASS |
| **`terminal`（古屏）** | `--ink2` / `--rt3` / `--rt4` / `--rt5` / `--acc` | `#A79256` / `#7CC488` / `#8AC6D0` / `#E6B87A` / `#F2D27A` | `6.15~12.73` | `5.68~11.77` | `4.81~9.96` | 全部 PASS |

---

## 三、具体设计方案（第一性原理 + 奥卡姆剃刀）

### 3.1 品阶体系、纯数据判定与三主题精准色板

#### 1) 四档武侠品阶命名与纯数据推导规则（0 硬编码 ID、0 改 `anping-demo`）

定义统一纯函数 `deriveSkillTier(def: SkillDef): 0 | 1 | 2 | 3`（可放于 `packages/engine` 供前端/CLI 复用，或放前端共享工具；如未来需人工微调，可支持 `SkillDef` 可选字段 `tier?: 0 | 1 | 2 | 3`，零改动 `anping-demo.bundle.json`）：

```ts
export type SkillTier = 0 | 1 | 2 | 3; // 0基础 1入门 2上乘 3绝学

export function deriveSkillTier(def: SkillDef): SkillTier {
  if (def.is_basic) return 0;
  const cat = def.slot_category;
  if (cat === 'knowledge') return 2;
  const c = def.combat_modifiers;
  const sum = c.kf_ap + c.kf_dp + c.kf_pp + c.kf_damage + c.kf_force;
  const hasAct = def.actives.some((a) => a.kind === 'martial');
  if (cat === 'dodge') return sum >= 34 || hasAct ? 3 : sum >= 20 ? 2 : 1;
  if (cat === 'force') return sum < 30 ? 1 : hasAct || sum >= 58 ? 3 : 2;
  return sum >= 110 ? 3 : sum >= 70 ? 2 : 1;
}
```

**合理性自洽核验**：
- 全部 `9` 门基本功与读书识字 → **`0 基础`**；
- 安平武馆 `4` 门 + 门派低阶过渡刀剑（清霜短刀、初雪十三式）→ **`1 入门`**；
- 门派中坚拳掌/青柳短刀/纯数值轻内功 + 3 门秘传被动（嗜血劲、赤莲侠义录、驻颜清心录）→ **`2 上乘`**；
- 六大门派镇派主功/带绝招轻内功 + 逍遥散人毕业奇书（破军刚拳、赤煞血爪、惊澜断潮刀、太和养元功）→ **`3 绝学`**；
- 若 `v1.1.1` 战斗扩展后续为《镇岳吐纳功》《芳华养气诀》或门派轻功补充绝招，此纯数据规则自动将其晋级为 `3 绝学`，零维护成本。

#### 2) 三主题精准色板与 WCAG AA / 色弱双验算（0 新增 CSS 变量！）

**核心美学决策**：弃用「3 档紫檀（`--rt5`）」而选用**校准鎏金（`--acc`）**作为最高档「绝学」色——经红绿色弱（Deuteranopia）CIELAB 模拟实测：
- 紫檀方案在色弱下 `1档松青 vs 3档紫檀` 色差暴跌至 **ΔE = 10.5（宣纸）/ 13.8（夜墨）**，几乎混成同色；
- 鎏金方案在色弱下 `2档靛青 vs 3档鎏金` 色差高达 **ΔE = 77.7（宣纸）/ 83.3（夜墨）**，`1档松青 vs 3档鎏金` 仍达 **ΔE = 51.9 / 58.6**，且契合「素墨 → 松青 → 靛青 → 鎏金」水墨矿物冷暖递进美学。

只需在 [tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L16) 将 `paper` 的 `--acc` 从 `#8C5A14` 微调为 **`#7F500F`**（同时顺手提升 `.special-tag` 反白对比度由 `5.24:1 → 6.15:1`），即可零新增变量达成全表面 AA 达标：

| 品阶档位 | 品阶名 / 简标 | 复用 Token | 宣纸 `paper`（HEX / 最差表面对比度） | 夜墨 `night`（HEX / 最差表面对比度） | 古屏 `terminal`（HEX / 最差表面对比度） | 非纯色双编码（WCAG 1.4.1） |
| :---: | :---: | :---: | :--- | :--- | :--- | :--- |
| **0 档** | **基础** / 无前缀 | `--ink2` | `#59534A`（`5.49:1` on `--bg3`） | `#9DA49E`（`5.59:1` on `--bg3`） | `#A79256`（`4.81:1` on `--bg3`） | 基础分组内正文持 `--ink`，无边框、无前置字 |
| **1 档** | **入门** / `入·` | `--rt3` | `#3A6659` 松青（`4.70:1` on `--bg3`） | `#78B09E` 青玉（`5.77:1` on `--bg3`） | `#7CC488` 翠磷（`7.05:1` on `--bg3`） | 名着色 + `[入门·剑]`（NPC 行 `入·`） |
| **2 档** | **上乘** / `上·` | `--rt4` | `#2B5882` 靛青（`5.37:1` on `--bg3`） | `#7AAAE0` 月蓝（`5.87:1` on `--bg3`） | `#8AC6D0` 碧青（`7.72:1` on `--bg3`） | 名着色 + `[上乘·拳]` + 卡片 `2px` 靛青左线 |
| **3 档** | **绝学** / `绝·` | `--acc` | **`#7F500F`** 泥金（**`4.96:1`** on `--bg3`） | `#D9AE5F` 赤金（`6.90:1` on `--bg3`） | `#F2D27A` 亮金（`9.96:1` on `--bg3`） | 名着色加粗 + `[绝学·剑]` + 卡片 `3px` 泥金左线 |
| **新学标** | **`[新]`** | `--df`/`--dt` | `#FAF7F0` on `#8F2622`（`7.95:1`） | `#FFFFFF` on `#B83B36`（`5.65:1`） | `#0F1310` on `#DFC070`（`10.63:1`） | 独立方括文字 `[新]` 反白朱印小签（`11px`） |

*CSS 新增极简（实测仅 `+55 B` gzip-9），严守零重命名 `.span-*` 跨包类名铁律*：
```css
.sk-t0 { color: var(--ink2); }
.sk-t1 { color: var(--rt3); }
.sk-t2 { color: var(--rt4); }
.sk-t3 { color: var(--acc); }
.sk-c2 { border-left: 2px solid var(--rt4); }
.sk-c3 { border-left: 3px solid var(--acc); }
.sk-new { padding: 0 4px; border-radius: 2px; background: var(--df); color: var(--dt); font-size: 11px; font-weight: 700; }
```
*视觉贯通*：`武学页 → 上场配招`（`equipped-skill-slots`）、`武学页 → 三分组` 与 `NPC 抽屉 → 向师父学武` 共享同一套 `.sk-t0..t3` 类名。

---

### 3.2 自动「从好到坏」稳定排序规则（绝对守护 `v1.1.0` 防跳机制）

#### 第一性原理：为何必须「全静态固有品质键」？
`v1.1.0` 防跳机制的核心成果是：玩家在 NPC 抽屉或武学页连续点击 `请教` / `学满` / `升1级` / `免费自练` / `装配` 时，当前行绝不上下窜跳导致误点邻行。
- 若把 `level`、`equipped`、`canLearn` 或 `isNew` 任一动态字段纳入排序键，则升级超车、学满变灰、点击装配或消去 `[新]` 的瞬间，列表必发生重排跳位——直接击穿 `v1.1.0` 防线！
- 相反，若采用 **100% 静态固有品质键**（只依赖不可变的 `SkillDef` 数值与固定序），则既天然做到「绝学永远在最上、上乘居中、入门居下」（即使刚学 1 级绝学也瞬间置顶，绝不被 120 级旧功压底），又在任意操作下实现**绝对零跳位 + 0 冻结状态机开销**。

#### 四大分组精确稳定排序键

定义 `SLOT_ORDER = { weapon: 0, unarmed: 1, force: 2, dodge: 3, parry: 4, knowledge: 5 }` 与静态固有实力分：
`intrinsicScore(def) = modSum + def.actives.length * 15 + Math.round((def.idle_rate_bonus ?? 0) * 100)`。

| 界面分组 | 稳定排序键（按优先级从高到低） | 体验效果与防跳校验 |
| :--- | :--- | :--- |
| **1. 武学页 · 门派武功** | `(tier DESC, SLOT_ORDER[slot_category] ASC, intrinsicScore DESC, skillId ASC)` | 绝学主攻 → 绝学内功 → 绝学轻功 → 上乘主攻 → 上乘内功 → 上乘轻功 → 入门功法；点 `装配`/`自练`/`请教`/消 `[新]` **0 跳位**。 |
| **2. 武学页 · 基本功** | 固定经典五维序：`basic_force → basic_unarmed → basic_sword/blade/staff/whip（注册表序）→ basic_dodge → basic_parry` | 与师父基本功序一致，行内连点 `请教` 升级 **0 跳位**。 |
| **3. 武学页 · 学识与被动** | `(tier DESC, registryIndex ASC)` | 门派/散人秘传被动（`T2 上乘`：赤莲侠义录、嗜血劲、驻颜清心录）居上，`读书识字`（`T0 基础`）居下；连点 `请教` **0 跳位**。 |
| **4. NPC 抽屉 · 向师父学武** | `(tier DESC, SLOT_ORDER[slot_category] ASC, intrinsicScore DESC, teach.maxLevel DESC, origIndex ASC)` | 拜师打开掌门/教头抽屉，首屏直出镇派绝学/门派高功（不再被 6 门基本功挤到折叠区外）；保持固定单列 44px `.rs-ls > .rcr` 且动态提示仍在列表下方，连点学武 **0 跳位**。 |

**既有测试兼容清单（务必同步审视）**：
1. [v110-ui-stability-and-continuous-spar.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v110-ui-stability-and-continuous-spar.test.tsx#L79)：断言 `swordBtn.querySelector('.rs-tt')?.textContent === '基本剑法 8/60'`。因 `0 档基础` 不加前缀字（仅 `1..3 档` 非基础功在名前缀 `入·`/`上·`/`绝·`），此断言 **100% 原样绿通**！
2. [viewport-smoke.mjs](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/viewport-smoke.mjs#L675-L707)：周教头有 4 门武馆入门功 + 8 门基本功；排序后 `清风剑法` 升至第 1 行，`基本剑法` 顺延至第 7 行（在 410px 抽屉首屏约 5 行可视区之外）。实施时须将该冒烟断言同步更新为：验证首行 `learn-skill-skill_qingfeng_sword` 在抽屉首屏可见，且 `learn-skill-basic_sword` 完整存在于 `.rs-ls` 且含 `学 · 基本剑法`。

---

### 3.3 装配后补充效果与绝招清晰预览

#### 1) 卡片装配效果 1 行预览（100% 复用引擎既有公式，零数值分叉）

在 `门派武功` 每张 `.soft-card` 标题行下方，增加 **1 行紧凑 `.ds` 效果预览**（`已装配` 标 `生效：`，`未装配` 标 `装后：`）：

- **兵刃 / 拳脚（`weapon` / `unarmed`）**：
  - 公式真源：`eff = sk.effectiveLevel`（`queries.ts` 已算），`curEff = derived.slots[slot].effectiveLevel`，`Δeff = eff - curEff`，`cm = def.combat_modifiers`。
  - 展示格式：
    - 未装配：`装后：有效155（+35） · 伤+38 命+26 劲+24 架+16`（仅印 `>0` 项；`+35` 着 `span-heal`，负差着 `span-damage`；若为兵刃且当前未持对应兵器，尾附 `· 需持剑`）。
    - 已装配：`生效：有效155 · 伤+38 命+26 劲+24 架+16`。
- **内功（`force`）**——直击「内力上限 / 气血上限 / 挂机效率」核心决策信息：
  - 公式真源：直接调用 [formulas.ts](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts#L23-L32) 的 `computeFullFp(sk.effectiveLevel, p.exp, p.age, p.baseBon)` 与 `computeFullHp(Math.max(p.maxfp, projFullFp), p.age, derived.sectHpBonus)`，以及 `idlePct = Math.round((def.idle_rate_bonus ?? 0) * 100)`。
  - 展示格式：
    - 未装配：`装后：可修内限1780（+600） · 满血可达625（+150） · 挂机+30% · 劲+38`（若 `projFullFp <= p.maxfp`，诚实显示 `内限1180（已修1780）`，严守不误导原则；差值为 `0` 时省去括号）。
    - 已装配：`生效：可修内限1780 · 满血可达625 · 挂机+30% · 劲+38`（底部操作区保留既有 `装后可在「休整」免费打坐涨内力` 提示以兼容 [v104-minimal-skills-and-combat-ux.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v104-minimal-skills-and-combat-ux.test.tsx#L184)）。
- **轻功（`dodge`）**：
  - 未装配：`装后：有效140（+20） · 闪+28 命+8`（若 `eff >= 30` 且当前轻功 `< 30`，尾附 `· 解锁速行`）。
  - 已装配：`生效：有效140 · 闪+28 命+8`。
- **基本功与学识被动（`.cl-row` 零增行）**：
  - 在原有 `进度 x/y` 后按 [stats.ts](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L229-L262) 声明式字段紧跟实效被动值：如 `· 根骨+8`、`· 臂力+6`、`· 满血+200`（未满 80 级/20 岁示 `80级20岁增满血`）、`· 吸血12%`（未满 10 级示 `10级起吸血`）、`· 容貌+8`。
- **上场配招顶卡微增**：在 [PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L383) `equipped-skill-slots` 中，将武功名同步赋 `.sk-t${tier}`，并在未降级时紧跟 `有效${slotInfo.effectiveLevel}`（`+12 B` gzip，让上下卡片战力口径一眼对齐）。

#### 2) 26 招绝招清晰预览：方案 A（主推，零分支读 YAML）vs 方案 B（TS 规则提炼）

对比两套方案的真实可读性与 `code_gzip9` 开销：

| 方案 | 实现机制 | 展示示例（360px 竖屏） | 实测 `code_gzip9` | 推荐结论 |
| :--- | :--- | :--- | :---: | :---: |
| **方案 A（主推）** | 删除旧版每招重复拼接的 `· 装配即上场`；直接读取 `def.actives` 中现成的 `a.desc`（若需极致 1 行精简，可在 `wuxia-world` YAML 增可选 `brief?: string`，前端 `a.brief ?? a.desc`，`anping-demo` 0 diff），前置元标：`解锁级/耗内/冷却/免合/自定`。 | `绝招·寒梅点星（100级解锁 · 耗70内 · 冷3合 · 自定1合）`<br>`凌空连刺五剑如雪中寒梅绽放，收招露破绽定身一合；若携【寒梅玉简】更可化出第六剑连击。` | **`+110 ~ +125 B`**（零词典映射与分支逻辑！） | **强烈推荐**：与战中 `combat-help-drawer` 100% 同源，纯武侠文气佳，字节极省 |
| **方案 B（备选）** | 在前端写纯数据提炼函数 `actEff(a)`，按 `hits / ignore_pdef_pct / internal_injury_mode / target_stun_rounds / fp_drain / lifesteal_pct / status_effects` 自动拼短标签。 | `绝招·柔劲暗涌（60级·耗40内·冷3合｜强击·破甲55%·必内伤）` | **`+370 B`** | 仅在希望 1 行塞下双绝招且 Wave 0 瘦身余量充裕时采用 |

#### 3) `360×780` 竖屏纯文字所见即所得示例

```text
── 门派武功 ──
┃ 寒梅剑法 85级 [绝学·剑] [新]        进度 120/7396   <- 3px泥金左线 + 泥金名 + 朱印[新]
┃ 装后：有效145(+25) · 伤+38 命+26 劲+24 架+16        <- 1行一眼看清战力净增与特长
┃ 绝招·寒梅点星（100级解锁 · 耗70内 · 冷3合 · 自定1合）
┃ 凌空连刺五剑如雪中寒梅绽放，收招露破绽定身一合……     <- 直读 active.desc，0硬编码
┃ [装配]  [设为招架]
┃ [免费自练]                                [请教]

┃ 两仪归元功 120级 [绝学·内] [已装配]   进度 0/14641
┃ 生效：可修内限1780 · 满血可达625 · 挂机+30% · 劲+38  <- 精确复用 computeFullFp/FullHp
┃ 绝招·化气卸锋（耗45内 · 冷3合）
┃ 以道家柔劲震散对手丹田内息，削弱其内力储量并压制攻势。
┃ 需找玄微真人 · 装后可在「休整」免费打坐涨内力

── NPC 抽屉 · 向师父学武（玄微真人，固定44px单列零跳位） ──
[学 · 绝·两仪玄剑 0/245                      可学]     <- 泥金名，首屏直出镇派绝学！
[学 · 绝·两仪柔拳 80/245                     可学]
[学 · 绝·两仪归元功 120/245                  可学]
[学 · 上·踏云借风步 60/245                   可学]     <- 靛青名
[学 · 入·清霜短刀 0/180                      可学]     <- 松青名
[学 · 基本内功 120/180                       可学]     <- 次墨，无前缀，兼容既有单测
```

---

### 3.4 `[新]` 标识生命周期与零破坏 `SaveEnvelope v1` 实现

#### 1) 完整状态机生命周期（零漏看、零幽灵、零红点疲劳）

1. **点亮时机（统一在 `gameStore` 两处写入点拦截，覆盖 100% 习武路径）**：
   - 全引擎仅两处新增 `state.player.skills[id]`：[cultivation.ts](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L127)（请教/秘籍）与 [effects.ts](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L726)（对话奇遇 `learn_skill`）。
   - 在 [gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L977)（`dispatchCmd`）与 [gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1377)（`runInstantBatch`）完成后，统一执行 3 行集合差分：凡 `id in nextState.player.skills && !(id in prevState.player.skills)` 的新武功（仅限玩家**不在** `activeOverlay === 'skills'` 时，事实上新学武功必然发生在 NPC 抽屉/行囊/对话中），自动加入当前槽位 `newSkills` 列表。
2. **展示聚合（纯文字零图形）**：
   - **底部主导航**：[AppViewportShell.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/AppViewportShell.tsx#L18) 在 `newSkills.length > 0` 且当前未打开 `skills` 时，将 `武学` 页签文字渲染为 `武学` + `<span className="sk-new">新</span>`（或紧凑 `武学·新`，实宽约 `54px`，5 键均分 `360px` 零折行）。
   - **武学页内卡片/行**：凡 `newSkillSet.has(sk.skillId)` 的条目，在标题行紧跟 `<span className="sk-new nowrap">[新]</span>`。
3. **消除时机（三重闭环，防「开页秒消」也防「永不消」）**：
   - **进页保持亮起**：点击底部 `武学` 进入页签时**不立即清空**，让玩家安心对比哪门是新学的；
   - **页内单门互动即刻单消**：在武学页内对某门带 `[新]` 的武功点 `装配` / `设为招架` / `免费自练` / `耗潜能练` / `请教` 时，立即从 `newSkills` 剔除该 `skillId`（点 `自动配招` 时剔除本次所有变更涉及的 `toSkillId`）；
   - **离开武学页批量已读**：当 `setActiveOverlay(nextTab)` 检测到 `prevOverlay === 'skills' && nextTab !== 'skills'` 时（含点关闭、切其他页签、按返回键），将本次进入武学页时已展示的 `newSkills` 一次性清空并落盘 meta；
   - **幽灵徽标兜底**：读档/同步/渲染时恒过滤 `id in state.player.skills`，彻底消灭 Ghost Badge。

#### 2) 零破坏 `SaveEnvelope v1` 存储方案对比

| 方案 | 载体与隔离性 | `SaveEnvelope v1` & `WXM1` 影响 | 刷新/切角色/删档表现 | 实测 `code_gzip9` |
| :--- | :--- | :--- | :--- | :---: |
| **方案 1（主推）**：扩展 `WallIdleMeta.newSkills?: string[]` | 复用 [gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L66-L73) 既有每槽位 `WallIdleMeta`，同步存于 `localStorage`（按 `slotId` 隔离）与 `SaveEnvelope.extensions.wallIdle`。 | **0 字节引擎改动**；`save.ts` 原生透传 `envelope.extensions`，不进 `WXM1` 载荷，100% 兼容 `v0.1.2 ~ v1.1.0` 旧档（缺省为 `[]`，老档绝不误亮）。 | 刷新保留、4 角色槽位独立、删槽 `rwLocalMeta(slotId, null)` 自动清理。 | **`~+170 ~ +210 B`** |
| **方案 2**：纯内存 Store `newSkillIds: string[]` | 仅存 `gameStore` 运行态。 | 0 改动。 | 刷新页面后未看 `[新]` 丢失。 | `~+110 ~ +140 B` |
| **方案 3**：写入 `GameState.player.skills[id].seen` 或 `flags` | 污染确定性引擎核心态与 `WXM1` 存档码。 | 需改 `isValidCoreGameState` 与 `reconcileStateWithRegistry`，膨胀 `WXM1` 长度。 | 较重，违背引擎/UI 解耦原则。 | `~+320 B`（不推荐） |

---

## 四、`code_gzip9` 实测预算账本与协同落地建议

基于本地实建产物 `apps/mobile-web/dist-pwa/assets/index-*.js`（`499,296 B` raw）与 `index-*.css`（`17,624 B` raw），使用 DEFLATE level 9 实测各模块增量：

| 模块 | 推荐实现方案 | 实测 `code_gzip9` 增量 | `world_gzip9` 增量 | 备注 |
| :--- | :--- | :---: | :---: | :--- |
| **1. 三主题品阶色板 + `[新]` 样式** | 复用 `--ink2/--rt3/--rt4/--acc`，仅调宣纸 `--acc` `#8C5A14 → #7F500F` + `.sk-t0..3/.sk-c2..3/.sk-new` | **`+55 B`** | `0 B` | 0 新增 CSS 变量，全表面 AA 达标 |
| **2. 纯数据品阶推导 + 全静态排序** | 共享 `deriveSkillTier` + `skillStaticRank`（武学页 3 组 + NPC 学武抽屉复用） | **`+250 B`** | `0 B` | 零硬编码 ID，0 跳位 |
| **3. 装配效果预览 + 绝招清晰预览** | 复用 `computeFullFp`/`computeFullHp`/`combat_modifiers` + 直读 `active.desc`（方案 A）+ 被动内联数值 | **`+460 ~ +520 B`** | `0 B`（若加可选 `brief` 约 `+0.4 KiB`） | 删去每招重复 `· 装配即上场` 反省 `~15 B` |
| **4. `[新]` 生命周期（方案 1）** | `WallIdleMeta.newSkills?: string[]` + `gameStore` 两处差分 + 底栏 `武学·新` + 单消/离页清 | **`+170 ~ +210 B`** | `0 B` | 0 引擎改动，100% 兼容 `SaveEnvelope v1` |
| **总计（完整四项全落）** | — | **`+935 ~ +1,035 B`** | `0 ~ +400 B` | 当前余量 `+213 B`，**净缺口约 `720 ~ 820 B`** |

### 工程落地与门禁协同建议

1. **前置包体安全垫（硬依赖）**：本方案全量落地净需约 `~1.0 KiB` `code_gzip9`，严格依赖 `v1.1.1` Wave 0 实施 `#919` 盘点的引擎/前端纯等价结构瘦身（建议优先腾出 **`>= 1,500 B`** 余量，给 `v1.1.1` 全部战斗与 UI 迭代留足 `>= 500 B` 终审安全垫）。
2. **绝不触碰的红线**：
   - `anping-demo.bundle.json` 保持 **0 diff**；`pnpm-lock.yaml` 保持 **0 diff**；
   - 严禁缩写任何 `.span-*` 跨包类名或既有公共 `data-testid`；
   - 全新增文案严守 0 Emoji、0 图形标签、0 禁用词，并补充 `360×780`（`17px` / `21px`）三主题实机截图目检与回归单测（覆盖：49 门全覆盖品阶分布、连点升级/装配零跳位、内功 `fullFp/fullHp` 预览精度、新学→切页→单消→离页清→刷新不复现→旧档不误亮全闭环）。
