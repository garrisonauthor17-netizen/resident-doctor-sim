# 文件所有权与并行协作约定

> 基线：2026-12-26 第 0 波 + 第 0.1 波随机病例库增量（D-015），由架构 Worker 建立，配套 [任务板](./task-board.md) 与 [决策记录 D-011](./decisions.md)。本文件解决“谁能改哪个文件”，不改变主人决策或各工作包的任务范围。路径均相对仓库根目录 `D:/night_shift_unfinished`。

## 1. 总原则

1. **一个路径只有一个写入所有者。** 其他 Worker 可以只读、引用、在报告中提出修改请求，但不直接编辑、格式化或重命名所有者的文件。
2. **先看契约，再写实现。** `src/content/schema.ts`、`src/index.ts`、`package.json`、构建与测试配置、本文档所列公共契约由架构（ARCH）维护；工作包通过主智能体提交“契约变更请求”，由 ARCH 评审并集中修改。
3. **工作包只改自己的分支与范围。** 并行期间每个工作包从主智能体指定的基线开始，在自己的分支/工作树提交；只暂存自己范围内的改动，不 `git add -A` 扫入他人文件，不 force-push、不改写公共历史。由主智能体安排合入顺序，ARCH 负责或复核最终集成。
4. **目录所有权先于“顺手修复”。** 发现别的模块有 bug：在报告中给最小复现、期望/实际与建议补丁；在 `tests/qa/**` 加黑盒回归测试，或由对应所有者修复。不要跨目录直接改。
5. **正式内容与架构演示 fixture 分开。** `src/content/demoPack.ts` 与 `src/content/demoPoolPack.ts` 只是引擎/ UI 占位 fixture（ENG 所有），不是剧情交付物。正式叙事写进 `content/packs/**` 与 `content/cases/**`（均 NAR 所有）：前者负责夜班/拍点/病例池编排与结局，后者负责可复用的单个病例模板；正式审校记录写进 `content/reviews/**`（MED 所有），不直接改正式剧情、来源声明或代码。
6. **生成物不手改、不入库。** `dist/**`、测试覆盖率目录、缓存等由命令生成；当前 `.gitignore` 已排除 `dist`、`node_modules`、coverage 等。不要提交构建产物、真实日志或任何凭据。`public/**` 的原创占位图和 `package-lock.json` 属于例外：后者是依赖锁，前者是源码资产，均需入库。
7. **不得越出项目范围。** 只操作本仓库授权路径，不读写 `D:/zhapi_hospital_research` 或其它项目、系统凭据库、个人账号秘密。需要新权限、外部账号或发布操作时由主智能体决定，不自行外联。

## 2. 所有者代号

| 代号 | 工作包 | 主要职责 |
| --- | --- | --- |
| **ARCH** | 架构与集成 | 公共契约、构建/依赖、跨包集成、决策记录、最终合并复核 |
| **ENG** | 引擎核心 | 领域类型、条件/效果、结算、内容校验/编译、存档与持久化 |
| **UI** | UI/HUD 与惊悚演出 | 主入口、界面、HUD、可访问性、视觉/音频演出、PWA 外壳 UI、原创前端资产 |
| **EDITOR** | 内容包/夜班编辑器 | 本地浏览器编辑器、草稿、schema 驱动的编辑/校验/浏览视图 |
| **NAR** | 剧情内容 | 系列圣经、正式内容包、角色/夜班/线索/结局文本与叙事文档 |
| **MED** | 医学审校 | 医学资料、来源登记、审校台账、风险意见与覆盖脚本 |
| **QA** | QA 与发布 | 端到端/可访问性/离线/构建验证、CI/发布工作流、质量与发布文档 |

> 工作包代号不是新的角色授权；实际派发以主智能体的任务说明为准。未派发的工作范围保持原所有者，任何 Worker 不因“刚好看到”而获得写入权。

## 3. 当前文件与目录归属表

下表是第 0 波结束时的精确基线；后续新文件按第 5 节“未来路径”归属。

### 3.1 ARCH — 架构与集成（唯一写入）

| 路径 | 说明 | 变更要求 |
| --- | --- | --- |
| `package.json`、`package-lock.json` | 依赖、脚本、Node 版本 | 新依赖/版本/脚本仅 ARCH 修改并同步锁文件；先确认需求与许可 |
| `tsconfig.json`、`vite.config.ts`、`vitest.config.ts` | TS/Vite/Vitest 构建配置 | 构建入口、PWA 插件、路径别名、测试环境变更由 ARCH 评审；提出方能给配置草案 |
| `index.html`、`.editorconfig`、`.gitignore` | 主 HTML 入口与仓库基础规则 | 新根级入口或忽略规则由 ARCH 统一加；EDITOR 的独立入口见下 |
| `src/index.ts` | 核心库公共出口 | 新公开 API 由对应所有者实现后向 ARCH 提案导出；不要让 UI 深链内部文件作为长期契约 |
| `src/content/schema.ts` | 内容包纯数据契约（判别联合与版本常量） | 共享契约，ENG/EDITOR/NAR/MED/UI 只读；结构改动必须先过契约变更 |
| `docs/architecture.md`、`docs/decisions.md` | 架构说明、决策记录 | ARCH 维护；其他人以报告/提案贡献，不直接改历史结论 |
| `docs/ownership.md`、`docs/task-board.md` | 所有权与任务板 | ARCH 维护并与主智能体同步；工作包完成状态由主智能体/ARCH 回写，Worker 不自行改派 |
| `README.md`、`LICENSE`、`LICENSE-CONTENT` | 项目总览、MIT、CC BY-NC-SA 4.0 | ARCH 维护；许可政策属于项目主人，不由单个工作包变更 |

### 3.2 ENG — 引擎核心（唯一写入）

| 路径 | 说明 | 备注 |
| --- | --- | --- |
| `src/domain/**` | `types.ts`、`state.ts` 等领域类型、状态不变量辅助 | 类型与 `schema.ts` 相互依赖时由 ENG 与 ARCH 配对改，不能绕开 ARCH 单独改 schema |
| `src/engine/**` | 条件/效果求值、统一错误、`applyChoice`/继续开放结局、`rng.ts` 纯函数加权抽样与病例池调度（目前在 `engine.ts`） | 纯函数/显式输入、不可变、无 UI/存储/系统时钟；随机只用存档内 `rng` 状态，不调用 `Math.random()` |
| `src/persistence/**` | 存档封套、严格解析、浏览器 `SaveStore` 适配器 | 不含 React；不隐式迁移 |
| `src/content/compile.ts`、`src/content/validate.ts` | 内容包编译与校验 | schema 本身的字段定义归 ARCH；错误码/诊断/索引逻辑归 ENG |
| `src/content/demoPack.ts`、`src/content/demoPoolPack.ts` | 旧式两夜占位 fixture / 随机病例池占位 fixture | 只供机制、UI 联调与测试，不是正式剧情；正式内容归 NAR |
| `tests/engine.test.ts`、`tests/content-validation.test.ts`、`tests/persistence.test.ts`、`tests/case-scheduler.test.ts`、`tests/fixtures.ts` | 引擎/校验/存档/病例池与调度测试及 fixture | 新测试可置于 `tests/engine/**`、`tests/persistence/**`、`tests/content/**`、`tests/cases/**`；其他人只读。`tests/qa/**` 是 QA 的独立黑盒/性质/长跑测试，不共写本行文件 |

### 3.3 UI — UI/HUD 与惊悚演出（唯一写入）

| 路径 | 说明 | 备注 |
| --- | --- | --- |
| `src/main.tsx` | React 挂载入口、PWA 注册/加载 UI 入口 | 只做 UI 组合；不把规则写进入口 |
| `src/ui/**` | 当前 `src/ui/App.tsx`（固定使用随机病例池占位包，含可选种子输入、队列/拍点 HUD 与自动存档接线）；后续 HUD、线索、关系、历史、演出组件与 hooks | UI 可重构自己的子目录；不得深改引擎/存档规则，不在组件里重算抽取/权重/结局；切换正式内容包由 ARCH 接线 |
| `src/styles/**` | 当前 `base.css` 及后续主题/响应式/动效样式 | 只用原创或明确许可的资产；不引远程字体/图片/CSS |
| `public/**` | 当前 `icon.svg`、`icon-192.png`、`icon-512.png`、`manifest.webmanifest` 与后续原创静态资产 | 新增二进制/音频/图片须登记来源与许可；不夹带外部品牌素材 |
| `scripts/generate-icons.mjs` | 原创几何占位图标生成脚本 | UI 可改；改后重新生成并核对 `public/**` 产物 |
| `tests/smoke.test.ts`、`tests/ui/**` | 当前入门冒烟与后续组件/交互测试 | UI 自带 fixture 放 `tests/ui/`；不要依赖修改 `tests/fixtures.ts` |
| `docs/ui/**` | 界面规范、交互说明、可访问性/素材来源记录 | 新建文档目录；不要改 `docs/decisions.md` |

> `vite.config.ts` 的 PWA 插件、入口/基址仍由 ARCH 维护。UI 若需要不同的预缓存清单、更新提示或独立入口，提交精确配置提案给 ARCH，不直接修改构建配置来“试一下”。

### 3.4 EDITOR — 内容包/夜班编辑器（唯一写入）

| 路径 | 说明 | 备注 |
| --- | --- | --- |
| `src/editor/**` | 编辑器源码、组件、样式、本地状态与导入导出逻辑 | 不与主游戏 UI 混写；调用 ENG 的公开校验/编译 API |
| `tests/editor/**` | 编辑器单元/交互/round-trip 测试 | 需要浏览器依赖由 ARCH 加到架构依赖，EDITOR 不改 manifest |
| `tools/editor/**` | 可选本地启动脚本、schema 文档生成或 CLI 辅助 | 不能写入正式游戏秘密或绕过类型校验 |
| `editor.html`（尚未创建，经 ARCH 批准入口后归 EDITOR） | 独立编辑器静态入口 | Vite 多入口/脚本由 ARCH 改；创建前先在报告里说明目标入口名 |
| `content/drafts/**` | 编辑器产生的草稿、导入样例、测试用坏包/好包 | 仅限草稿；不能直接写 `content/packs/**` 或 `content/reviews/**` |
| `docs/editor/**` | 编辑器用户手册、快捷键、格式说明 | 不改共享决策历史；契约问题走提案 |

> 病例编辑能力若拆为独立子模块，统一放在 `src/editor/cases/**`（单病例/变体/来源/审校状态表单）与 `src/editor/pools/**`（病例池、过滤器、权重倍率、模拟抽取视图）；两处均归 EDITOR。编辑器不得自动改 `source`/`reviewStatus` 为“已批准”，只能显式编辑草稿并展示校验/审校意见。

### 3.5 NAR — 剧情内容（唯一写入）

| 路径 | 说明 | 备注 |
| --- | --- | --- |
| `content/packs/**` | 正式原创内容包（JSON，按 `schemaVersion` 校验） | 包结构/条件/效果只能使用受支持契约；修订记录/来源写入自身包元数据或叙事文档 |
| `content/cases/**` | 正式可复用病例库：每个病例独占 `content/cases/<case-id>/`，主文件为单个 `CaseDefinition` 的 `case.json`，可附叙事/来源说明 | NAR 唯一写入；`source` 与 `reviewStatus` 必须如实填写，`approved` 只能依据 MED 台账结论；正式病例不得从 demo 复制后改名为“正式” |
| `content/bible/**` | 系列圣经、角色/医院/夜班设定表、长期线索矩阵、分支/结局规划 | 原创；不得复制既有作品角色/病例/文本/素材 |
| `docs/narrative/**` | 叙事规范、内容警告、伏笔/回收与开放结局说明、长流程编排 | 不自行写医学定论；争议交 MED |
| `tests/narrative/**` | 剧情内容包的验证、关键路径/结局可达性、文本引用完整性测试 | 使用公开 API；不要修改引擎测试或 QA 测试 |

> NAR 不修改 `src/**`、`tests/fixtures.ts`、`package*.json`。病例库与病例包分工：`content/cases/**` 是单病例模板（含变体子图、来源、审校状态）的唯一事实源；`content/packs/**` 是夜班流程/拍点与病例池编排，装配后 `cases[]` 与病例库保持逐字段一致，不另外维护一份“手改副本”。病例库到 `ContentPack.cases[]` 的装配/校验工具由 ARCH 在正式内容接入时提供；在那之前 NAR 可在自己的测试/草稿中只读导入单病例并组装为已校验对象，不声称装配器已存在。是否接入默认 UI 由 ARCH 集成（当前界面只加载 `demoPoolPack`；旧式 `demoPack` 仅作测试夹具），NAR 不直接改 `src/ui/App.tsx`、`src/content/demoPack.ts` 或 `src/content/demoPoolPack.ts`。

### 3.6 MED — 医学审校（唯一写入）

| 路径 | 说明 | 备注 |
| --- | --- | --- |
| `docs/medical/**` | 审校标准、来源质量分层、风险分级、术语/边界说明、审校报告 | 仅给出有来源的审校意见/资料；不代替临床诊疗或人类顾问 |
| `content/medical/**` | 可引用的医学资料条目、结构化来源登记、声明模板 | 记录来源、版本/访问日期、适用范围、许可/引用方式；不引入未授权全文 |
| `content/reviews/**` | 按内容包/版本组织的审校台账、逐条意见、状态与签字记录 | 用稳定 ID 指向内容包；MED 不直接改 `content/packs/**`，修订由 NAR 完成 |
| `content/reviews/cases/**` | 单病例来源核验、随机变体逐项审校、风险等级与最终状态建议 | MED 唯一写入；按 `caseId`/变体 `variantId`/节点 id 定位；NAR 依据意见修订并升版本，但不得自行把 `reviewStatus` 改成 `approved` |
| `scripts/medical/**` | 覆盖检查、台账 schema/引用完整性的校验脚本 | `package.json`/CI 挂钩由 ARCH/QA 审核集成；脚本失败必须可解释 |
| `tests/medical/**` | 覆盖脚本/台账解析的测试与样例 | 不把审校资料误当玩法存档 |

> 医学审校不直接改 `src/**` 或 UI 呈现；若需在编辑器/审核工具中显示批注，由 EDITOR/UI 读取侧车格式实现并协调。自动发布门禁在第 0 波尚未存在，见任务板 MED-103。

> `CaseDefinition.source` 是 NAR 的来源声明，`reviewStatus` 是技术门槛，二者都不等于医学审校结论。`reviewStatus: 'approved'` 的正式病例必须能对应 MED 的审校记录；占位开发包显式放开 `placeholder` 只为联调。

### 3.7 QA — QA 与发布（唯一写入）

| 路径 | 说明 | 备注 |
| --- | --- | --- |
| `tests/e2e/**`、`tests/accessibility/**`、`tests/qa/**` | 真实浏览器端到端、离线、可访问性、回归/跨模块 QA 测试 | QA 不改其他所有者的测试；发现缺陷通过报告和回归用例协作 |
| `tests/qa/cases/**`、`tests/qa/pools/**` | 病例池性质测试、跨种子长跑/重放/分布审计与坏存档矩阵（新文件，不替代 ENG 的单元测试） | QA 唯一写入；只调用公共 API，不直接改调度实现或复制规则 |
| `scripts/check-dist.mjs` | 静态产物检查（由 ARCH 基线移交 QA） | 不得直接放宽外链/外部资源限制来让检查变绿；豁免须 ARCH/QA 共同评审并留决策 |
| `scripts/qa/**` | 新检查脚本、构建报告、测试 fixture（放 `tests/qa/fixtures/**` 等） | 新增根脚本名先与 ARCH 协调并更新 `package.json` |
| `.github/workflows/**` | 授权后启用的 CI 与后续 Pages/发布工作流（模板见 `docs/ci-workflow.template.yml`，当前未激活） | 工具链版本/依赖命令变化先与 ARCH 对齐；发布上线仍需主人/主智能体批准 |
| `playwright.config.ts`（将来新增） | 端到端测试配置 | 依赖安装/锁文件仍由 ARCH 完成 |
| `docs/qa/**`、`docs/release/**` | 测试计划、浏览器矩阵、缺陷与验收证据、发布清单、回滚/回滚检查 | 不写未经实测的“已通过”；不改决策历史，发现需决策项上报 |

### 3.8 当前没有所有者的路径

第 0 波之后新增且未列入第 5 节的根目录/文件，默认归 ARCH 协调后再写。不要以“临时文件”“先放这里”为名写入其他项目、用户目录、系统目录或别人的所有权范围。`dist/**` 与 `node_modules/**` 是生成/依赖目录，不属于任何编写者。

## 4. 共享契约的变更流程

```text
发现契约缺口（schema / 公共导出 / 构建配置 / 依赖 / 所有权）
        │
        ▼
在工作报告中写“契约变更请求”
  - 背景与必须解决的问题
  - 拟改类型/字段/API 的最小签名
  - 对旧内容包与旧存档的兼容影响（是否需升版本/ADR/拒绝策略）
  - 受影响工作包与迁移步骤
  - 应新增/更新的测试与文档
        │
        ▼
主智能体转交 ARCH → ARCH 评审/必要时记入 decisions.md
        │
        ├─ 接受：ARCH 改共享契约/依赖/配置（或明确授权写入）
        │           ENG/EDITOR/UI/NAR/QA 在各自范围内适配并测试
        │
        └─ 暂缓/拒绝：请求方保持旧契约，或只产出提案/实验分支，不先合入半成品
```

### 4.1 典型场景

- **需要新 schema 字段/新条件或效果类型**：ENG 或 NAR/EDITOR/UI 提请求 → ARCH 与 ENG 评审、决定是否影响存档/旧包 → 改 `schema.ts`（ARCH）、`compile/validate/engine`（ENG）、必要的测试和文档；NAR 才可写正式内容使用新字段。不得先写“扩展字段”再靠类型断言绕过。
- **新依赖（组件测试、E2E、OCR、图标、样式库等）**：需求方在报告中列包名、用途、版本/许可、是否纯开发依赖 → ARCH 判断并只由 ARCH 改 `package.json`/`package-lock.json` → 需求方使用。无必要不引入运行时依赖，不引入远程 CDN 资源。
- **公共导出**：ENG 实现新函数后报给 ARCH，由 ARCH 更新 `src/index.ts` 并在报告中告知 UI/EDITOR/QA；不要要求其他包直接深链 `src/engine/internal-*` 作为长期 API。
- **修改他人文件以修复阻塞缺陷**：先报告主智能体；由对应所有者修，或在任务 brief/交接记录中明确临时授权（谁、哪些文件、何时归还）。临时授权必须写进工作包报告，不因“只有一行”省略。
- **跨包集成（如正式包接入 UI、编辑器挂到构建入口、审校校验进入 CI）**：由主智能体排集成点；ARCH 统一改公共入口/构建/依赖；各所有者提供已测试的模块与验收清单，不在对方目录里临时拼接。

## 5. 未来路径与新增文件归属

下列路径当前不存在，先约定归属，避免 W1 并行时争抢；实际创建仍需满足相应任务和依赖。

| 未来路径/模式 | 所有者 | 创建/集成前提 |
| --- | --- | --- |
| `src/content/packs.ts` 或其它正式包索引/注册文件 | ARCH | 由 ARCH 按 NAR 的已校验正式包生成/编写，并接入 UI；NAR 不自注册到运行入口 |
| `src/engine/extensions/**`、`src/engine/trace.ts` 等引擎子模块 | ENG | 仍归引擎包，不修改 `schema.ts` 前先走契约流程 |
| `src/persistence/migrations/**` | ENG（ARCH 评审） | 迁移策略经主人/主智能体决定并写入 decisions.md 后才实现 |
| `src/ui/hud/**`、`src/ui/horror/**`、`src/hooks/**` 等 | UI | 保持在 UI 公开出口/入口内；测试放 `tests/ui/**` |
| `src/editor/**`、`tools/editor/**`、`editor.html` | EDITOR | `editor.html` 加入构建需 ARCH 修改 `vite.config.ts`；编辑器先保证自身可独立加载/测试 |
| `content/drafts/**` 与 `content/packs/**` | 分别 EDITOR / NAR | 草稿晋升为正式包由 NAR 验收并移动/重写为正式包，不跨目录直接覆盖 |
| `src/editor/cases/**`、`src/editor/pools/**`、`content/drafts/cases/<case-id>/**`、`content/drafts/pools/**` | EDITOR | 仅草稿；可导入/编辑/导出 `CaseDefinition` 和池配置，不能写 `content/cases/**`、`content/packs/**` 或改审校状态 |
| `content/cases/**`、`content/cases/<case-id>/**`、`content/cases/<case-id>/case.json` | NAR | 正式病例库；创建/更新须保持 `source`、`reviewStatus` 与 MED 记录一致；装配器由 ARCH 提供 |
| `content/reviews/**`、`content/medical/**` | MED | 不可由 NAR/EDITOR 改审校状态；编辑器可只读展示 |
| `docs/adr/**` 或其它架构分册 | ARCH | 或直接追加 `docs/decisions.md`，主智能体决定组织方式 |
| `docs/design/**`、`docs/ui/**` | UI | 不涉决策历史；跨包决策回写由 ARCH 完成 |
| `docs/editor/**`、`docs/narrative/**`、`docs/medical/**`、`docs/qa/**`、`docs/release/**` | 各自工作包 | 见上表，不互相覆盖 |
| `.github/workflows/**`（获授权后）、`docs/ci-workflow.template.yml`、`scripts/check-dist.mjs`、`scripts/qa/**`、`tests/e2e/**`、`tests/qa/**`、`tests/accessibility/**` | QA | 当前模板未激活；发布上线前需主人/主智能体批准；工具依赖由 ARCH 加 |
| `scripts/medical/**`、`tests/medical/**` | MED | 纳入 `npm run check`/CI 之前由 ARCH/QA 评审 |
| 根目录 `editor.html`、其他新配置/脚本/README 片段 | ARCH（`editor.html` 归 EDITOR，见上） | 根文件一律先与 ARCH 协调；`package.json` 始终由 ARCH 改 |
| `playwright.config.ts`、`playwright-report/**`、`test-results/**` | QA / 生成物 | 配置归 QA；报告为生成物，按 `.gitignore` 不入库 |

## 6. 提交前自检清单（每个工作包）

- [ ] `git diff --name-only`（或对基线 diff）只含自己所有/获授权的路径，没有误改 `package*.json`、锁文件、schema、构建配置、其他人文档。
- [ ] 新文件放在归属目录；新增文档/资产有来源与许可说明（如适用）。
- [ ] `npm run check` 有实际执行记录；只改文档时至少 `git diff --check`，若改动触及代码则跑相应测试并报告结果。
- [ ] 未修改正式剧情中的医学表述（NAR 引用 MED 意见时留审校 ID）；未把未审校占位冒称正式结论。
- [ ] 没有凭据/令牌/个人隐私/未授权素材入 diff；没有操作其他项目或 `D:/zhapi_hospital_research`。
- [ ] 报告写清：完成项、变更文件、验证命令与结果、风险/未决、需要主智能体或 ARCH 处理的事项，并通过本人 `report.py` 交付。

> 所有权冲突时：先停写冲突文件 → 报告主智能体 → 由主智能体裁定/ARCH 更新本文件 → 再继续。不要把冲突悄悄带进合并。
