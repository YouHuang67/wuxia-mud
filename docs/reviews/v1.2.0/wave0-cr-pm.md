# `wuxia-mud` `v1.2.0` Wave 0 前置安全瘦身独立 PM 与需求对齐审查报告（CR-1 · PM）

- **审查角色**：`req-align-auditor`（全周期独立需求对齐与 PM 总控；严格只读源码/YAML/产物，仅写本审阅报告）
- **审查对象**：`v120-wave0-slim` 交付的 Wave 0（`/ws` 任务 `20270102_v120_wave0_pre_slimming_gate`，状态 `pending_review`；分支 `feat/v1.2.0-living-jianghu-social-system`，未 `commit/push`）
- **依据规格**：[v120-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md)（Spec v1.1 §0/§1/§2）& [v120-data-tables.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-data-tables.md)（Table G）
- **签收结论**：**`WAVE0-SIGN-OFF: PASS (P0=0, P1=0, P2=0)`**

---

## 一、一手独立核验汇总表

以下全部结论均由本审查官直接运行 Python 审计脚本、`git diff`、`wsl-pnpm.sh` 及 `ws.py` 独立复测取得（零盲信自报）：

| 核验维度 | Spec v1.1 / `#1299` 硬门禁 | 独立实测一手结果 | 判定 |
| :--- | :--- | :--- | :-: |
| **1. `code_gzip9` 瘦身目标** | 硬门禁 `<= 180,800 B`（目标 `<= 180,600 B`） | **`180,588 B`**（`index-BePZoy9T.js = 176,090 B` + `index-DZDU6p6n.css = 4,498 B`；较 `v1.1.6` 基线 `183,564 B` 净降 **`-2,976 B`**，为 Wave 1~3 留出 **`+3,732 B`** vs `184,320 B`） | **PASS** |
| **2. 世界包、SRI、CAP 与 `zod_leaks`** | `world_gzip9 <= 262,144 B`、`sw_sri=6/6`、`zod_leaks=0`、`CAP=5/0` | `world_gzip9 = 128,124 B`（`wuxia-world.5f91329533f1.json`）、`sw_sri = 6/6`、`zod_leaks = 0`、`CAP = 5/0`（`check:pwa-artifacts -- --all` exit=0） | **PASS** |
| **3. 改动白名单与禁区守卫** | 禁改 `vite.config.ts`、`pnpm-lock.yaml`、`content/core/**`、`anping_demo/**`、`anping-demo.bundle.json`、`TextBlockView.tsx`、`stats.ts`、`save.ts`、`check-pwa-artifacts.mjs`、全 63 份单测 | 实扫 `git diff --name-only` 仅 16 文件（`patches.yaml` + 11 引擎文件 + 3 前端文件 + `workspace/BOARD.md`）；**`FORBIDDEN_HITS = []`**，`anping-demo.bundle.json` SHA-256 严格一致 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（0 diff） | **PASS** |
| **4. `world_copy.x` 零破坏追加与逐字保真** | `x[0..137]` 及 `ed/es/fp/ui/m` 0 修改；新增 `x[138..443]` 全部引用无冗余、占位符 Arity 0 误差、逐字等价 | `patches.yaml` 删除行数 **`= 0`**，`world_copy` 长度 `ed:11, es:4, fp:50, ui:13, m:26, x:444`；`289` 处静态调用 + `16` 处三元动态调用（覆 `32` 索引）精确覆盖 **`306/306`** 新索引（`OOB=0, UNUSED=0, ARITY_BAD=0`）；15 处三元拆合字符串经 `git diff` 逐行核对 100% 语义逐字等价 | **PASS** |
| **5. 前端映射表去重等价性** | 零行为漂移 | `COMPASS_DIR_LABELS = { ...DIR_HINT_ZH, enter: '进', out: '出' }` 与原 `unpackMap` 12 方向键值 100% 一致；`STAT_ZH = SUFFIX_LABELS` 5 属性键值 100% 一致 | **PASS** |
| **6. Day-1 铁律（`LAW-120-05` / Table G.2）与 Demo 实跑** | `idx >= 138` 全部 `wcExt` 带可读中文短兜底（`0` 空串/`'!'`/无汉字/裸 `'{0}'`）；`cli-runner --bundle demo` 实跑无异常 | 实扫全部 `305` 处 `idx >= 138` 调用点 **`BAD_FB = 0`**；独立复跑 `cli-runner --bundle demo`（14 指令全链，exit=0）：`此处无法休息。` / `暂不可用` / `尚未习得武学` / `战斗中不可用` / `【今】所在［录］已录` / `临时存放为空`，0 乱码 0 裸 `!` | **PASS** |
| **7. 全量单测、平衡与洁净门禁** | 63/63 单测全绿（0 测试改动）、`786/0/0 + M5F 92/0/0`、`cleanroom=0`、`zero-graphics=0` | 独立复跑 `-r test`（`exit=0`，4 包全绿）、`content:balance-check`（`786/0/0 + M5F 92/0/0`，`BALANCE-GATE-OK`）、`check:cleanroom`（174 文件 0 违规）、`check:zero-graphics`（5+97 文件 0 违规） | **PASS** |
| **8. 文件卫生与 `/ws` 治理** | UTF-8 无 BOM + LF + 0 Emoji；`/ws doctor` 0/0 | 全 16 改动文件实测 **`HYGIENE_BAD = []`**；`ws.py doctor` = `0 errors, 0 warnings`，`ws.py board --check` = `BOARD.md is in sync.` | **PASS** |

---

## 二、需求对齐与风险核查结论

1. **严格守住「零业务行为变更」**：Wave 0 未引入任何 `v1.2.0` 业务逻辑、未动用 `schemas.ts` 放宽或 `stats.ts` 风险串、未触碰任何测试文件，纯粹通过外置 306 条安全长句与两处零差异静态映射表去重，一举把 `code_gzip9` 压至 **`180,588 B`**，较目标线还多留 `12 B`、较硬红线多留 `212 B`、总计为 Wave 1~3 留出 **`+3,732 B`** 充裕跑道。
2. **彻底根绝 `v1.1.6` `W2-ENG-P1-01` 复发**：全部新增 `idx >= 138` 调用点 100% 带可读短中文兜底且经 `cli-runner --bundle demo` 端到端实测验真，无一处 `'!'` 或空白退化。
3. **无任何遗留 P0 / P1 / P2 阻塞项**，可直接封存 Wave 0 任务卡并进入 Wave 1（双引擎子系统 + 前端轻渲染 + 5 层机检骨架）并行开发。

---

**最终签字**：**`WAVE0-SIGN-OFF: PASS (P0=0, P1=0, P2=0)`**
