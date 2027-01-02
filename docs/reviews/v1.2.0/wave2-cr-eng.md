# v1.2.0 Wave 2 独立工程、包体与 CI 门禁复审报告（CR-2 · CR-ENG · R1 + R2 终审）

- **审查对象**：`v1.2.0` Wave 2 R2 五组并行语料集成与 CI 门禁挂载（板报 `#1363`；6 份独占 YAML 分片 R2 重编产物 + `.github/workflows/deploy.yml` 挂入 `pnpm check:social-banter`）
- **审查基准**：[v120-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md)（v1.2）、[v120-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-control-ledger.md)（v1.2）、协调者 `#1347` / `#1362` 裁决（`world_gzip9 <= 220 KiB < 256 KiB`）
- **审查方式**：严格只读 YAML/源码/测试，在 R2 重编后独立重跑 WSL 全部核心工程/CI 门禁并实测精确壁钟耗时 + 自定义全量分片结构/卫生/产物一致性脚本审计
- **最终签字**：**`WAVE2-SIGN-OFF: PASS (P0=0, P1=0, P2=0)`**（与 `@v120-cr-ux` `#1364`、`@req-align-auditor` `#1365` 达成 CR-2 三路一致 PASS，放行进入 Wave 3 发版）

---

## 1. Wave 2 R2 独立 WSL 门禁复验与 CI 耗时安全总表（全部 exit=0）

| 门禁 / 核查项 | R2 独立复验实测结果 | R2 实测壁钟耗时 | CI 超时风险 | 判级 |
|---|---|---:|---|---|
| `pnpm check:social-banter`（非 seed 全量） | `[V120-GATE-OK] mode=full`：`L1=63+24+2/12ties/20deeds/10hubs`、`L2=1460 (0 ghost)`、`L3A=9945 (0 Red-01..15)`、**`L3B=2856 templates/19 stages`**、`L4=407 real bouts (0 PRNG drift)` | **`4.66 s`**（R1 `3.18 s`） | 极低（`< 6 s`） | PASS |
| `pnpm content:lint` | `anping-demo`（`3/2/8/6/2`, `hash=9a356704a90a`）& `wuxia-world`（`44/63/49/84/59`, `hash=f77f5e3afd74`）0 错误 | **`6.83 s`** | 极低 | PASS |
| `pnpm --filter @wuxia/content-schema test` | `7/7` 文件 / `39/39` 用例全绿；`v120-social-banter-schema.test.ts` **`2.78 s`**；最慢单测 `v111-schema-patches-and-guards.test.ts` 为 **`4.67 s`**（显式超时 `30 s`，余量 `6.4×`） | Vitest **`21.05 s`**（壁钟 `32.77 s`） | 安全（所有重用例均有 `30 s` 超时） | PASS |
| `pnpm --filter @wuxia/engine test` | `30/30` 文件 / `227/227` 用例全绿；含 [v1010-force-terminology-guard.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v1010-force-terminology-guard.test.ts)（`0.63 s`，全库 `0` `心法` / `0` `周天`）与 [v120-social-banter-engine.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v120-social-banter-engine.test.ts)（`1.57 s`，饱和 `WXM1 <= 3,000`） | Vitest **`21.77 s`**（壁钟 `34.35 s`） | 安全 | PASS |
| `pnpm content:balance-check` | `Gate-M6 786/0/0` + `Gate-M5F 92/0/0`；**`duel·classic_free vs 明心禅师: inhales=79`**（全量 2,856 模板下仍 0 PRNG 漂移） | **`7.54 s`** | 极低 | PASS |
| `pnpm check:cleanroom` | `185` 文件 / `0` 违例 | **`1.85 s`** | 极低 | PASS |
| `pnpm check:zero-graphics` | `5` 清单 + `105` 文件 / `0` 违例 | **`1.87 s`** | 极低 | PASS |
| `pnpm check:pwa-artifacts -- --all` | `code_gzip9=189,611 B`（`<= 190,000 B < 192,512 B`，余 `+2,901 B`；`css=4,604 B` + `js=185,007 B`）；**`world_gzip9=211,651 B`**（`206.69 KiB <= 220 KiB < 256 KiB`，距 256 KiB 余 `+50,493 B`）；`sw_sri=6/6`；`zod_leaks=0`；`CAP=5/0` | **`0.99 s`** | 极低 | PASS |
| `pnpm -r typecheck` / `pnpm lint` | R1 实测 `4/4` 与 `0/0`（R2 仅改动纯 YAML，源码 `0` diff） | — | 正常 | PASS |
| `/ws doctor` | `Doctor OK: 0 errors, 0 warnings.` | `2.41 s` | 极低 | PASS |

---

## 2. Wave 2 R2 改动边界、产物同步与卫生核查

### 2.1 边界与零污染核验
- **改动严格收敛**：相对 Wave 1 R3 终版，仅改动 6 份 `content/packs/pack3_jianghu_finale/*.yaml`、重编 `wuxia-world.bundle.json` / `dist-pwa` / `dist-cap`、[.github/workflows/deploy.yml](file:///D:/projects/wuxia-mud/.github/workflows/deploy.yml#L32-L38)（仅 `+1` 行 `pnpm check:social-banter`）与 `workspace/`。
- **源码与测试零改动**：`packages/**`、`apps/**`、`scripts/**` 相对 Wave 1 R3 均 `0` 改动；禁改区（`vite.config.ts` / `pnpm-lock.yaml` / `content/core/**` / `content/packs/anping_demo/**` / `apps/cli-runner/**`）及既有 63 份单测严格 `0` 改动。
- **`anping-demo.bundle.json` 字节冻结**：SHA-256 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（`0` diff）。
- **多端世界包字节一致性**：`packages/content-schema/dist/wuxia-world.bundle.json`（`content_hash = f77f5e3afd74...`）与 `apps/mobile-web/dist-pwa/content/wuxia-world.6a33c3fe0097.json`、`apps/mobile-web/dist-cap/content/wuxia-world.6a33c3fe0097.json`（`843,153 B`，`world_gzip9 = 211,651 B`）哈希完全同步（`hashMatch=true`）。

### 2.2 全量 6 分片 R2 结构与文件卫生实测

| 文件 | R2 体积 | 行数 | BOM | CR | Emoji | `心法`/`周天` |
|---|---:|---:|---|---:|---:|---:|
| [social_graph.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/social_graph.yaml) | `13,554 B` | `144` | `false` | `0` | `0` | `0` |
| [social_out_of_combat.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/social_out_of_combat.yaml) | `86,594 B` | `1,893` | `false` | `0` | `0` | `0` |
| [banter_core.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_core.yaml) | `49,009 B` | `934` | `false` | `0` | `0` | `0` |
| [banter_voices_orthodox.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_voices_orthodox.yaml) | `65,486 B` | `1,646` | `false` | `0` | `0` | `0` |
| [banter_voices_jianghu.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_voices_jianghu.yaml) | `58,129 B` | `1,551` | `false` | `0` | `0` | `0` |
| [banter_voices_villain.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_voices_villain.yaml) | `67,689 B` | `1,856` | `false` | `0` | `0` | `0` |
| [deploy.yml](file:///D:/projects/wuxia-mud/.github/workflows/deploy.yml) | `2,038 B` | `71` | `false` | `0` | `0` | `0` |

- **R2 合并后编译库统计**：`63` 节点、`12` 显式边、`20` 事迹、`10` 枢纽、`6` 小事迹回响（`24` 句）、`89` meta（`63+24+2`）、`13` 声线（`186` 动作前缀 + `704` 声线台词）、`22` 名宿覆写（`394` 句）、`400` 规则（`928` 句，**`0` 重复 ID**，且 `banter_core.yaml` 全部 `77` 条公共兜底规则严格标 `pri: -1`、`0` 越权）、`620` 战外社交句、`78` 结算变体——L3B 机检模板总计 **`2,856` 条**（含结算总计 **`2,934` 条**）。

### 2.3 `.github/workflows/deploy.yml` 洁净环境冷启动核验
- [deploy.yml](file:///D:/projects/wuxia-mud/.github/workflows/deploy.yml#L32-L38) 顺序为 `pnpm content:lint` -> `pnpm content:build` -> `pnpm content:balance-check` -> **`pnpm check:social-banter`** -> `pnpm -r typecheck` -> `pnpm lint` -> `pnpm -r test` -> `check:cleanroom` -> `check:zero-graphics` -> `build:pwa` + `check-pwa-artifacts --pwa` -> `build:cap` + `check-pwa-artifacts --cap`。
- [check-v120-social-banter.mjs](file:///D:/projects/wuxia-mud/scripts/check-v120-social-banter.mjs#L4-L34) 由 `tsx` 直接加载 TS 源码并仅依赖前序 `pnpm content:build` 产出的 `wuxia-world.bundle.json`，空白 CI checkout 冷启动安全且耗时 `< 5 s`。

---

## 3. 签字结论

**`WAVE2-SIGN-OFF: PASS (P0=0, P1=0, P2=0)`**

Wave 2 R2 五组语料合并零冲突（`400` 规则 `0` 重复、`77` 公共规则 `100% pri: -1`、`2,856` L3B 模板）、包体与 CI 耗时安全充裕（`code_gzip9=189,611 B`、`world_gzip9=211,651 B / 206.69 KiB`、`check:social-banter=4.66 s`）、`anping-demo` 字节冻结与 PRNG 位级守恒（`inhales=79`）全绿，CR-ENG 正式签放封单 Wave 2 并进入 Wave 3 发版！
