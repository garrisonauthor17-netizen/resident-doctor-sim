# 文件所有权与并行协作约定

> 基线：2026-12-26 第 0 波 → 第 0.2 波多科室/诊断模拟基座（v0.3.0，D-016）→ 第 0.3 波规培轮转/岗位权限基座（v0.4.0，D-017）→ 第 0.4 波医生工作站事务内核（v0.5.0，D-018）→ 第 0.5 波规培职业轨道核心（v0.6.0，D-019，定位已被取代）→ 第 0.6 波 D-020 现行口径修订（v0.7.0：规培最后一周、白夜同权、急诊主轴、授权分层）→ 第 0.8 波 D-021 难度分层最小实现（v0.8.0：可选三档标签、池筛选、配置倍率）→ 第 0.9 波 D-022 病例后科普复盘初版（v0.9.0；其强制待读运行时已由 D-023 放宽）→ 第 0.10 波 v0.10.0：D-023 补记旧夜班科普可读可跳过运行时、D-024 职业主线可玩垂直切片与独立存档 → **v0.10.1 整合：D-025 UI 首切片 PR #1 接入主入口、B 案复盘持久化、冒烟证据与首切片内容闸门（见 §12，优先于 §11 及前文冲突描述）**。由架构 Worker 维护，配套 [任务板](./task-board.md) 与 [决策记录](./decisions.md)（D-001–D-025）。本文件解决“谁能改哪个文件”，不改变主人决策或各工作包的任务范围。路径均相对仓库根目录 `D:/night_shift_unfinished`。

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
| **CLIN** | 临床模拟状态机 | 科室/会诊/转诊/诊断时间与证据机制、临床权限与演变内核；只写机制，不写正式病例或医学结论 |
| **TRAIN** | 规培轮转与岗位权限内核 | 阶段/岗位权限交集、带教责任路由、轮转状态同步、培训池/夜班绑定只读查询；依赖 CLIN 公共机制，不改正式内容或医学结论 |
| **WSCORE** | 医生工作站事务内核 | 医嘱/处方/检查/会诊/转诊事务状态机、上级审核、安全拦截、逻辑时钟、危急值与待办派生；只写机制，不写正式医学内容或 UI |
| **UI** | UI/HUD 与惊悚演出 | 主入口、界面、HUD、可访问性、视觉/音频演出、PWA 外壳 UI、原创前端资产 |
| **EDITOR** | 内容包/夜班编辑器 | 本地浏览器编辑器、草稿、schema 驱动的编辑/校验/浏览视图 |
| **NAR** | 剧情内容 | 系列圣经、正式内容包、角色/夜班/线索/结局文本与叙事文档 |
| **MED** | 医学审校 | 医学资料、来源登记、审校台账、风险意见与覆盖脚本 |
| **QA** | QA 与发布 | 端到端/可访问性/离线/构建验证、CI/发布工作流、质量与发布文档 |

> 工作包代号不是新的角色授权；实际派发以主智能体的任务说明为准。未派发的工作范围保持原所有者，任何 Worker 不因“刚好看到”而获得写入权。

## 3. 当前文件与目录归属表

下表是第 0.4 波时的精确基线；后续新文件按第 5 节“未来路径”归属。v0.3 临床、v0.4 培训与 v0.5 医生工作站基础文件已在磁盘：ARCH 负责契约/文档/导出并交付参考基线；CLIN 负责 `src/clinical/kernel.ts`、`src/clinical/validateState.ts` 与既有临床内核测试；**TRAIN** 负责 `src/clinical/training.ts` 与 `tests/training.test.ts` 的后续迭代；**WSCORE** 负责 `src/workstation/kernel.ts` 与工作站内核测试的后续迭代；ENG 负责校验/编译/存档接线与未来叙事桥接。**尚未派发 CLIN/TRAIN/WSCORE Worker 时不要假定已有独立负责人；主智能体派发后按本表交接。**

### 3.1 ARCH — 架构与集成（唯一写入）

| 路径 | 说明 | 变更要求 |
| --- | --- | --- |
| `package.json`、`package-lock.json` | 依赖、脚本、Node 版本 | 新依赖/版本/脚本仅 ARCH 修改并同步锁文件；先确认需求与许可 |
| `tsconfig.json`、`vite.config.ts`、`vitest.config.ts` | TS/Vite/Vitest 构建配置 | 构建入口、PWA 插件、路径别名、测试环境变更由 ARCH 评审；提出方能给配置草案 |
| `index.html`、`.editorconfig`、`.gitignore` | 主 HTML 入口与仓库基础规则 | 新根级入口或忽略规则由 ARCH 统一加；EDITOR 的独立入口见下 |
| `src/index.ts` | 核心库公共出口 | 新公开 API 由对应所有者实现后向 ARCH 提案导出；不要让 UI 深链内部文件作为长期契约 |
| `src/content/schema.ts` | 内容包纯数据契约（判别联合与版本常量） | 共享契约，ENG/EDITOR/NAR/MED/UI 只读；结构改动必须先过契约变更 |
| `src/domain/clinical.ts`、`src/content/clinicalSchema.ts` | 临床纯数据类型与目录/病例 schema（v0.3 ARCH 落盘） | 共享契约，CLIN/TRAIN/ENG/UI/EDITOR/NAR/MED 只读；字段变更先 ADR/提案，由 ARCH 集中改；不得在契约中写正式剂量/阈值/诊断结论 |
| `src/domain/training.ts`、`src/content/trainingSchema.ts`（v0.4 ARCH 落盘） | 培训阶段/带教/岗位/培训计划/病例池/夜班绑定 schema 与可序列化培训运行态 | 共享契约，TRAIN/CLIN/ENG/UI/EDITOR/NAR/MED 只读；新增字段/规则语义先过 D-017 与契约变更；不写正式规培制度、带教文本或医学阈值 |
| `src/domain/workstation.ts`、`src/content/workstationSchema.ts`（v0.5 ARCH 落盘） | 医生工作站纯数据契约：医嘱/处方/检验/检查/会诊/转诊/入院/处置事务、审核与安全提示、逻辑时钟、待办读模型、目录校验 | 共享契约，WSCORE/ENG/UI/EDITOR/NAR/MED/QA 只读；字段/状态/优先级/审校语义变更先过 D-018 与契约变更；只定义字段，不在契约中写正式药品剂量、相互作用结论或真实医院规则 |
| `src/clinical/kernel.ts`、`src/clinical/validateState.ts` 的初始参考实现（v0.3 ARCH 落盘） | 临床机制内核与临床运行态校验基线 | 落盘后**后续维护唯一归 CLIN**；ARCH 只作一次性奠基，其他 Worker 不得跨改；契约变更仍报 ARCH |
| `src/clinical/training.ts` 的初始参考实现（v0.4 ARCH 落盘） | 培训权限/轮转/解锁参考基线 | 落盘后**后续维护唯一归 TRAIN**；可调用 CLIN 公共函数但不得在其文件内写特判；涉及内核共享语义时与 CLIN 协调并向 ARCH 提契约请求 |
| `src/workstation/kernel.ts` 的初始参考实现（v0.5 ARCH 落盘） | 医生工作站事务状态机、审核、安全拦截、逻辑时钟、结果确认与待办派生基线 | 落盘后**后续维护唯一归 WSCORE**；ARCH 只作一次性奠基；其他 Worker 不直接改内核；契约变更仍报 ARCH |
| `docs/architecture.md`、`docs/decisions.md` | 架构说明、决策记录 | ARCH 维护；其他人以报告/提案贡献，不直接改历史结论 |
| `docs/ownership.md`、`docs/task-board.md` | 所有权与任务板 | ARCH 维护并与主智能体同步；工作包完成状态由主智能体/ARCH 回写，Worker 不自行改派 |
| `README.md`、`LICENSE`、`LICENSE-CONTENT` | 项目总览、MIT、CC BY-NC-SA 4.0 | ARCH 维护；许可政策属于项目主人，不由单个工作包变更 |

### 3.2 ENG — 引擎核心（唯一写入）

| 路径 | 说明 | 备注 |
| --- | --- | --- |
| `src/domain/**`（不含 ARCH 保留的 `src/domain/clinical.ts`、`src/domain/training.ts`、`src/domain/workstation.ts`） | `types.ts`、`state.ts` 等领域类型、状态不变量辅助 | 类型与 `schema.ts` 相互依赖时由 ENG 与 ARCH 配对改，不能绕开 ARCH 单独改 schema；工作站契约 `domain/workstation.ts` 与 `content/workstationSchema.ts` 归 ARCH |
| `src/engine/**` | 条件/效果求值、统一错误、`applyChoice`/继续开放结局、`rng.ts` 纯函数加权抽样与病例池调度（目前在 `engine.ts`） | 纯函数/显式输入、不可变、无 UI/存储/系统时钟；随机只用存档内 `rng` 状态，不调用 `Math.random()` |
| `src/persistence/**` | 含 `save.ts`、`validateState.ts`（调用 CLIN 的临床状态校验器并保留既有叙事快照校验的分派）、`browserSaveStore.ts`；存档封套、严格解析、适配器 | 不含 React；不隐式迁移；`validateState.ts` 与 `save.ts` 必须同步维护；`src/clinical/validateState.ts` 实际校验器归 CLIN，培训字段校验由 TRAIN 在该校验器内维护并双人评审 |
| `src/content/compile.ts`、`src/content/validate.ts`、`src/content/clinicalValidate.ts` | 内容包编译与校验；`clinicalValidate.ts` 为临床目录静态校验（v0.3），由 compile 调用 | schema 本身字段定义归 ARCH；错误码/诊断/索引逻辑归 ENG；临床静态规则不可判定医学正确性 |
| `src/content/demoPack.ts`、`src/content/demoPoolPack.ts` | 旧式两夜占位 fixture / 随机病例池占位 fixture | 只供机制、UI 联调与测试，不是正式剧情；正式内容归 NAR |
| `tests/engine.test.ts`、`tests/content-validation.test.ts`、`tests/persistence.test.ts`、`tests/case-scheduler.test.ts`、`tests/fixtures.ts` | 引擎/校验/存档/病例池与调度测试及 fixture | 新测试可置于 `tests/engine/**`、`tests/persistence/**`、`tests/content/**`、`tests/cases/**`；其他人只读。`tests/qa/**` 是 QA 的独立黑盒/性质/长跑测试，不共写本行文件。临床测试见 3.2b（CLIN），培训测试见 3.2c（TRAIN） |

### 3.2b CLIN — 临床模拟状态机（唯一写入；v0.3 初始基线与 ARCH 交接）

| 路径 | 说明 | 备注 |
| --- | --- | --- |
| `src/clinical/kernel.ts`、`src/clinical/validateState.ts`（以及除 `training.ts` 外的 `src/clinical/**`） | 参考内核及后续时间线/感知权限/证据/会诊/转诊/诊断机制扩展，临床运行态校验 | v0.3 基线由 ARCH 落盘，**后续维护归 CLIN**。只依赖 `domain/clinical.ts`、`domain/training.ts` 与内容契约；纯函数、不读系统时钟、不导 React/存储/UI、不写正式病例；新动作/效果/事件码先走契约变更。培训校验分支与 TRAIN 共同评审，不擅自改培训语义 |
| `tests/clinical-kernel.test.ts`、`tests/clinicalFixture.ts`（以及 `tests/clinical/**`） | v0.3 的 13 个机制测试与纯占位夹具（非正式病例） | 基线由 ARCH 写入；后续维护归 CLIN。可新增 `tests/clinical/**`，不得把占位夹具数值冒充审校结论；TRAIN 复用夹具需在本行所有者处提案或在自己的 `tests/training.test.ts` 中局部构造 |
| `docs/clinical/**`（拟新增） | 临床机制说明、时间线/状态机备忘、待审校机制问题 | 只记录机制与待决，不写正式医学结论；决策历史仍归 ARCH |

> **交接后** CLIN 只维护自己的 `kernel.ts`、`validateState.ts` 与测试，不改其他 ARCH/ENG 文件；如需新动作枚举/事件/存档字段，报 ARCH + ENG 同步契约、编译、存档与公共出口。UI、编辑器与病例内容各有其主，CLIN 不代写。

### 3.2c TRAIN — 规培轮转与岗位权限内核（唯一写入；v0.4 初始基线与 ARCH 交接）

| 路径 | 说明 | 备注 |
| --- | --- | --- |
| `src/clinical/training.ts` | 培训上下文解析、有效权限交集、岗位级强制请示判定、轮转推进、培训池/夜班绑定只读查询 | v0.4 基线由 ARCH 落盘，**后续维护归 TRAIN**。纯函数、不可变、无系统时钟；不读取 React/存储；会诊等待/证据/病程语义复用 `src/clinical/kernel.ts` 公共入口。违反基础/阶段/岗位权限或坏上下文必须失败关闭，不得以 UI 禁用替代 |
| `tests/training.test.ts`、未来 `tests/training/**` | 6 个初始培训基座测试（目录/静态拒绝、三层权限、岗位规则与会诊等待、轮转/只读解锁、保存严格校验、旧包兼容）与后续夹具 | 基线由 ARCH 写入；后续归 TRAIN。测试允许通过公共导出调用培训/临床 API；若需 `clinicalFixture.ts` 新导出，向 CLIN 提案，不直接改其文件 |
| `docs/clinical/training.md`（拟新增） | 培训权限/轮转机制备忘、未决专业问题、待 MED 审校项 | 只写机制和待决，不写正式制度/医学结论；决策历史归 ARCH |

> **并行边界（v0.4）**：TRAIN 拥有培训规则层，CLIN 拥有临床模拟机制层；两者共享 `src/clinical/kernel.ts` 的公开函数但各自写自己的文件。若培训需要新临床动作/结果字段，TRAIN 先向 ARCH 提契约变更并抄送 CLIN 评审；不得直接在 `kernel.ts` 增加“专科轮转特判”。UI/编辑器/病例/审校各自按 §3.3–§3.7 的培训子目录工作，不互相改文件。

### 3.2d WSCORE — 医生工作站事务内核（唯一写入；v0.5 初始基线与 ARCH 交接）

| 路径 | 说明 | 备注 |
| --- | --- | --- |
| `src/workstation/kernel.ts` | 医生工作站事务状态机：草稿/上级审核/提交/退回到执行、安全提示与拦截覆盖、取消/修订留痕、逻辑时钟推进、异步回传与结果确认、危急值、待办派生 | v0.5 基线由 ARCH 落盘，**后续维护归 WSCORE**。纯函数、不可变、不读系统时钟，不导入 React/存储；不写正式药品/剂量/诊断阈值。新动作、状态、优先级、效果或事件码先报 ARCH 改契约；与 CLIN 的临床时间/诊断状态机桥接由 ENG 负责，不在本文件里写叙事特判 |
| `tests/workstation-kernel.test.ts`、`tests/workstation/kernel/**` | 11 个初始事务/时钟/安全/审核机制测试与后续夹具 | 基线由 ARCH 写入；后续维护归 WSCORE。只用合成占位数据，不能把占位剂量/时间窗/药物相互作用文案冒充医学结论 |
| `docs/workstation/**` | 工作站事务机制备忘、状态图、未决问题 | 只记录机制/待决；医学规则待 MED，决策历史仍归 ARCH |

> **交接后** WSCORE 只维护自己的内核与测试；ENG、UI、EDITOR、NAR、MED、QA 不直接改内核。若需要新的审校类型/安全规则/事务字段，向 ARCH 提契约变更并抄送 ENG；在桥接完成前不得将独立内核冒称已接入临床/叙事主流程。

### 3.2e ENG — 医生工作站桥接（未来，尚未实现）

| 路径 | 说明 | 备注 |
| --- | --- | --- |
| `src/engine/workstationBridge.ts`、`src/engine/workstation/**`、`tests/workstation/bridge/**`（v0.5 未来新增） | 把工作站动作、逻辑时钟与事务回传接入运行态、随机病例池、临床时间线/诊断状态机、长期变量/线索与夜班拍点；产出只读工作台读模型与可回放事件日志；负责跨夜持久化/恢复与存档校验的接线配合 | 归 ENG；依赖 WSCORE 公共内核和 ARCH 契约。不得修改 `src/workstation/kernel.ts`；需要新的状态字段或调度语义先与 ARCH/WSCORE/CLIN 评审并记 ADR。未验收前，不宣称自动回传/跨夜调度/临床结局回写已接通 |

### 3.2f CAREER — 规培职业轨道核心（v0.6 基线与后续接手，唯一写入）

| 路径 | 说明 | 备注 |
| --- | --- | --- |
| `src/domain/career.ts`、`src/content/careerSchema.ts`、`tests/career.test.ts`、`tests/career/**`（后续） | 多科室/多班次排班目录与当前定位契约、授权 profiles、practice 静态校验、确定性时间线、逻辑时钟、班次推进与累计职业状态；仅合成夹具测试 | v0.6 由 ARCH 落盘，v0.7 按 D-020 更新。后续可交 CAREER（或经主智能体同意由 ENG 兼管）唯一维护，**先验收 13 项测试与现行口径再扩展**；夜班与白班均为正式班次。不得在未过 ADR 时导入 React、存档、主叙事或临床/工作站状态；不得把演示夹具/时长写为真实规培制度或医学建议 |
| `docs/career/**`（后续） | 职业轨道内核机制备忘、状态图、未决问题 | 接手 CAREER 后由该所有者写入；不存放真实人员/患者/医院数据，不改架构/决策/所有权/任务板 |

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
| `src/ui/clinical/**`、`tests/ui/clinical/**`（v0.3 未来新增） | 临床界面子模块：患者/科室标签、主诉/病史/查体、医嘱待报告、假设证据板、会诊等待/意见、转诊接收、演变时间线、权限锁定原因 | 只调用公共内核/桥接读模型；不得在 React 写死阈值、耗时、科室权限或直接改 state；不显示隐藏 `audit` 标准答案；测试夹具不放正式病例 |
| `docs/ui/clinical.md`（未来新增） | 临床界面交互/可访问性/等待状态与惊悚节奏说明 | 不写医学结论；跨包规则回写由 ARCH 处理 |
| `src/ui/training/**`、`tests/ui/training/**`、`docs/ui/training.md`（v0.4 未来新增） | 规培轮转/岗位/带教与权限拒绝原因 HUD、会诊等待/请示按分钟推进的操作反馈、夜班培训池/绑定只读展示（若接入）；后续病区/科室切换视图 | 只渲染 `ClinicalPermissionDecision`、培训上下文、冻结的只读解锁结果与内核公开读模型；不得在前端自行计算权限交集/带教解除/解锁池，不写死科室列表或正式规培政策；组件测试使用占位夹具 |
| `src/ui/workstation/**`、`tests/ui/workstation/**`、`docs/ui/workstation.md`（v0.5 未来新增） | PC 浏览器“医院医生工作站”界面与交互：身份/班次栏、患者列表与就诊上下文、病历与体征、长期/临时医嘱、处方助手、检验/检查申请、会诊申请、转诊/入院/处置、结果回传与待办/危急值、模拟签章/审核状态；键盘流程、可访问读屏语义与防呆提示 | 归 UI（可指定“诊室工作台 Worker”）。只调用公共读模型和命令，不在 React 重算审核权限/时钟/状态迁移；全部数据为合成/虚构，不复制任何厂商界面、logo、商标或真实患者信息。先做组件与可访问性验收，再在独立分支接桥接读模型；不直接改内核、schema 或正式内容 |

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
| `src/editor/clinical/**`、`content/drafts/clinical/**`、`docs/editor/clinical.md`（未来新增） | 科室/角色权限/场景计划、会诊服务、临床病例（病史/查体/检查/假设/处置/演变/会诊/转诊目标）表单、校验诊断与只读时间线模拟预览 | 只编辑草稿并调用 ENG 公共校验/编译；不能把占位内容自动标 `approved`，不能写正式 `content/clinical/**`；跨字段的新编辑器契约先提 ARCH |
| `src/editor/training/**`、`content/drafts/training/**`、`docs/editor/training.md`（v0.4 未来新增） | 培训阶段上限、带教名册、岗位动作/规则/解锁池、培训计划轮转顺序、夜班绑定元数据的表单/校验错误定位/只读预览 | 只产草稿并调用 public `validateClinicalCatalog`/完整包校验；不得复制权限规则到编辑器自行放行，不把元数据预览冒称自动排班/换岗，不写正式 `content/clinical/**` |
| `src/editor/workstation/**`、`content/drafts/workstation/**`、`tests/editor/workstation*`、`docs/editor/workstation.md`（v0.5 未来新增） | 医生工作站目录与草稿编辑：合成人员/角色与审核关系、药品/检查/会诊服务引用、可用时间窗、模拟安全提示库、`WorkstationTransaction` 导入导出与只读事务/待办预览；校验错误定位 | 归 EDITOR。只产草稿并调用 `validateWorkstationCatalog`/公共内核预览；不得自行授予审核权限、放宽拦截、把占位安全提示自动标为已审校，不写正式 `content/workstation/**`；不得照搬真实医院系统或厂商模板 |

> 病例编辑能力若拆为独立子模块，统一放在 `src/editor/cases/**`（单病例/变体/来源/审校状态表单）与 `src/editor/pools/**`（病例池、过滤器、权重倍率、模拟抽取视图）；两处均归 EDITOR。编辑器不得自动改 `source`/`reviewStatus` 为“已批准”，只能显式编辑草稿并展示校验/审校意见。

### 3.5 NAR — 剧情内容（唯一写入）

| 路径 | 说明 | 备注 |
| --- | --- | --- |
| `content/packs/**` | 正式原创内容包（JSON，按 `schemaVersion` 校验） | 包结构/条件/效果只能使用受支持契约；修订记录/来源写入自身包元数据或叙事文档 |
| `content/cases/**` | 正式可复用病例库：每个病例独占 `content/cases/<case-id>/`，主文件为单个 `CaseDefinition` 的 `case.json`，可附叙事/来源说明 | NAR 唯一写入；`source` 与 `reviewStatus` 必须如实填写，`approved` 只能依据 MED 台账结论；正式病例不得从 demo 复制后改名为“正式” |
| `content/bible/**` | 系列圣经、角色/医院/夜班设定表、长期线索矩阵、分支/结局规划 | 原创；不得复制既有作品角色/病例/文本/素材 |
| `docs/narrative/**` | 叙事规范、内容警告、伏笔/回收与开放结局说明、长流程编排 | 不自行写医学定论；争议交 MED |
| `tests/narrative/**` | 剧情内容包的验证、关键路径/结局可达性、文本引用完整性测试 | 使用公开 API；不要修改引擎测试或 QA 测试 |
| `content/clinical/**`（v0.3 未来新增，正式内容唯一事实源） | 正式科室/角色/场景计划/会诊服务目录与 `clinicalCases` 病例库；建议 `content/clinical/catalog/*.json`、`content/clinical/cases/<clinical-case-id>/case.json`，装配工具由 ARCH 后续提供 | NAR 起草正文、内容与机制参数；每条 `source` 如实、`reviewStatus` 由 MED 意见决定；当前只有 `src/content/clinicalFixture.ts`/`tests/clinicalFixture.ts` 机制占位与未来草稿，**不得把参考夹具搬到 `content/clinical/**` 当正式内容**；装配器/UI 接入前不对外可见 |
| `content/bible/clinical/**`、`docs/narrative/clinical/**`、`tests/narrative/clinical/**`（未来新增） | 多科室群像、夜班轮转/急诊首诊编排、患者跨科标签与长线线索规划；正式临床内容的结构/引用/路径测试 | 不能写死医学阈值/诊断结论，必须引用 MED 审校条目；不修改 `src/clinical/**` 或 `src/content/clinicalSchema.ts` |
| `content/clinical/training/**`（或经 ARCH 评审的 `ClinicalCatalog.training` 正式分片）、`content/bible/training/**`、`docs/narrative/training/**`、`tests/narrative/training/**`（v0.4 未来新增） | 正式培训阶段/带教/轮转计划/培训病例池/夜班绑定内容与医院岗位叙事；占位样例不得作为正式制度 | 内容必须原创并走 MED 审校；主角动作上限与请示规则不得写成真实医疗授权/规培结论；不直接改 ARCH 合同、TRAIN 实现或把占位夹具复制为正式内容；夜班绑定仅数据，自动调度待 ENG 桥接验收 |
| `content/workstation/**`、`content/bible/workstation/**`、`docs/narrative/workstation/**`、`tests/narrative/workstation/**`（v0.5 未来新增） | 虚构医院医生工作站的目录与病例事务内容：科室/岗位/术语展示、合成患者与药品/检验/检查/会诊/转诊目录引用、渠道与模板文本、待办/危急值/结果回传的原创文案；独立内容分片由 ARCH 装配器接入 | 归 NAR。正式 `content/workstation/**` 不得从合成测试夹具复制后改名为“正式”；字段/规则/来源/审校门槛见 D-018；`source` 如实登记、`reviewStatus` 以 MED 结论为准，不自行 `approved`；不复制厂商专有界面、logo、字典或真实患者信息；只写原创文案与数据，不写医学结论或内核阈值 |

> NAR 不修改 `src/**`、`tests/fixtures.ts`、`package*.json`。病例库与病例包分工：`content/cases/**` 是单病例模板（含变体子图、来源、审校状态）的唯一事实源；`content/packs/**` 是夜班流程/拍点与病例池编排，装配后 `cases[]` 与病例库保持逐字段一致，不另外维护一份“手改副本”。病例库到 `ContentPack.cases[]` 的装配/校验工具由 ARCH 在正式内容接入时提供；在那之前 NAR 可在自己的测试/草稿中只读导入单病例并组装为已校验对象，不声称装配器已存在。是否接入默认 UI 由 ARCH 集成（当前界面只加载 `demoPoolPack`；旧式 `demoPack` 仅作测试夹具），NAR 不直接改 `src/ui/App.tsx`、`src/content/demoPack.ts` 或 `src/content/demoPoolPack.ts`。

> **临床内容分工（v0.3）**：`content/clinical/**` 是正式 `ClinicalCatalog` 片段与 `ClinicalCaseDefinition` 的唯一来源，和 `content/cases/**` 的叙事 `CaseDefinition` 通过 `ClinicalCaseDefinition.id ↔ CaseDefinition.clinicalCaseId` 单向引用。当前没有正式临床内容，也没有从分文件装配为 `ContentPack.clinical` 的工具；`tests/clinicalFixture.ts` 是可复现的纯机制占位，不是可供复制改名的病例模板。NAR 写“病例怎么呈现/有哪些配置字段”，不得在没有 MED 结论时自行写入 `approved`；MED 写审校意见，不直接改 NAR 的病例或编辑代码。

### 3.6 MED — 医学审校（唯一写入）

| 路径 | 说明 | 备注 |
| --- | --- | --- |
| `docs/medical/**` | 审校标准、来源质量分层、风险分级、术语/边界说明、审校报告 | 仅给出有来源的审校意见/资料；不代替临床诊疗或人类顾问 |
| `content/medical/**` | 可引用的医学资料条目、结构化来源登记、声明模板 | 记录来源、版本/访问日期、适用范围、许可/引用方式；不引入未授权全文 |
| `content/reviews/**` | 按内容包/版本组织的审校台账、逐条意见、状态与签字记录 | 用稳定 ID 指向内容包；MED 不直接改 `content/packs/**`，修订由 NAR 完成 |
| `content/reviews/cases/**` | 单病例来源核验、随机变体逐项审校、风险等级与最终状态建议 | MED 唯一写入；按 `caseId`/变体 `variantId`/节点 id 定位；NAR 依据意见修订并升版本，但不得自行把 `reviewStatus` 改成 `approved` |
| `scripts/medical/**` | 覆盖检查、台账 schema/引用完整性的校验脚本 | `package.json`/CI 挂钩由 ARCH/QA 审核集成；脚本失败必须可解释 |
| `tests/medical/**` | 覆盖脚本/台账解析的测试与样例 | 不把审校资料误当玩法存档 |
| `content/reviews/clinical/**`、`docs/medical/clinical/**`、`scripts/medical/clinical/**`、`tests/medical/clinical/**`（未来新增） | 对临床病例的主诉/病史/查体/检查性能/延迟/结果不确定性/证据方向与权重/阈值/处置/演变时间窗/会诊意见与接收条件逐项审校；记录来源、适用范围、风险/结论；覆盖率/台账校验 | 以 `catalogId/caseId/definitionId` 稳定定位；审校技术语义与真实感阈值，不直接改 NAR 内容、内核或 UI；不得把审校意见写成无出处的诊疗建议；开发占位不进入正式台账 |
| `content/reviews/training/**`、`docs/medical/training/**`、`scripts/medical/training/**`、`tests/medical/training/**`（v0.4 未来新增） | 对岗位权限上界、新人可独立执行/须请示边界、带教责任路由、会诊/响应等待时长、轮转接触病种范围与夜班负担逐项审校；记录来源、适用地区/情境与风险 | 只审正式内容与岗位规则的合理性和安全性，不以自动化静态检查替代专业判断；不直接改内核/岗位配置/UI；未审校占位不得作为医学或规培结论 |
| `content/reviews/workstation/**`、`docs/medical/workstation/**`、`scripts/medical/workstation/**`、`tests/medical/workstation/**`（v0.5 未来新增） | 审校工作站正式内容：药品/剂量/途径/频次字段、过敏/相互作用与高危警示、检验/检查适应证与参考范围、危急值阈值、会诊/转诊/收治条件、常规/紧急时限及结果模板；出具来源、适用范围、风险与审校状态意见 | 归 MED。只审正式内容与规则参数，不直接改 NAR 数据、内核、UI 或允许代码绕过；占位阈值（如 30/60 分钟）不是临床标准；真实感机制测试通过不等于审校批准；不复制未授权真实系统模板或患者数据 |

> 医学审校不直接改 `src/**` 或 UI 呈现；若需在编辑器/审核工具中显示批注，由 EDITOR/UI 读取侧车格式实现并协调。自动发布门禁在第 0 波尚未存在，见任务板 MED-103。

> `CaseDefinition.source` 是 NAR 的来源声明，`reviewStatus` 是技术门槛，二者都不等于医学审校结论。`reviewStatus: 'approved'` 的正式病例必须能对应 MED 的审校记录；占位开发包显式放开 `placeholder` 只为联调。

> **临床审校（v0.3）**：`ClinicalCaseDefinition` 的 `reviewStatus/source` 与叙事病例同属技术门槛与来源治理；即使静态校验通过、内核测试通过，也不代表检查/时间窗/证据权重/处置/会诊/转诊条件符合真实医学。MED 逐病例审核 §architecture 15.5 的清单，QA 的“真实感”自动化只证明机制可测（延迟、证据更新、等待、恶化窗口），不是临床正确性证明。

### 3.7 QA — QA 与发布（唯一写入）

| 路径 | 说明 | 备注 |
| --- | --- | --- |
| `tests/e2e/**`、`tests/accessibility/**`、`tests/qa/**` | 真实浏览器端到端、离线、可访问性、回归/跨模块 QA 测试 | QA 不改其他所有者的测试；发现缺陷通过报告和回归用例协作 |
| `tests/qa/cases/**`、`tests/qa/pools/**` | 病例池性质测试、跨种子长跑/重放/分布审计与坏存档矩阵（新文件，不替代 ENG 的单元测试） | QA 唯一写入；只调用公共 API，不直接改调度实现或复制规则 |
| `tests/qa/clinical/**`、`tests/e2e/clinical/**`、`docs/qa/clinical.md`（未来新增） | 临床可测真实感（检查/会诊/转诊结果延迟与时间窗边界、证据更新、强制会诊锁定、轮转/多遭遇、时间线与读档一致性）、坏档/篡改矩阵、长跑/内存/可访问性/离线 E2E 与发布验收 | 只走公共 API/真实浏览器；不修改内核或放宽校验让用例变绿；不以 mock 测试冒称 E2E；未测项明确列缺口 |
| `tests/qa/training/**`、`tests/e2e/training/**`、`docs/qa/training.md`（v0.4 未来新增） | 培训性质/回归：角色∩阶段∩岗位永不放宽、响应只解除已适用规则、跨阈值逐分钟推进、前台绕过仍拒绝、轮转原子性与末尾保护、培训池/夜班只读结果跨重载一致、培训坏档矩阵、真实浏览器 HUD/可访问性/离线 | 直接调用公共 API 与真实浏览器；不修改培训规则/校验器来放行；检查夜班自动绑定/时间推进是否真正接通前，不得把元数据查询测试冒称调度 E2E |
| `tests/qa/workstation/**`、`tests/e2e/workstation/**`、`docs/qa/workstation.md`（v0.5 未来新增） | 工作站黑盒/属性/长跑与 E2E：状态机合法路径与非法操作拒绝、逻辑时钟单调/同分钟排序/跨夜恢复、结果延迟与逾期待办、危急值确认、取消/修订/审核留痕、重载与回放等价；键盘全流程、读屏与对比度、错误防呆、窄屏/离线、无外部厂商素材 | 归 QA。只调用公共 API/真实浏览器；不得为过测改内核或跳过校验；在 ENG 桥接与 UI 组件落地前，只能把独立内核/合成夹具测试当基线，不得宣称主流程或真实医院系统已验证 |
| `scripts/check-dist.mjs` | 静态产物检查（由 ARCH 基线移交 QA） | 不得直接放宽外链/外部资源限制来让检查变绿；豁免须 ARCH/QA 共同评审并留决策 |
| `scripts/qa/**` | 新检查脚本、构建报告、测试 fixture（放 `tests/qa/fixtures/**` 等） | 新增根脚本名先与 ARCH 协调并更新 `package.json` |
| `.github/workflows/**` | 授权后启用的 CI 与后续 Pages/发布工作流（模板见 `docs/ci-workflow.template.yml`，当前未激活） | 工具链版本/依赖命令变化先与 ARCH 对齐；发布上线仍需主人/主智能体批准 |
| `playwright.config.ts`（将来新增） | 端到端测试配置 | 依赖安装/锁文件仍由 ARCH 完成 |
| `docs/qa/**`、`docs/release/**` | 测试计划、浏览器矩阵、缺陷与验收证据、发布清单、回滚/回滚检查 | 不写未经实测的“已通过”；不改决策历史，发现需决策项上报 |

### 3.8 当前没有所有者的路径

v0.5 中 `src/clinical/**` 除 `src/clinical/training.ts` 归 CLIN（含 `kernel.ts`、`validateState.ts`），`src/clinical/training.ts` 归 TRAIN；`src/workstation/kernel.ts` 初始参考基线由 ARCH 落盘，后续归 WSCORE；`src/domain/workstation.ts`、`src/content/workstationSchema.ts`、`src/index.ts` 与架构/决策/所有权/任务板文档归 ARCH；`src/content/clinicalValidate.ts`、`src/content/validate.ts`（v0.4 培训目录校验接线）、`src/persistence/**`、`compile.ts`/`engine.ts`/`save.ts` 接线归 ENG，其中培训相关校验语义由 TRAIN 复核、存档中的培训不变量由 CLIN/TRAIN 审阅。`tests/training.test.ts` 归 TRAIN；`tests/workstation-kernel.test.ts` 与 `tests/workstation/kernel/**` 归 WSCORE；工作站桥接 `src/engine/workstationBridge.ts`、`src/engine/workstation/**`、`tests/workstation/bridge/**` 归 ENG。UI/编辑器/内容/审校/QA 的工作站路径分别按 §3.3–§3.7 归 UI/EDITOR/NAR/MED/QA。其他未列入第 5 节的根目录/文件，默认归 ARCH 协调后再写。不要以“临时文件”“先放这里”为名写入其他项目、用户目录、系统目录或别人的所有权范围。`dist/**` 与 `node_modules/**` 是生成/依赖目录，不属于任何编写者。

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
- **需要新培训字段/岗位规则语义/解锁或夜班绑定行为**：TRAIN 或 UI/EDITOR/NAR/MED 提请求 → ARCH 评审 `trainingSchema.ts`/`domain/training.ts` 是否变化并决定兼容与 ADR 补充 → TRAIN 改 `src/clinical/training.ts` 与测试，CLIN 评审是否影响 `kernel.ts` 共享语义，ENG 适配 `clinicalValidate.ts`/存档校验。D-017 已明确：夜班绑定为元数据，自动轮转/池过滤/长线回写必须另立桥接契约与验收，不得由编辑器或 UI 先写半套规则。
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
| `src/clinical/**` 除 `training.ts`（v0.3 已创建）、`tests/clinical/**`、`tests/clinical-kernel.test.ts`、`tests/clinicalFixture.ts` | CLIN（初始基线由 ARCH 落盘） | 纯机制/时间线/证据/权限内核与单测；新增动作/事件/状态字段先与 ARCH 改契约，功能/医学范围先与 MED/主智能体确认 |
| `src/clinical/training.ts`（v0.4 已创建）、`tests/training.test.ts`（已创建）、`tests/training/**`、`docs/clinical/training.md` | TRAIN（初始基线由 ARCH 落盘） | 培训规则/轮转/权限交集/只读解锁；涉及 `kernel.ts` 共享语义须 CLIN 评审，新字段由 ARCH 改契约；UI/编辑器/正式内容/审校不写入本行路径 |
| `src/engine/clinicalBridge.ts`、`src/engine/clinical/**`、未来 `src/engine/trainingBridge.ts`（未创建） | ENG（与 CLIN-103 / TRAIN-103 配对） | 临床动作/结局/培训轮转与叙事选择、持久变量/事实/线索、夜班拍点、 `nightAssignments` 应用、随机病例池候选过滤、跨夜归档的桥接；接口/效果字段/存档不变式先过 ADR、ARCH 与 CLIN/TRAIN 评审；未实现前不得对外宣称自动联动 |
| `src/ui/clinical/**`、`tests/ui/clinical/**`、`docs/ui/clinical.md` | UI | 依赖公共内核与 ENG 桥接读模型；使用占位夹具做组件测试，正式内容接入由 ARCH 集成 |
| `src/editor/clinical/**`、`content/drafts/clinical/**`、`docs/editor/clinical.md` | EDITOR | 依赖稳定临床 schema/校验；只产草稿，不直接写正式临床内容或批准审校 |
| `src/editor/training/**`、`content/drafts/training/**`、`docs/editor/training.md` | EDITOR | 依赖 `trainingSchema` 与公共校验；只产草稿，不自动应用排班/不写正式内容或批准审校 |
| `content/clinical/**`、`content/bible/clinical/**`、`docs/narrative/clinical/**`、`tests/narrative/clinical/**` | NAR | 等 MED 审校与 ARCH 装配器/合同；不得复制机制夹具当正式病例；`approved` 依审校结论 |
| `content/bible/training/**`、`docs/narrative/training/**`、`tests/narrative/training/**`、正式培训分片（位于 `content/clinical/**` 下） | NAR | 先经 MED 审校岗位/带教/时长边界，装配器由 ARCH 后续提供；不得把占位规则冒称真实规培制度 |
| `content/reviews/clinical/**`、`docs/medical/clinical/**`、`scripts/medical/clinical/**`、`tests/medical/clinical/**` | MED | 审校清单与台账；脚本纳入检查链前由 ARCH/QA 评审 |
| `content/reviews/training/**`、`docs/medical/training/**`、`scripts/medical/training/**`、`tests/medical/training/**` | MED | 审校岗位权限上界、请示触发、带教职责与等待/轮转安全边界；不写内核 |
| `tests/qa/clinical/**`、`tests/e2e/clinical/**`、`docs/qa/clinical.md` | QA | 只调用公共 API/真实浏览器；依赖 ENG/CLIN/UI 可测入口，回归用例不代替所有者修复 |
| `tests/qa/training/**`、`tests/e2e/training/**`、`docs/qa/training.md` | QA | 依赖 TRAIN/ENG/UI 公共入口；验证权限不放宽、等待边界、轮转原子性、存档/重载与只读解锁；桥接未实现前列为缺口 |
| `src/engine/workstationBridge.ts`、`src/engine/workstation/**`、`tests/workstation/bridge/**` | ENG | 未来把 WSCORE 事务内核接入运行态、逻辑时钟推进、随机病例池/临床诊断状态机、长线效果、夜班结果与存档/回放；先与 ARCH/WSCORE/CLIN 评审批次契约与不变量，未实现前列为缺口 |
| `src/ui/workstation/**`、`tests/ui/workstation/**`、`docs/ui/workstation.md` | UI（可派“诊室工作台 Worker”） | 依赖 WSCORE 公共读模型与 ENG 桥接命令；先以合成数据做组件/键盘/读屏验收；全部为虚构数据与原创布局，不复制厂商界面/logo/商标 |
| `src/editor/workstation/**`、`content/drafts/workstation/**`、`tests/editor/workstation*`、`docs/editor/workstation.md` | EDITOR | 依赖稳定 schema、`validateWorkstationCatalog` 与公共内核；只产草稿，不能写正式内容或自动审校通过 |
| `content/workstation/**`、`content/bible/workstation/**`、`docs/narrative/workstation/**`、`tests/narrative/workstation/**` | NAR | 待 ARCH 装配器与 MED 审校门槛；只写原创虚构内容，不复制测试夹具或真实医院专有资料，不写医学结论 |
| `content/reviews/workstation/**`、`docs/medical/workstation/**`、`scripts/medical/workstation/**`、`tests/medical/workstation/**` | MED | 对正式药品/安全提示/检查/危急值/时限配置逐项审校并记来源；脚本纳入检查链前由 ARCH/QA 评审 |
| `tests/qa/workstation/**`、`tests/e2e/workstation/**`、`docs/qa/workstation.md` | QA | 依赖 ENG 桥接、WSCORE API 与 UI 组件；验证状态机、时钟、延迟回传、跨夜存档/回放、待办/危急值、键盘/读屏/防呆；不代替所有者修代码 |

## 6. 提交前自检清单（每个工作包）

- [ ] `git diff --name-only`（或对基线 diff）只含自己所有/获授权的路径，没有误改 `package*.json`、锁文件、schema、构建配置、其他人文档。
- [ ] 新文件放在归属目录；新增文档/资产有来源与许可说明（如适用）。
- [ ] `npm run check` 有实际执行记录；只改文档时至少 `git diff --check`，若改动触及代码则跑相应测试并报告结果。
- [ ] 未修改正式剧情中的医学表述（NAR 引用 MED 意见时留审校 ID）；未把未审校占位冒称正式结论。
- [ ] 临床相关改动已标明是**机制占位**还是**经 MED 审校的正式内容**；未将 `tests/clinicalFixture.ts` 的占位时间/阈值/标签/处置写成医学事实或在 UI 中作为标准答案展示。
- [ ] 若触及内核/桥接/存档，已记录实际测试的延迟/锁/时间窗/坏档等覆盖；未实现的长线回写、自动调度或临床效果未冒称已完成。
- [ ] 培训相关改动已标明是**机制占位**还是**经 MED 审校的正式内容**；岗位/阶段权限只收紧不放宽，带教只是责任路由而非权限授予者；未把 `nightAssignments` 只读查询或 `unlockedCasePoolIds` 声明冒称自动换岗/抽池/长线回写。
- [ ] 工作站改动已标明是**独立事务内核/合成占位**还是**已接入 ENG 桥接并经 MED 审校的正式内容**；未把 11 个独立内核测试冒称主游戏已接通；未在代码/草稿/UI 中复制真实医院系统/厂商界面、商标、专有字典或患者数据；取消/修改留痕、审核不可自签、blocking 不可绕过与逻辑时钟单调均未被削弱。
- [ ] 没有凭据/令牌/个人隐私/未授权素材入 diff；没有操作其他项目或 `D:/zhapi_hospital_research`。
- [ ] 报告写清：完成项、变更文件、验证命令与结果、风险/未决、需要主智能体或 ARCH 处理的事项，并通过本人 `report.py` 交付。

> 所有权冲突时：先停写冲突文件 → 报告主智能体 → 由主智能体裁定/ARCH 更新本文件 → 再继续。不要把冲突悄悄带进合并。

## 7. v0.6 规培职业模拟新增/调整路径（D-019）

> 本节优先级高于前文章节中仅针对旧 v0.5 基线的描述。旧模块/子目录的所有权不变，新增内容按此执行。职业轨道核心与主流程/UI/内容/审校拆开，避免所有 Worker 同时挤进 `career.ts` 或 `App.tsx`。

| 路径 / 路径模式 | 唯一所有者 | 说明与边界 |
| --- | --- | --- |
| `src/domain/career.ts`、`src/content/careerSchema.ts`、`tests/career.test.ts`、`tests/career/**`、`docs/career/**` | CAREER（本波由 ARCH 落盘后交接；可经主智能体同意由 ENG 兼管） | 职业轨道纯契约/校验/内核与自己的测试机制。不得直接改 `src/index.ts`、`src/content/schema.ts`、`src/domain/state.ts`、`src/engine/**` 或 UI；所有公共导出/嵌入/桥接先过 ARCH + 相关所有者评审 |
| `src/content/demoCareerCatalog.ts`、`package.json`、`package-lock.json`、`index.html`、`public/manifest.webmanifest`、`public/icon.svg`、`scripts/generate-icons.mjs` 注释、`README.md`、`docs/architecture.md`、`docs/decisions.md`、`docs/task-board.md`、`docs/ownership.md`、`src/index.ts`、根配置 | ARCH | v0.6 品牌/版本/清单/文档/公共出口；其他 Worker 不直接改。需要新导出时向 ARCH 提契约变更 |
| `src/ui/App.tsx`、`src/styles/base.css`（v0.6 标题页/静态预览） | ARCH（本波落盘）；后续界面路线图 `src/ui/career/**`、`src/ui/schedule/**`、`tests/ui/career/**`、`docs/ui/career.md` | UI/CAREER-UI Worker 只写新子目录与自己的测试，先基于公共读模型做组件；**要改 `App.tsx`/全局 CSS 做正式挂载须由主智能体明确划给单一写入者或由 ARCH 集成**，不与其他 UI/WSCORE Worker 并发改 `App.tsx` |
| `src/engine/careerBridge.ts`、`src/engine/career/**`、`tests/career-bridge/**`（未来） | ENG（或经主智能体指定由 CAREER 负责的独立桥接分支；同一文件只能一人写） | 未来把排班接入 `GameState.career?`、`ContentPack.career?`、存档校验、随机池/临床/培训/工作站调度与班次结算；先提交桥接 ADR（嵌入、版本迁移、时钟主从、确定性、权限）经 ARCH 与相关内核所有者评审，再写实现。旧 `src/persistence/save.ts`、`src/domain/state.ts`、`src/content/compile.ts`、`src/content/schema.ts` 的字段接线由 ARCH 配对修改或明确授权，ENG 不擅自直接改 |
| `src/ui/workstation/**`、`src/ui/diagnosis/**`、`src/ui/career/**`、`src/ui/schedule/**`、`tests/ui/workstation/**`、`tests/ui/career/**`、`docs/ui/workstation.md`、`docs/ui/career.md` | UI 各子线（同一时间每个子目录一个写入者） | 诊室工作台/诊断呈现/职业 HUD/排班表各自子目录；不互相复写，不动 `App.tsx`/全局 CSS/内核。模拟数据、原创布局；不复制厂商软件、商标、真实 EMR/HIS 界面或真实患者数据 |
| `content/cases/**`、`content/packs/**`、`content/drafts/career/**`、`content/career/**`、`content/bible/career/**`、`docs/narrative/career/**`、`tests/narrative/career/**` | NAR（职业/班次叙事子线；正式内容）；EDITOR 仅草稿目录 | 正式病例库、轮转事件、科室/阶段叙事与晋级/多结局场景文本；NAR 只写原创虚构内容，不写医学结论或真实制度断言，不自标审校通过。`demoCareerCatalog.ts` 与 `tests/career/Fixtures` 为合成夹具不可当正式内容 |
| `src/editor/career/**`、`content/drafts/career/**`、`tests/editor/career*`、`docs/editor/career.md` | EDITOR（职业/班次编辑器子线） | 依赖 CAREER 稳定 schema 与 `validateCareerCatalog` 做目录/轮转/班次编辑、可视化时间线、引用校验、round-trip；只产草稿，不自动批准，不改内核/公共契约。工作台编辑器仍归原 EDITOR 子线 |
| `content/reviews/career/**`、`docs/medical/career/**`、`scripts/medical/career/**`、`tests/medical/career/**` | MED（职业/科室内容审校） | 审校病例相关的医学表述、时长/急迫度/值班负荷等若作为现实医学或制度主张时的来源与适用边界；未审校不得 `approved`。不修改内核、UI 或正式内容，不把合成夹具当临床证据 |
| `tests/qa/career/**`、`tests/e2e/career/**`、`docs/qa/career.md` | QA（职业轨道/排班/病人流转 E2E） | 黑盒验证多科室跨班次、非夜班推进、时钟/存档/读档/回放、键盘与响应式、无夜班目录、坏档/权限、静态离线构建与原创边界；只写测试/报告，不代改源码或放宽断言 |

**v0.6 开工守则**

1. 任何后续 Worker 先读 D-019、架构 §19 与本节；接手 CAREER 核心前由 ARCH/主智能体验收当前工作树并明确交接；未交接前 CAREER 核心仍归 ARCH。
2. 职业轨道只作为独立纯内核存在；未完成桥接前，任何任务/汇报/UI 都不能写“多科室已接入主游戏/多班次已可玩”。主入口仍诚实标注早期夜班切片。
3. 所有新增班次/科室/病例均为原创合成占位或经 MED 审校的原创虚构内容；禁止复制国内医院厂商软件界面、商标、字体、图标、真实医院制度原文或真实患者数据。医学数值与规则由 MED-401 审核，工程测试只证明机制，不证明医学正确性。
4. 若需要修改 `src/domain/career.ts` 的公共类型、`src/index.ts` 出口或 `GameState`/存档形状：先向 ARCH 提契约变更与兼容/回归计划；`App.tsx` 与 `src/styles/base.css` 的正式多科室 UI 接入须由主智能体指定单一写入者或交 ARCH 集成，禁止与 CAREER-UI 子目录同时改同一文件。
5. 提交前至少运行与改动范围匹配的测试；集成修改由 ARCH 运行 `npm run check` 与 `git diff --check`。报告列出实际命令与结果，不以“文档已写/消息已发”代替验收。

## 8. v0.7 规培最后一周口径修订（D-020；优先于 §7 中冲突的旧定位）

> 主人 2026-12-26 15:40 最终口径：主角处于规培最后一周、即将转为正式医师；白班夜班同等重要，多科室轮换且急诊科为主轴；只有初期规培受监督（前史/对照），当前末期可承担授权内一线工作。D-019 下的“新入职起步/第一年/白班为主/全程受监督”不再适用于现行 UI、示例、内容与派工。所有权继续按 §3 与 §7 的路径隔离执行；本节只调整 v0.7 的落盘与交接要求。

| 路径 / 路径模式 | 唯一所有者 | D-020 说明与边界 |
| --- | --- | --- |
| `src/domain/career.ts`、`src/content/careerSchema.ts`、`tests/career.test.ts`、`tests/career/**`、`docs/career/**` | v0.7 由 ARCH 落盘；验收后可交 CAREER（或主智能体批准 ENG 兼管） | 已改授权 profiles、practice/policy 类型与校验、读模型，测试 10→13 项且保留旧通用夹具。后续只可基于公共契约扩展；转正后阶段/多阶段政策先交提案，不擅自改 `src/index.ts`、主存档、桥接或 UI |
| `src/content/demoCareerCatalog.ts`、`src/content/demoPoolPack.ts`（首节点占位文案）、`src/content/clinicalSchema.ts`（角色注释）、`src/ui/App.tsx`、`src/styles/base.css`、`src/index.ts`、`package.json`、`package-lock.json`、`index.html`、`public/manifest.webmanifest`、`README.md`、`docs/architecture.md`、`docs/decisions.md`、`docs/task-board.md`、`docs/ownership.md` | ARCH（本波直接落盘；其他 Worker 不并发修改） | 现行品牌/版本 0.7.0/元数据/文档/公共出口、演示目录和标题页只读预览；`career.ts` 仍经 `src/index.ts` 通配导出（`export * from './domain/career'`）。`App.tsx`/全局 CSS 后续正式挂载仍须主智能体指定单一写入者或由 ARCH 集成 |
| `src/ui/career/**`、`src/ui/schedule/**`、`tests/ui/career/**`、`docs/ui/career.md` | UI 职业/排班子线（每个目录同一时间只一个写入者） | 只基于公共读模型/fixture 做原创原型；必须体现末期/前史授权区分、白夜同权与急诊主轴；不得写旧口径，不改 `App.tsx`/全局 CSS/内核/存档，不宣称已接入主流程 |
| `src/editor/career/**`、`content/drafts/career/**`、`tests/editor/career*`、`docs/editor/career.md` | EDITOR 职业编辑子线 | 编 practice/授权/白夜计数/主轴诊断时只调用公共 `validateCareerCatalog`；只产草稿；不改内核/公共契约/正式内容；可写草稿待 schema 冻结后再放开 |
| `content/drafts/career/**`、`content/career/**`、`content/packs/**`、`content/cases/**`、`content/bible/career/**`、`docs/narrative/career/**`、`tests/narrative/career/**` | NAR 职业叙事主线（正式目录最终范围以主智能体配置为准；EDITOR 只可写草稿） | 原创虚构叙事：最后一周即将转正、急诊主轴多科室、白夜并重、初期受监督仅作前史/回溯；跨班次状态持续、可转正后继续与开放结局；医学/制度断言标来源与 `draft/in-review`，不自标 approved |
| `content/reviews/career/**`、`docs/medical/career/**`、`scripts/medical/career/**`、`tests/medical/career/**` | MED 职业/科室审校子线 | 审校授权边界、最后一周/即将转正、一线范围、白夜负荷/疲劳、急诊主轴等现实主张；来源与适用边界留痕；不编造指南/制度，不把合成测试当医学证据，不修改源码/正式内容 |
| `tests/qa/career/**`、`tests/e2e/career/**`、`docs/qa/career.md` | QA 职业/班次/发布验证 | 独立黑盒：授权/错误拒绝、白夜各 5 与急诊 6 实际推进、旧通用夹具/无夜班目录、跨班存档和转正后开放继续（接线后 E2E）；只写测试/报告，不放宽断言、不冒称医学审校 |
| `src/engine/careerBridge.ts`、`src/engine/career/**`、`tests/career-bridge/**`（未来） | ENG（先交桥接 ADR，经 ARCH 与 CAREER/CLIN/TRAIN/WSCORE 评审） | 桥接末期的授权内一线/前史对照、白夜同权调度、急诊主轴、跨班次状态（关系/声誉/恐惧/疲劳/长期线索）、存档、转正后继续与确定性回放；共享 `state.ts`/schema/save/compile 由 ARCH 配对修改，ENG 不自改内核或 UI |

**v0.7 开工守则**

1. 先读 D-020、架构 §19、任务板 §10 与本节；D-019/§7 只保留历史与路径隔离原则，其中旧主角/白班为主/全程受监督口径不得带入新原型、文案或验收。接手 CAREER 前仍需 ARCH/主智能体验收并明确交接。
2. 现行“一线授权”只指职业阶段权限，不等于不受约束或无限执业；具体动作继续按角色∩阶段∩岗位、临床/工作站规则与 MED 审校。UI/示例/文档不得把最后一周写成第一年，也不得把演示 16 班结束写成唯一终局。
3. 主试玩入口在 v0.7 仍是早期合成夜班占位切片；职业轨道/标题预览与正式主线未接线。任何 UI、汇报或派工不得声称“最后一周主线已可玩/多科室已接入/转正后流程已实现”，直到 ENG-501/UI-501B/QA-501 验收。
4. 所有名称、科室、班次、职位与数值仍为原创合成占位；不引入第三方素材/商标/真实医院制度原文/真实患者或员工数据。新增现实医学或制度主张交 MED-501，工程测试只证明机制。
5. 公共契约（`career.ts` 类型、`src/index.ts`、主存档/ContentPack/GameState）变更先过 ARCH；`App.tsx`/全局 CSS 只能由主智能体指定的单一写入者修改。提交前跑范围相关测试，集成由 ARCH 跑 `npm run check`、`git diff --check`，报告以实际输出为准。v0.9 的 D-022 科普入口也遵循这一单写入者规则，具体路径见 §10。

## 9. v0.8 病例难度分层扩展（D-021；在 §3/§7/§8 路径隔离之上叠加）

> 主人 2026-12-26 15:42 追加“可以调大病例的整体难度”。现行主角与排班口径仍以 §8/D-020 为准；本节仅分配 D-021 的元数据、筛选/倍率与后续难度内容/UI/编辑器/QA 路径。原则：工程承载标签和调度，医学/调研与内容负责人定义难度来源；不做随机惩罚、不写正式病例。

| 路径 / 路径模式 | 唯一所有者 | v0.8 说明与边界 |
| --- | --- | --- |
| `src/content/schema.ts`、`src/content/validate.ts`、`src/engine/engine.ts`、`tests/difficulty.test.ts` | ARCH（v0.8 基线直接落盘；后续公共契约变更须 ARCH 评审；相关引擎/校验文件日常维护仍按 §3 的 ENG 路径） | 已增 `CASE_DIFFICULTY_TIERS`/`CASE_DIFFICULTY_TIER_BANDS`/`deriveCaseDifficultyTier`/`getCaseDifficultyTier`、`CaseDefinition.difficultyTier?`、`CasePoolFilters.difficultyTiers?`、`SchedulerWeights.difficultyTier?`、校验错误与只读加权/筛选；`tests/difficulty.test.ts` 归 ARCH，其他 Worker 新增黑盒测试放自己的 QA 目录，不并发改此文件 |
| `src/content/demoPoolPack.ts` | v0.8 由 ARCH 仅补 6 个既有占位病例的显式 tier 元数据；日常维护仍按 §3/§5 的源文件归属 | 不改原 `difficulty`、scheduler 权重、文本、节点、选项、seed 或 RNG；其他 Worker 不得在该演示包塞正式高难病例/新医学术语。真实原创内容进入 NAR 正式/草稿目录并交 MED 审校 |
| `src/index.ts`、`package.json`、`package-lock.json`、`public/manifest.webmanifest`、`index.html`、`README.md`、`docs/architecture.md`、`docs/decisions.md`、`docs/task-board.md`、`docs/ownership.md` | ARCH（本波直接同步；其他 Worker 不并发修改） | 版本 `0.8.0`、D-021、§20/§11/§9 与验证基线；`schemaVersion: 1` 不变，存档键/形状不变。标题页/HUD 不因版本同步自动显示难度；根文件/公共出口变更仍统一由 ARCH 处理 |
| `content/drafts/difficulty/standards/**`（NAR 标准/示例草稿）、`content/reviews/difficulty/**`、`docs/medical/difficulty/**`、`scripts/medical/difficulty/**`、`tests/medical/difficulty/**` (MED) | NAR / MED 各自子线 | NAR 只写 `standards/**` 原创草稿/分层标准提案（多重问题、演变、资源限制等），不写真实病例/凭空造术语，不自行改 schema 或标 approved；MED 输出来源、适用边界、审校意见与缺口，不伪造指南、不把标签认证为现实医学分级；未来如诞生正式目录/台账，路径须先向 ARCH/主智能体报备 |
| `src/ui/difficulty/**`、`tests/ui/difficulty/**`、`docs/ui/difficulty.md` | UI（难度展示子线，一个写入者） | 可立即用公共只读 `getCaseDifficultyTier`/常量制可访问的标签/图例/配置说明原型；不改 `App.tsx`/全局 CSS/引擎，不写开关/宣传主 HUD 已显示；正式挂载另由主智能体指定单一写入者/ARCH 集成 |
| `src/editor/difficulty/**`、`content/drafts/difficulty/editor/**`（EDITOR 编辑草稿，与 NAR 的 `standards/**` 以三级子目录隔离）、`tests/editor/difficulty*`、`docs/editor/difficulty.md` | EDITOR（难度编辑子线） | 模块化表单/推导预览，只调 `validateContentPack` 和公共常量，不复制规则、不改未知字段、不自动标 tier/批准/落正式包；新根入口/依赖先提议，由 ARCH 集成；不写 `content/drafts/difficulty/standards/**`，禁止并发写同路径 |
| `tests/qa/difficulty/**`、`tests/e2e/difficulty/**`、`docs/qa/difficulty.md`、`scripts/qa/difficulty/**` | QA（难度调度黑盒/分布验证） | 可立即写独立兼容/错误/统计测试与可复现脚本；只写自有路径，不改实现/夹具/既有测试，不放宽断言、不把单测/小样本当 E2E/医学证据；若有必要新增 npm 脚本或依赖，由 ARCH 改根配置 |
| 未来按班次/职业预设、动态调难、分布仪表盘或难度-结局加权路径（尚未创建） | 提案归 CAREER/ENG/UI 各自领域；共享契约/集成归 ARCH | 先交提案并经 ARCH、NAR/MED 评审；不得偷改本波 `difficulty`/`difficultyTier` 的既有含义或在 render/RNG 中暗加惩罚；未经 ADR 不得写死“高难=扣血/失败率增加”等规则 |

**v0.8 开工守则**

1. 先读 D-021、架构 §20、任务板 §11 与本节；D-020 的主角/白班夜班/急诊主轴口径继续有效。难度三档是工程作者标签，不得标成医学定级、真实病情严重度或“专家认证”；所有示例只用原创合成内容。
2. 公共字段/校验/倍率已被 `tests/difficulty.test.ts` 固定：旧字段必填且不改语义，新增可选字段默认不限/倍率 1，RNG 算法与候选顺序不改。发现边界 bug 给最小复现/建议补丁，由 ARCH 集中修改并跑全量。
3. 任何“整体调难”只能由已审校内容与显式调度配置驱动，不是随机惩罚。工程测试/统计只证明配置生效，不证明病例更难、医学正确或最终平衡；NAR/MED 对难度来源与正式标准另行把关。
4. 共享文件（`schema.ts`、`validate.ts`、`engine.ts`、`demoPoolPack.ts`、`src/index.ts`、`App.tsx`、全局 CSS、根配置/锁/文档）禁止并发抢写；原型/黑盒测试先在自有子目录完成。提交前跑范围内测试并报实际输出；最终集成由 ARCH 执行 `npm run check`、`git diff --check`、git/远端核验。

## 10. v0.9 病例后必读科普复盘扩展（D-022；在 §3/§7/§8/§9 路径隔离之上叠加）

> **v0.10 效力更正（D-023）**：本节保留 v0.9 初版路径分配与历史。运行时“必读、不可跳过、唯一确认”已由 D-023 改为结算后默认展示邀请、可读可跳过且均不扣数值；旧引擎不再停在 `awaiting-education`，而是 `education.pending`。旧夜班/科普子线后续任务以 §11 和 architecture §21 顶部勘误/§22.7 为准，不得继续把强制阅读当现行需求；职业切片 `debrief` 是三状态职业班次复盘，不是医学科普，也未接入 `EducationView`。

> 主人追加“冷门知识可以少量加入，但【病例结束要加上科普】”。D-020 定位与 D-021 难度规则均继续有效；本节分配 D-022 的科普契约、必读流程、占位界面及后续正式内容/审校/编辑/UI/QA 的路径。原则：工程只承载文本、审校元数据与状态机，不编造医学知识或冷知识、不把结构合法当作已审校；NAR 与 MED 分属各自路径，不并发写共享实现。

| 路径 / 路径模式 | 唯一所有者 | v0.9 说明与边界 |
| --- | --- | --- |
| `src/content/schema.ts`、`src/content/validate.ts`、`src/domain/state.ts`、`src/engine/errors.ts`、`src/engine/engine.ts`、`src/persistence/save.ts`、`src/index.ts`、`tests/education.test.ts` | ARCH（本波直接落盘公共契约与实现；日常按 §3 维护，其他 Worker 不并发改） | 已增 `EducationSourceReference`/`CaseEducationDefinition`、`CaseDefinition.education?`、`CaseEncounterStage`/`ActiveCaseEncounter.stage?`、科普校验与错误码、`awaiting-education` 拦截、`getPendingCaseEducation`/`acknowledgeCaseEducation`、存档严格校验与公共导出；本文件 43 项测试归 ARCH，其他 Worker 的独立验证放 QA/各自目录。任何 schema/校验/状态机扩展先给 ARCH 提最小契约变更请求 |
| `src/content/demoEducationPack.ts`、`src/ui/EducationView.tsx`、`src/ui/App.tsx`、`src/styles/base.css`、`src/engine/engine.ts` 中的 UI 提示文案 | ARCH（v0.9 基线直接落盘；UI 正式改版须由主智能体指定唯一写入者并与 ARCH 协调） | 新演示包仅给六个既有占位病例补明确未审校的占位科普；主试玩挂 `caseEducationDemoPack`、待读用 `EducationView`、确认后走 `acknowledgeCaseEducation`。正式内容不得直接塞进 `demoEducationPack.ts`；UI 原型先写自己的 `src/ui/education/**`，不得抢写共享视图/App/全局 CSS，更不得给待读态加跳过、自动确认、计时强迫或奖励 |
| `README.md`、`docs/architecture.md`、`docs/decisions.md`、`docs/task-board.md`、`docs/ownership.md`、`package.json`、`package-lock.json`、根入口/构建配置 | ARCH（本波直接同步；其他 Worker 不并发修改） | 版本 `0.9.0`、D-022、架构 §21、任务板 §12、所有权 §10 与验证基线；`ContentPack.schemaVersion`/存档 schemaVersion 保持 1，无新依赖或运行期外链。任何脚本依赖由 ARCH 集成，不私有改锁文件 |
| `content/guides/education/**`、`content/drafts/education/**` | NAR（科普作者子线，仅一个写入者） | 写作者指南、面向非专业玩家的通俗表达与原创合成/脱敏示范草稿；少量冷知识由 NAR 供稿并标注来源需求，不自标 approved、不伪造文献/术语、不写真实患者/个体化建议、不改源码或演示包。正式内容目录与审校标签入库流程待主智能体/ARCH/MED 约定，不把草稿自动当正式内容 |
| `content/reviews/education/**`、`docs/medical/education/**`、`scripts/medical/education/**`、`tests/medical/education/**` | MED（医学科普审校子线） | 建立并执行科普/冷知识审校规范：事实与来源可追溯、危险信号/求助/边界是否误导、可读性与术语解释；输出审校意见与未决缺口并记录核验范围。未经核验不标 approved，不发布真实患者数据，不伪造专家/指南背书，不直接改共享代码/占位演示。`validateCaseEducation` 只做结构判定，不等同 MED 审校 |
| `src/editor/education/**`、`tests/editor/education*`、`docs/editor/education.md` | EDITOR（科普编辑子线） | 独立纯模块原型：必填科普字段、可选 `curiosities`、`review_status` 与来源列表、复用 `validateContentPack` 定位错误、保真未知字段。不得修改共享 schema/校验规则、不得自动补写医学科普或自动升 approved、不新增第三方依赖；正式挂载/命令行入口等 ARCH 集成 |
| `src/ui/education/**`、`tests/ui/education/**`、`docs/ui/education.md` | UI（科普阅读体验子线，一个写入者） | 可立即做排版、长文层级、键盘焦点、非仅颜色状态提示、缩放/对比/替代语义原型；仍须保持科普主体不可跳过且唯一显式确认。不得改 `EducationView.tsx`/`App.tsx`/全局 CSS 或内核；正式集成由 ARCH 或无冲突的指定写入者完成。原型阶段不宣称已通过浏览器/无障碍验收 |
| `tests/qa/education/**`、`tests/e2e/education/**`、`docs/qa/education.md`、`scripts/qa/education/**` | QA（科普流程黑盒与端到端子线） | 可立即写独立黑盒/静态渲染测试，真实浏览器 E2E 待可用环境与根入口协调。验证只结算一次、待读不可绕过、确认后各推进路径、RNG/队列/奖励/旧档兼容、恶意改档拒绝、键盘/焦点/缩放与占位披露；不改实现/共享测试或放宽断言，不把单测当 E2E/医学证据，不私自新增根依赖/脚本 |
| “新病例必须有 education、正式发布必须 approved+有来源”的统一编辑器/入库/CLI 门禁路径（尚未创建） | 提案归 ARCH 接缝 + NAR/MED 政策，主智能体定优先级 | 先由 NAR-EDU-701/MED-EDU-701 给标准与审校流程，再由 ARCH 提兼容方案/ADR；不得偷改旧包校验使既有 115 项/旧夹具失败，不得以字数/自动化标签冒充审校。正式内容、审校状态记录、可读性工具与统一接线的目录另立后分配 |

**v0.9 开工守则**

1. 先读 [decisions.md](./decisions.md) D-022、[architecture.md](./architecture.md) §21、[task-board.md](./task-board.md) §12 与本节；D-020/D-021 仍生效。科普内容、冷知识示例与审校材料全部原创、脱敏/合成，不引入真实患者、专有指南全文、他人素材、真实商标或医疗软件内容。第三方文献只输出规范来源信息，不擅改许可证/素材权利。
2. 公共字段/状态机已由 `tests/education.test.ts` 固定：`education?` 省略保持旧行为、声明后终局先进入待读、效果只结算一次、确认前不推进、确认后不重抽/不消耗 RNG、旧档无 `stage` 合法。发现边界 bug 给最小复现/建议补丁，由 ARCH 集中修改并跑全量。
3. 科普 `review_status` 与病例抽取 `reviewStatus` 独立；`placeholder/draft/in-review/approved` 的界面提示不得弱化。不得为了消除提示或通过审核擅自把占位改成 approved，也不得把工程测试通过报告成医学正确性或正式上线。
4. 共享代码/演示包/UI/全局 CSS/根配置/文档禁止并发抢写；各工作包只写自己的路径，试验脚本/依赖先争取 ARCH 集成。提交前跑范围内验证并报告真实输出；最终集成由 ARCH 执行 `npm run check`、`git diff --check`、git/远端核验与 report.py 交付。

## 11. v0.10 职业主线可玩垂直切片与科普运行时补记（D-023/D-024；优先于 §3/§7/§8/§9/§10 中冲突的旧状态）

> 2026-12-26 v0.10.0。主入口现为《规培医生》规培最后一周的**独立合成职业切片**：16 个占位班次、白/夜各 5、急诊 6；每班选择→确定性结算→确认→下一班，三项长期状态 `trust/reputation/fatigue` 持久化。它仍不是正式剧情/医学内容，也没有接入旧 `GameState`、难度、科普、临床/培训/工作站内核或统一结局引擎。旧夜班/科普保留为兼容入口，运行时 D-023 可读可跳过。**本波工作树由 ARCH 落盘，待主智能体验收后交接；除 ARCH 外不得并发写下列基线文件。** 关键决策见 [decisions.md](./decisions.md) D-023/D-024，模块/数据流见 [architecture.md](./architecture.md) §22，任务边界见 [task-board.md](./task-board.md) §13。

| 路径 / 路径模式 | 唯一所有者与生效时点 | 允许的修改 / 明确边界 |
| --- | --- | --- |
| `src/career/slice.ts`、`tests/careerSlice.test.ts`（v0.10 新基线）；`tests/fixtures/education-v09-awaiting.json`（旧档迁移夹具） | **ARCH**（当前基线，随 v0.10 提交；`src/career/slice.ts` 与核心测试仅主智能体验收并明确交接后归 CAREER） | `slice.ts`：类型、校验、纯函数切片内核；`tests/careerSlice.test.ts`：14 项基线回归，CAREER 接手前只读。`tests/fixtures/education-v09-awaiting.json` 是 D-023 迁移夹具，保留不手改。验收前的加固提案放自有 `tests/career-core/**`；验收后 CAREER 写 `src/career/**`、`tests/career-core/**`、`docs/career/**`，不得借维护改共享导出/演示包/UI/存档策略 |
| `src/content/demoCareerSlicePack.ts`、`src/persistence/careerSliceSave.ts`、`src/ui/CareerSliceView.tsx`、`src/persistence/browserSaveStore.ts`（未改） | **ARCH**（v0.10 基线）；演示包/视图待验收后按主智能体指定路线交接，存档模块保持 ARCH/ENG 评审 | 合成包仅工程占位，不等于 NAR 正式内容；存档模块只 schemaVersion 1 切片信封/独立槽；`CareerSliceView` 只调用公共切片 API 与本地独立槽。其他人只读；UI 实验写 `src/ui/career/**`，编辑器写 `src/editor/careerSlice/**`，不直接改这三文件 |
| `src/ui/App.tsx`、`src/styles/base.css`、`src/ui/EducationView.tsx`、`src/content/demoEducationPack.ts`、`src/domain/state.ts`、`src/engine/engine.ts`、`src/persistence/save.ts`、`src/index.ts`、`tests/education.test.ts`（及 `tests/fixtures/education-v09-awaiting.json`） | **ARCH**（v0.10 直接落盘/补记；日常引擎与存档维护仍按 §3，但本轮并发冻结） | v0.10 接入双入口、职业切片样式、D-023 旧夜班可读可跳过与迁移兼容；切片 API 出口在 `src/index.ts`。其它 Worker 不并发改这些共享文件或科普旧测试；发现缺陷交最小复现给 ARCH/主智能体 |
| `README.md`、`docs/architecture.md`、`docs/decisions.md`、`docs/task-board.md`、`docs/ownership.md`、`package.json`、`package-lock.json`、根配置/入口/清单、`public/**` 既有原创资产 | **ARCH**（v0.10 同步） | 版本 `0.10.0`、文档 §22/§13/§11、D-023/D-024、基线/实测数字；无新依赖/外链/第三方素材。其它 Worker 不写共享文档、锁文件或根脚本；如需新增依赖/入口先向 ARCH 申请最小方案，由 ARCH 改动 |
| `src/career/**`（未来扩展）、`tests/career-core/**`、`docs/career/**` | **CAREER**（仅在基线验收并明确交接后；当前仅可写新建的 `tests/career-core/**` 黑盒提案） | 纯核心加固/属性测试/机制文档；保持确定性、0–100 截断、无 RNG/隐藏倍率、两段结算与严格重放。新状态键/第四状态/桥接/难度惩罚/科普挂接先提 ADR，不自行放宽契约或改 `tests/careerSlice.test.ts` |
| `src/ui/career/**`、`tests/ui/career/**`、`docs/ui/career.md` | **UI 职业切片子线**（可立即开工，每个子目录同时一个写入者） | 只读公共类型/读模型/合成 fixture 的体验、HUD、可访问性与原创文字氛围原型；可用 `src/ui/career/**` 内新组件/样式和自有测试，不改 `CareerSliceView.tsx`/`App.tsx`/`base.css`/内核/存档。正式挂载 UI-CAREER-802 须等 ARCH 验收、主智能体指定单一写入者；不复制真实医院软件/商业素材，不做不适的默认闪烁/骤响 |
| `src/editor/careerSlice/**`、`tests/editor/careerSlice*`、`docs/editor/career-slice.md`、`content/drafts/career-slice/editor/**` | **EDITOR 职业切片子线**（可立即独立纯模块） | 只写切片包编辑器/校验诊断/可携带表单，只读调用 `validateCareerSlicePack`/目录读模型；保持未知字段，不复制规则、不自动补齐或审校通过；正式根入口/依赖由 ARCH 集成，不改共享 schema/演示包/`src/editor/career/**` 旧职业编辑线 |
| `content/drafts/career-slice/story/**`、`content/guides/career-slice/**`、`docs/narrative/career-slice.md`、`tests/narrative/career-slice/**` | **NAR 职业切片内容子线**（可立即起草） | 原创草稿/作者指南，仅基于当前三状态与16占位班次，未审校标 draft；不写正式病例/医学结论/真实制度；不写 `editor/**` 子目录，不改 `src/content/demoCareerSlicePack.ts` 或 `demoCareerCatalog.ts`。未来正式目录如 `content/packs/career-slice/**` 在 MED/主智能体验收后另行放行，现无正式内容授权 |
| `content/reviews/career-slice/**`、`docs/medical/career-slice.md`、`scripts/medical/career-slice/**`、`tests/medical/career-slice/**` | **MED 职业切片审校子线**（可立即做边界/审校框架） | 只写审校意见/来源要求/风险与未决项；不改源码、演示包、正式草稿或审校状态字段实现；不编造来源/术语/顾问，不把合成三项状态或结构校验认证成医学分级/量表。真实主张审校依赖 NAR/调研供稿与主智能体安排 |
| `tests/qa/careerSlice/**`、`tests/e2e/careerSlice/**`、`docs/qa/career-slice.md`、`scripts/qa/careerSlice/**` | **QA 职业切片子线**（可立即独立测试） | 只调用公共 API/真实浏览器，写黑盒/属性/可访问性/离线/发布验收证据、缺陷与未覆盖项；不改实现/基线测试、不放宽断言，不私自改根依赖/脚本。临时本机脚本可作证据，不宣称随库可复现 E2E 或已认证无障碍 |
| `src/engine/careerSliceBridge.ts`、`tests/career-slice-bridge/**`（未来名称，尚未创建） | **未分配，待 D-024 后续 ADR 与主智能体指定**（可考虑 ENG 或 CAREER；同一文件单一写入者） | 统一 `GameState`/双槽迁移/旧变量映射/难度/科普接入先提案评审；在批准前禁止创建占位实现、改主存档/旧引擎或声称已桥接。现有 `src/engine/careerBridge.ts` 等属 §8 既有未来提案，同样未创建，不视为本波已实现 |

**v0.10 开工守则**

1. 先读 D-020、D-023、D-024、architecture §22、task-board §13 与本节；旧 §10 的强制科普 UI/内核描述仅作历史，实际以 D-023 为准。不要沿用“新入职/第一年/全程受监督”或“16 班完成即唯一正式结局”。
2. 切片是独立、全合成、确定性原型。三项数值是工程占位（不是医学/心理量表或真实考核）；边界内的选择只有显式整数增量、无随机惩罚。内容难度/长期线索/正式结局等不在当前切片契约内，先提案，不靠静默扩字段绕过。
3. 新子目录互不重叠：EDITOR 独占 `content/drafts/career-slice/editor/**`，NAR 只写 `content/drafts/career-slice/story/**` 等自有路径；UI 原型不写共享 `App.tsx`/`base.css`/`CareerSliceView.tsx`；QA 不改实现。共享文件变更由 ARCH 统一集成，合并冲突时先停写并报主智能体。
4. 不新增第三方素材/依赖/外链，不复制商业医院软件/商标/真实患者或员工数据，不把占位数值/剧情/测试通过说成正式内容或医学审校通过；不触碰其他项目或凭据。新增源码/文档均保持 UTF-8 与本仓库路径范围。
5. 提交前自检只含自己的路径、`git diff --check` 与实际范围测试；最终集成由 ARCH 跑 `npm run check`、核验构建/产物/远端/干净状态并用 `report.py --kind worker --key night-shift-architect --status completed` 汇报。主智能体验收前不把候选包/草稿当成已接收。

## 12. v0.10.1 UI 首切片整合、B 案与内容闸门（D-025；优先于前文冲突归属）

> 2026-12-26 晚。ARCH 已将 PR #1 初版（`feat/slice-ui-01` / `aafe851`）本地集成为 `main` 的交叉合并 `6db698d`，并接入真实职业切片引擎；该合并未被 GitHub 当时识别为 PR merge。PR 随后追加到 `3eaa736`，最终由 v0.11.0 `cb2e27a` 实际合入；现行范围与新增音频契约归属以 §13 / D-026 为准。以下路径为**已合入共享基线**，不再允许其他 Worker 以“我的 PR 分支/原型”为由并行改写；表中“所有”指整个后续工作包的排他写入范围，只读/提案不受限。

| 路径 | 当前唯一写入/维护者 | 规则 |
| --- | --- | --- |
| `src/ui/careerSliceAdapter.ts`、`src/ui/CareerSliceView.tsx`、`tests/ui/careerSliceView.test.tsx` | **ARCH 集成基线**（本轮新增/修改）；后续指定维护者须经主智能体或 ARCH 明确交接 | 适配器只做纯读模型投影，不写文案规则/不结算；视图唯一拥有会话和动作，不复制引擎条件。其他线发现事件或 props 缺口，在报告给最小复现/提案，由 ARCH 评审后改接口，不直接并发编辑。旧 `tests/careerSlice.test.ts`、`src/career/slice.ts` 仍属核心维护基线，本轮可变 debrief 扩展与相关测试由 ARCH 接线，不等同授权 UI/QA 修改结算核心。 |
| `src/ui/slice/**`（含 `types.ts`、`index.ts`、`SliceWorkbench.tsx`、`SliceCaseEncounter.tsx`、`SliceEducationDebrief.tsx` 等已合入组件）及 `src/styles/slice.css` | **UI 首切片/UI 线维护的已合入共享组件基线**；本轮类型对齐与最小接缝调整由 ARCH 完成，后续改动需主智能体指定 UI 单一写入者并与 ARCH 协调 | 组件只通过 props/事件工作，不导入 `career/slice`、存档或 DOM 外部状态。后续 UI-CAREER-1004 默认只写独立 `src/ui/career/**` 原型并提供整合补丁；未经明确指派不得改已合入共享组件/样式或覆盖其测试断言。保持 B 案一次性非模态说明、可跳过/收起、不锁焦点/滚动、语义/键盘与减少动效。 |
| `src/styles/career-slice.css`、`src/main.tsx`、`src/ui/CareerSliceView.tsx` 顶部标题文案、`src/ui/App.tsx`（本轮未改但属根入口） | **ARCH** | `main.tsx` 顺序 `base.css → slice.css → career-slice.css`；样式命名隔离，不覆盖旧夜班/README 所述其它 UI 命名空间；不新增外链字体/图标/依赖。 |
| `src/ui/slice/evidence/**`，包括原 PR 14 张截图/报告 | **UI 首切片原始证据，冻结只读** | 不改写、不删除、不用整合后的截图覆盖原型证据；保留原报告上下文。 |
| `evidence/v0.10/**`（10 图+`browser-smoke-report.json`）与 `scripts/smoke-ui.mjs` | **ARCH/QA 整合回归基线**；本轮由 ARCH 入库，后续由 QA 维护 | 截图/报告是实测证据，不手改数值或伪造重跑；脚本仅隔离用户目录/本地预览、只用 Node 内置能力，不改工程/真实用户档。后续更完整 E2E 写 QA 自有路径并在 `docs/qa/career.md` 报告，不冒充本次冒烟是完整验收。 |
| `tests/ui/careerSliceView.test.tsx` 新增的 3 项旧档/非法元数据/幂等测试；`docs/content-gates-slice01.md` | **ARCH**（本轮来源核对与边界记录） | 测试是回归基线，不放宽断言来掩盖接口问题；闸门文档只记录来源/状态/接入条件，不转为正式医学结论，后续更新须附新证据。 |
| `src/content/demoCareerSlicePack.ts`、`src/content/demoCareerCatalog.ts`、`src/persistence/careerSliceSave.ts`、`src/engine/**`、`src/career/slice.ts`、旧 `src/domain/**`、`src/content/**` 现有演示包 | 原所有者（核心/CAREER/ENG/ARCH 依既有表） | 本波只由 ARCH 在 `slice.ts` 加可选 debrief 和三个幂等动作（未改效果/门槛/目录/演示包）。不得为提高“正式感”向 demo 添加正式病例、科普、难度倍率或改存档槽/版本；新功能先 ADR。 |
| `package.json`、`package-lock.json`、`README.md`、`docs/{architecture,decisions,task-board,ownership}.md`、根配置/CI | **ARCH** | 版本现为 `0.10.1`；package 无新依赖。其他 Worker 不自改根依赖/脚本/全局文档，在汇报中给建议。 |
| `tests/e2e/career/**`、`tests/qa/career/**`、`scripts/qa/career/**`、`docs/qa/career.md` | **QA（后续独立验收）** | 可立即新建自有路径做真实重启按钮/两槽隔离/键盘/屏幕阅读器/高对比/缩放/离线等；只读基线、不改实现或已有测试、不复制或覆盖 `evidence/v0.10/**`。 |
| `src/ui/career/**`、`tests/ui/career/**`、`docs/ui/career.md` | **UI（后续增强原型）** | 独立子目录可并行；不直接改 `src/ui/slice/**`、`CareerSliceView.tsx`、`main.tsx`、全局样式/根入口。向 ARCH 提交可审阅补丁，保持原创、不引入第三方素材/真实医院界面。 |
| 外部 `D:/night_shift_medical/docs/slice01/**` 与 NAR 的返修稿；仓库内容审校/草稿区自有路径 | **MED/NAR 各自所有，外部源对本仓库只读** | 不复制外部绝对依赖进运行时代码；不擅自拷贝未锁定正文到 `src/content`、演示包或测试 fixture；MED 结论只覆盖被审对象，叙事待复核稿不得冒称 `approved`。仓库内新正式草稿路径、审校台账命名由 MED/NAR 自定且互不覆盖。 |
| `content/packs/**`、`content/cases/**`、`src/content/formal*/**` 等首切片正式内容接入路径（尚未创建） | **未分配；ARCH-CONTENT-901 提案后由主智能体指定唯一写入者** | 须通过闸门文档五步：MED 复核锁定 → NAR 逐例映射锁定 → ARCH 新版本契约/审校字段 → 指定实现接入并保留合成/旧档隔离 → QA 独立核对。批准前禁止创建看似正式的空壳或“临时”把待审稿塞进 demo。 |

**v0.10.1 守则**

1. 开工先读 D-025、architecture §23、task-board §14、本节及 [内容闸门](./content-gates-slice01.md)；旧 §11 只解释 v0.10.0 历史，必须服从本节的已合入归属和 B 案。
2. B 案属验收不变量：首次说明只出现一次且已读状态跨刷新保留；非模态、不锁焦点/滚动、可无需阅读即跳过并完成本班且只结算一次；归档可再次打开、关闭回到原阶段、不重播说明、不改三状态/历史/时钟。修改 UI 元数据结构必须版本兼容、拒绝坏形状并有回归测试。
3. 三状态/选择/门槛/历史仍是 `src/career/slice.ts` 唯一权威，React/适配器/测试 fixture 不复制结算规则；运行数据按不可信输入校验，不输出/收集密钥或真实个人健康信息。
4. 所有截图/报告为证据：更新需能复现命令，且不得修改旧证据。仅由 ARCH/主智能体完成最终 `npm run check`、浏览器复验、`git diff --check`、远端核验和上报；其他 Workers 返回自己的命令、结果、修改列表与未决项。

## 13. v0.11.0 PR #1 最终头、可选音频展示契约与证据归属（D-026；优先于 §12 旧快照）

> 2026-12-26 晚，ARCH 将 `resident-ui-dev` 的 PR #1 最新头 `3eaa736644c55fb30e5ba7ec3d173ea722fe850e` 合入 `main`，交叉合并 `cb2e27ade05bfefee2dd1949d781c57424c96d68`（父 `eb600e8`、`3eaa736`）。§12 的 B 案、内容闸门、原型隔离仍有效；“30 项 UI 单测 / 17 文件 217 项 / merge 6db698d 已被 GitHub 标记”等是 v0.10.1 快照，以本节现行基线为准。以下为**已合入共享基线**，不是开放并行编辑区。

| 路径 | 当前唯一写入/维护者 | 规则 |
| --- | --- | --- |
| `src/ui/slice/audioContract.ts`、`audioEvents.ts`、`audio-runtime.d.ts`、`SliceAudioControls.tsx`、`SliceAudioSceneSync.tsx` | **UI 线提供、已合入的共享展示/契约基线**；后续由主智能体指定的 UI 单一写入者与 ARCH 协调 | 仅纯类型/UI 契约与显式绑定渲染色层；不创建真实音频对象、不导入切片内核/存储、不在渲染或副作用自动播放。改键名/绑定形状会影响未来真实引擎，须先与 ARCH 评审并更新测试；当前归属不等于授权直接改根入口或结算。 |
| `src/ui/slice/previewAudioFallback.ts`、`src/ui/slice/vite.preview.config.ts`、`src/ui/slice/preview.{html,tsx,css}`、`tests/ui/slice/browser-check.mjs` | UI 独立预览/检查工具由 UI 维护；合入版本受基线保护 | 降级绑定只在独立预览且没有真实引擎时使用，不是产品运行时；不得把其 `available:false` 控件当正式应用有音频入口。改动不能污染 `dist`、根 Vite 配置或主入口。 |
| `src/ui/slice/INTEGRATION.md`、`evidence` 下的原有原型/音频/真实引擎记录 | UI Worker 来源资料；**证据与历史记录冻结只读**，文档新增说明由 ARCH/指定维护者追加 | 保留 `audio-real` 是临时 worktree 合入 PR #3 的证据上下文，不视为本库有 `src/audio/**` 或 ARCH 已复跑。不得手改截图/报告或拿旧图冒充本次实测；新增/修正只追加带日期归属的说明。 |
| `src/ui/slice/SliceEducationDebrief.tsx`、`types.ts`、`index.ts`、`SliceWorkbench.tsx`、`SliceCaseEncounter.tsx`、`SlicePrototype.tsx`、`src/styles/slice.css` | **ARCH/UI 共同审阅过的已合入共享组件基线**，与 §12 相同需指定单一写入者 | ARCH 在合并时保留 framing=`shift`/合成复盘、B 案非模态/不锁定/可跳过，同时合入可选 `onIntroDismiss`/`onFieldToggle`、`SliceEducationFieldId` 与 `audio?`。不因合入上游新 props 就默认启用折叠或音频；调用方省略仍兼容。后续增强写自有原型，不并发改共享文件。 |
| `src/ui/CareerSliceView.tsx`、`src/ui/careerSliceAdapter.ts`、`tests/ui/careerSliceView.test.tsx`、`src/ui/App.tsx`、`src/main.tsx`、`src/styles/{base,career-slice}.css` | **ARCH 集成基线** | 唯一容器当前不传 `audio`/`audioScene`、不导入真实/降级音频实现；仅挂 base→slice→career-slice。接真实引擎的容器改动必须由主智能体指定单一集成者经 ADR/任务派发，不能由音频原型或外部 PR 自动获得该权限。 |
| `src/career/slice.ts`、`src/domain/career.ts`、`src/content/demoCareer*`、`src/persistence/careerSliceSave.ts`、`tests/careerSlice.test.ts`、`tests/ui/slice/{slice-state,slice-encounter,slice-education,slice-workbench,slice-audio}.test.tsx` | 原核心所有者/测试基线；本波未因音频契约改核心或存档 | 音频场景/SFX 是 UI 演出，不参与三状态/门槛/结算/时间。`slice-audio` 19 项属纯绑定/呈现/事件回归，不得描述为真实播放器测试；旧核心、存档与 UI 断言不放宽。 |
| `src/audio/**`（真实控制器、解码、调度、素材、偏好）及任何音乐/音效文件 | **尚未合入、未分配**；等待独立音频交付和主智能体另派唯一集成者 | 本仓库当前无此真实运行时/素材；不得把外部 PR 分支或 `previewAudioFallback` 当成本库授权。真实接入前审阅权利/许可/来源、依赖、降级、默认静音与手势、键盘/读屏、存储兼容，并单独更新归属。不得顺手新增外链/第三方素材。 |
| `scripts/smoke-ui.mjs`、`evidence/v0.10/**` | **ARCH/QA 整合回归基线；历史证据冻结** | 本次合入代码的 239 检查/10 图来自 ARCH 对重建产物的复跑，临时证据与旧入库证据不混写。脚本验证无音频注入的默认流程，不验证真实音频；新 QA 写自有路径。 |
| `package.json`、`package-lock.json`（现 `0.11.0`）、`README.md`、`docs/{architecture,decisions,task-board,ownership}.md`、根 Vite/TS/Vitest 配置 | **ARCH** | 本波无新增依赖；其他 Worker 不自改版本/根配置/全局文档，建议写自有报告或补丁。历史 D-025 与旧计数保留作快照，D-026/§15/§13 为现行补记。 |
| 后续 `tests/qa/audio/**`、`scripts/qa/audio/**`、`docs/qa/audio.md`、`src/ui/audio-lab/**`、`docs/ui/audio-*.md` 等 | **QA / UI 各自自有原型/验证路径（尚未创建，须主智能体派发）** | 可与本基线并行，只读现行契约/实现，不改共享 `src/ui/slice/**`、`src/audio/**`、根入口、内容/存档、冻结证据或测试基线。真实引擎合入前 QA 只能证明无注入/降级/纯绑定，不能自称完成了真实音频验收。 |
| 内容闸门路径 `content/packs/**`、`src/content/formal*/**`、外部 MED/NAR 资料 | **维持 §12 的未分配/各自所有** | 本波不接任何正式或待审病例、科普或医学音效说明，不把合成复盘/声音契约当医学结论；新的内容接入仍走 MED→NAR→ARCH→QA。 |

**v0.11.0 守则**

1. 开工先读 D-026、architecture §24、task-board §15、本节与 §12；对 PR #1 的最终头以 `3eaa736`/`cb2e27a` 为准，“已有音频控件代码”不等于“游戏已经有声音”。
2. 默认入口必须保持不注入 `audio` 的零音频行为；任何真实注入需主智能体另派、素材与实现审阅、显式手势启停及失败降级，不以 UI 单测/临时证据替代。
3. B 案与 D-025 核心不变量继续保护：framing=`shift` 的合成复盘不冒充医学，说明一次且非模态，跳过/收起只结算一次，归档重开不改数值/时钟、不重播提示；音频可选 props 不改变存档 schema 或默认流程。
4. 只有指定单一写入者改共享集成面；自有原型/QA 路径互不重叠。提交前自检范围与测试；最终由 ARCH/主智能体完成 `npm run check`、冒烟、diff/远端与干净状态核验并 report.py 上报。证据冻结，任何新实测写新位置并注明来源、日期、范围。

## 14. v0.12.0 P1 双病例首急诊白班参考内核路径与保护边界（D-027；优先于前文冲突归属）

> 2026-12-26 晚。ARCH 新增独立 P1 内存参考内核，未把它接入现有 UI、职业切片、旧引擎或任何存档槽。§13 的 PR #1/可选音频基线、B 案、内容闸门、证据冻结与单写者规则全部继续有效。本节列出的现有文件是**已落盘 ARCH 基线**；其他 Worker 只读复用，发现缺陷请在自有区写复现/建议补丁，由 ARCH/ENG 按新派工集成。

| 路径 / 文件 | 当前所有者 | 允许的修改与边界 |
| --- | --- | --- |
| `src/emergency/contract.ts` | **ARCH（P1 契约所有者）** | P1 双病例 pack/state/错误/常量/不透明引用类型；改字段、状态形状、权限枚举或版本必须新增 ADR/兼容与迁移测试。不得在契约内塞正式临床文案、剂量/阈值或 UI 组件。 |
| `src/emergency/validate.ts` | **ARCH（P1 校验/发布门禁所有者）** | 静态结构与归属校验、发布候选检查；不得放宽事件跨病例、执行者/选项、B 案或摘要门禁以让未审内容通过。外部文件哈希验证/正式导入工具另立任务。 |
| `src/emergency/kernel.ts` | **ARCH（P1 内核所有者）** | 纯函数时间/条件/效果/终局/复盘呈现逻辑；不在 React、DOM、localStorage、网络、真实时钟或 RNG 内隐式调用。ENG 获派后才可另建持久化/适配层，改核心语义需 ARCH 审核与性质/回归测试。 |
| `src/index.ts` 中 emergency 公共导出 | ARCH | 只导出稳定公共 API；其他线不通过深层私有符号绕过校验。 |
| `tests/emergency-validator.test.ts`、`tests/emergency-kernel.test.ts` | ARCH/ENG 内核回归基线 | 可追加断言但不得削弱原安全/确定性断言；作者本人验证仅据实报告。独立 QA 不直接改这两个文件，写自有 `tests/qa/emergency/**`。 |
| `tests/fixtures/emergencyFixture.ts` | ARCH 合成夹具 | 全部为工程占位；不得填入真实患者数据、未审正式病例/科普或把 `synthetic-fixture` 改为正式已审。演示/预览若要扩展夹具，另建自有文件并保持可追溯。 |
| `src/ui/emergency-lab/**`、`docs/ui/p1-*.md` | **尚未创建、未分配**（可派 UI 自有原型） | 只写只读原型/提案，消费内核投影，不复制规则，不改共享 `src/ui/slice/**`、`App.tsx`、`CareerSliceView.tsx`、`src/styles/**` 或根入口；正式接线由指定单一集成者完成。 |
| `tests/qa/emergency/**`、`scripts/qa/emergency/**`、`docs/qa/emergency.md`、`docs/qa/p1-*.md` | **尚未创建、未分配**（可派 QA 自有验证） | 只读公共 API 与夹具，独立测性质/坏输入/因果/复盘；不改内核/夹具/既有证据，不把合成测试当临床或真实浏览器验收。测试文件所有权与实现分开。 |
| `tests/e2e/emergency/**`、`tests/ui/emergency/**`、`docs/qa/p1-browser-*.md` 等未来 UI 验收 | **尚未创建、待派** | 仅在 P1 容器有正式挂载/数据后由 QA/UI 各写自己的验收文件；需新的真实浏览器证据路径，不覆写 `evidence/v0.10/**`、`src/ui/slice/evidence/**` 或作者旧证据。 |
| `src/emergency/persistence*.ts`、未来 P1 根存档封套/迁移与适配器 | **ARCH 设计接口；ENG 获派后实现** | 不得由内容/UI/QA 顺手写入；不得改 `src/persistence/careerSliceSave.ts`、`careerSliceSave` 键、旧 `night-shift-unfinished` 槽或用 P1 状态覆盖已上线切片档。新增槽/版本/跨夜映射需单独 ADR、严格读档与无原档损坏回归。 |
| `src/emergency/**` 的正式内容加载、难度/调度/真实计时扩展、编辑器文件、`content/packs/p1/**` 等 | **尚未创建/未分配；MED/NAR 仅自有审校/叙事输入** | 正式内容须 MED/NAR 冻结并由 ARCH 定义版本/来源锁与校验，再由指定 ENG/EDITOR 接入；工程不做医学结论/随机惩罚，不把 `README`/夹具中占位或人工摘要当正式已审内容。未派前不自行新增。 |
| `src/ui/{App.tsx,CareerSliceView.tsx,careerSliceAdapter.ts}`、`src/ui/slice/**`、`src/styles/{base,slice,career-slice}.css`、`src/career/**`、`src/engine/**`、`src/persistence/**` | 原有所有者（见 §11–§13） | 本波**均未改动**。P1 接线只能另立 ADR 并指定单一集成者；不得借内核任务重写主入口、切换 UI 或引入真实音频/素材。 |
| `package.json`、`package-lock.json`、`README.md`、`docs/{architecture,decisions,task-board,ownership}.md` | ARCH | 本波版本升 `0.12.0`（无新增依赖），文档同步 D-027/§25/§16/本节；其他 Worker 不改全局版本/文档，不提交 `dist/`。 |
| `evidence/v0.10/**`、`src/ui/slice/evidence/**`、任何既存报告/截图 | 冻结历史证据（各自原作者/ARCH 记录） | 不手改、不覆盖、不把旧截图当 v0.12.0 实测。P1 内核本轮为 Node/Vitest 逻辑与构建验证，无新增浏览器证据。 |

**v0.12.0 守则**

1. 开工先读 D-027、architecture §25、task-board §16、本节及 D-020/D-021/D-025 的现行边界。P1 已落盘的只是**独立参考内核与合成测试**，不是已接入 UI 的正式游戏模式，也不是正式内容/医学审核通过。
2. 公共内核继续以纯函数、不可变更新、严格包校验、确定性时间与 B 案可跳过复盘为不变量。正式 `approved-locked` 摘要只是发布候选门禁，不验证外部文件/权利/医学结论；内容引用和叙事/审校材料各自归 MED/NAR。
3. 两病例 `CS-01`/`CS-06` 是契约 ID；顺序、证据标签、偏好或等待不是自动评分。难度/资源限制/多重问题应由 MED/NAR 通过显式规则和内容表达；工程不加入随机惩罚、隐藏扣分或未经审校的术语/数值。
4. P1 UI、根存档、跨夜、正式内容加载、编辑器与 QA 独立验证按 task-board §16 另行派工；共享 `src/emergency/**`、既有 UI/存档、根配置和全局文档不因并行多写。个人报告只列自己实际修改/运行范围，最终集成和 `npm run check`/远端核验由 ARCH/指定单一集成者处理。

## 15. v0.13.0 首切片美术整合路径、作者资产与证据保护（D-028；优先于前文冲突归属）

> 2026-12-26 晚。`resident-art-dev` 的 PR #2 已合入 `main`（合并 `84508b7`，作者头 `ced874d`），ARCH 已完成正式标题/切片整合。下列作者路径是**已交付且受保护的资产/文档**，其他线只读消费；整合层与根入口由 ARCH 维护，后续需求走派工。§12–§14 的 B 案、内容闸门、音频未注入、P1 独立内核等边界继续有效。

| 路径 / 文件 | 当前所有者 | 允许的修改与边界 |
| --- | --- | --- |
| `src/assets/slice/tokens/**`、`brand/**`、`illustrations/**`、`icons/**`、`avatars/**`、`decor/**`、`docs/art/**` | **resident-art-dev / 美术线（原始作者与台账所有者）** | 作者交付的 Web-ready 资产、原创字体转曲字标、tokens、来源/许可/哈希台账、预览图与离线样张；ARCH 整合不改写其内容/来源声明。后续补充/替换同样走美术线新提交或明确修订，不覆盖原母版/旧清单；AI 辅助素材的独立人工终审由项目方另行负责 |
| `src/ui/art/{ArtIcon,ArtShiftBanner}.tsx`、`src/styles/art-integration.css` | **ARCH（v0.13 整合层基线）** | 白名单图标静态内联、只读三态氛围带、标题/局部主题覆盖；修改需保持 `ArtTheme`/props、`data-rd-theme`/`data-art-theme`/`data-art-scene`、无业务写回、不引入外链/任意 SVG/未审素材。后续 UI 原型写自有 `src/ui/art-lab/**`，不直接改这里 |
| `src/ui/App.tsx`、`src/ui/CareerSliceView.tsx`、`src/main.tsx`、`index.html` | ARCH（根入口/整合唯一写入者）；原 UI 线只读 | 标题真实 DOM/无字标背景/旧入口/错误状态、切片只读派生与样式挂载顺序、自有 favicon。不得在本波接口外顺手改引擎/存档/`src/ui/slice/**`/B 案，关闭旧入口或改文案占位边界 |
| `src/ui/slice/**`（含 education/workbench/audio 等）与 `src/styles/{base,slice,career-slice}.css` | resident-ui-dev / 原作者（既有基线） | **本波未修改**。整合层只在外层作用域覆盖标题与独立 `.art-shift-banner`，不重写作者组件、不复刻 B 案交互；`tests/ui/slice/**` 保持通过。需要新增 UI 功能走另派/自有原型，不借用本波改共享组件 |
| `src/ui/careerSliceAdapter.ts`、`src/career/**`、`src/persistence/**`、`src/engine/**`、`src/domain/**`、`src/clinical/**`、`src/workstation/**`、`src/emergency/**` | 各自原有所有者（ARCH/ENG/核心线） | **本波均无业务改动**；无新增存档字段/槽位/迁移。美术状态不得流入领域或持久层；P1/音频/正式内容的待派边界沿用 §13/§14 与任务板 §15–§17 |
| `tests/ui/art-integration.test.tsx`、`tests/ui/careerSliceView.test.tsx`、`tests/ui/slice/**` | ARCH（首个为 v0.13 本波新基线）；原 UI/QA 各自回归 | 新测试断言白名单、真实标题、三态/场景矩阵、B 案与样式顺序，可追加严格断言但不放宽旧测试/删保护；独立 QA 写自有 `tests/qa/**`/`tests/e2e/**`，不直接改这些基线 |
| `scripts/smoke-ui.mjs`、`evidence/v0.13/**` | ARCH（v0.13 当前浏览器验收脚本与证据） | 脚本默认新证据目录，覆盖主流程/存档/归档/主题/移动标题与 250 项报告；其他 Worker 新跑用自有输出路径/prefix 或独立脚本，不覆盖当前报告，不把脚本当 CI/无障碍认证 |
| `evidence/v0.10/**`、`docs/art/previews/**`、`src/ui/slice/evidence/**`、任何作者/历史报告与截图 | **冻结历史证据（原各自作者）** | 不手改、不覆盖、不重截到旧名。新整合实测只写 `evidence/v0.13/**`；作者样张/台账原样保留。后续复验可写新路径并在报告注明来源、环境、日期与范围 |
| `package.json`、`package-lock.json`、`README.md`、`docs/{architecture,decisions,task-board,ownership}.md` | ARCH | 版本 `0.13.0`（美术资产已随 PR #2 入仓，无 npm 新依赖）；文档同步 D-028/§26/§17/本节/README。其他线不自行改版本、全局文档或提交 `dist/`/`node_modules/` |

**v0.13.0 守则**

1. 开工先读 D-028、architecture §26、task-board §17、本节与 D-025/D-026/D-027。标题与主切片氛围已上线，但仍是合成工程占位：不将美术文件、测试数或截图当作正式病例/医学审校/人工美术终审/音频接入完成。
2. 视觉只读：主题从已有状态派生，`ArtShiftBanner` 不读写 store/kernel；B 案复盘非模态、可跳过、首次提示一次、归档不改数值，工作台焦点/滚动不受装饰影响。夜班/复盘/归档/终点不得偷用白班场景充当正式演出或医学信息。
3. 资产按作者原路径与台账溯源；贡献/许可与 AI 辅助插画说明不回写成“纯手绘”或“已人工终审”。未使用素材保持可用但不宣称全上屏；新增第三方/生成素材、动效、音效或正式惊悚场景须另派、另审来源与许可，不擅自塞入。
4. 单写者规则：共享 `App.tsx`/`CareerSliceView.tsx`/根样式/入口/`src/ui/art/**`/冒烟脚本/旧证据不因并行多写。QA/UI/BACK/EDITOR 各自写自有验证/原型/建议；报告只列本人实际改动和运行结果。提交前自检范围/测试，最终由 ARCH/主智能体重跑 `npm run check`、真实浏览器、diff/远端/干净状态并 report.py 上报。

## 16. v0.15.0 视频病例首切片路径、决策契约与证据保护（D-029；优先于前文冲突归属）

本节适用本次在 `main` 工作区完成的 v0.15.0 基线及后续提交。新切片是独立纯内核 + 注入式 `SaveStore` 的展示层；经核对，所称视频病例 PR/分支未出现在 GitHub 远端，`D:/resident_ui_work` 仍是旧 UI 分支 `3eaa736` 的只读历史来源，不能当作本次视频切片的作者或合并来源。以下范围是**当前已落盘交付的归属**，不代表其他 Worker 已被派工。

| 路径 | 归属 / 当前状态 | 允许改动与约束 |
|---|---|---|
| `src/decisions/**`（`types.ts`、`index.ts`） | ARCH 本波单写者已交付；正式扩展由 NAR/MED 提案、ARCH 接线 | 结构化 `VideoCaseDecisionSpec`、枚举与只读格式化；不含真实临床策略，不接收未知字段、不随 UI 或难度改结算 |
| `src/videoCases/**`（`types.ts`、`validate.ts`、`kernel.ts`、`demoPack.ts`、`index.ts`） | ARCH 本波单写者已交付 | 严格 schema、内核与全合成夹具。未来 ENG/EDITOR 若要改契约/内核须另派 + ADR/测试；NAR/MED 不直接改已发布夹具或把占位参数换成未审医学建议 |
| `src/persistence/videoCaseSave.ts` | ARCH 本波已交付 | 仅独立槽 `video-case-slice-auto`、封装/严格重放读取；不得复用/覆盖职业切片/旧夜班/音频偏好槽；任何迁移或共享框架重构另派 |
| `src/ui/videoCases/**`、`src/styles/video-case.css` | ARCH 本波直接编写的可玩外壳 | 这里实际接内核、状态、B 案式非阻塞呈现与三态主题。UI 后续可提无障碍/视觉补丁，但需 ARCH 协调单写者；禁止在组件内复制规则/直接写 localStorage/新增真实视频或外部资源 |
| `src/styles/art-integration.css` | 原 §15 ART/ARCH 范围；本波 ARCH 仅追加 `.video-case-root` 相关的受控主题映射 | 不改写既有 art/.slice CSS、不删除/重排 tokens 顺序、不影响 title/career 主题；UI/QA 不并发覆盖 |
| `src/ui/App.tsx`、`src/main.tsx`、`src/index.ts`、`src/ui/art/ArtIcon.tsx`（只读使用） | ARCH 共享入口/集成范围 | 本波新增 `video` 屏和视频主入口，保留职业主线/旧夜班独立槽与入口；`ArtIcon` 仅复用不修改。其他 Worker 不应在并行分支随意改根入口造成冲突；音频仍只通过原有只读展示入口，不自动播放 |
| `src/ui/art/artModel.ts` | ART/ARCH 只读，本波未改 | 标题主 CTA 与旧入口继续按 `hasSave` 投影；`art-integration.test.tsx` 既有测试保留（本波扩展/适配新入口），不由其他 Worker 重写为迎合未审行为 |
| `tests/videoCases.test.ts`、`tests/decisions.test.ts` | ARCH 本波已交付的回归基线 | 覆盖校验/权限/确定性/相位/封套/重放；QA 可新增独立测试文件或副本，不在自己分支删除原测试以绕过失败。修共享测试需在修复包明确 diff |
| `tests/ui/art-integration.test.tsx` | ARCH 本波为新增视频入口/主题适配过的既有测试（原 ART 基线） | 不减少原断言；新 UI 变更须保持旧入口与视频入口语义测试通过 |
| `scripts/smoke-video-case.mjs`、`evidence/v0.15/**` | ARCH 本波真实浏览器验收入口与实测产出 | 只允许 QA 独立复跑写入自己的新目录/报告，不覆盖或手改本证据；图片为实测截屏，不调包成“人工美术验收”或“无障碍认证” |
| `README.md`、`docs/architecture.md`、`docs/decisions.md`、`docs/task-board.md`、`docs/ownership.md`、`package.json`、`package-lock.json` | ARCH 统一文档/版本单写者 | 本波版本 0.15.0 与 D-029 已落盘；其他 Worker 写各自审阅/报告/草稿到独立目录并给变更摘要，不并发编辑共享文档或锁文件。正式内容/媒体/音频另派时再按新 ADR 更新 |
| 冻结/历史 `src/ui/slice/**`、`src/ui/careerSlice/**`、`src/ui/art/**`、`evidence/v0.10/**` 至 `v0.13/**`、`docs/art/**`、`D:/resident_ui_work/**` | 原作者/历史归属；本波只读或仅保留，不改 | 保留 B 案、职业主线、美术母版与证据哈希；不在本波借视频病例接入重写其界面或文案。新的 UI 改进仅通过独立工作包/提案 |
| `src/emergency/**`、`src/content/workstationSchema.ts`、`src/domain/workstation.ts` 及 P1 测试等 | ENG/MED/QA 各自 §14 范围 | 本波完全未改；视频病例首切片不复用/不替代 P1 参考内核产品化，不因本波测试变绿宣称 P1 接入完成 |
| `src/content/**`、`src/clinical/**`、`src/domain/**`、`src/persistence/save.ts`、旧夜班占位、`tests/career*.test.ts` 等 | 原 ENG/EDITOR/QA 范围；本波只遗留 `src/content/education*` 等前序已提交内容 | 本波视频病例不改动这些业务规则、旧主循环或旧存档；后续正式内容勿在视频切片工作包中顺手修改 |

**v0.15.0 守则**

1. 开工先读 D-029、architecture §27、task-board §18、本节；视频病例首个可玩闭环是**两例合成夹具、四步决策、原型终点**，不是正式一周、正式剧情、正式病例库、P1 UI、真实视频播放器或固定结局。
2. 权限/结算/时间/存档只在纯内核；UI 只投影和派发。难度 `standard|hard|expert` 只是统一只读标签，随机惩罚不得加入；结构化决策参数只是数据，不生成医学结论。任何真实病例文本/剂量/阈值/解释须 NAR/MED/版权审校，并另立内容接入包。
3. 三路持久化隔离：视频切片 `video-case-slice-auto`、职业主线 `career-slice-auto`、旧夜班原档；任何新测试/修复须验证不污染另两者、坏档不自动覆盖、等待复盘刷新不会重复结算。存档是结构性重放校验，不是防作弊服务或医学审校签名。
4. 旧资产/证据冻结：不覆盖 `evidence/v0.15/**`、更早证据、仍开放的真实音频 PR #3（`feat/audio-slice-01`）或 `D:/resident_ui_work` 的旧 UI 历史。QA/UI 的独立回归写到自有证据目录并报告提交/环境；正式扩内容/媒体/音频须新 ADR、新路径归属、主人/主智能体批准，不在本文件里默认为已授权。
