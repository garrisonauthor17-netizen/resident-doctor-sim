# 决策记录（Decision Log）

> 记录日期：2026-12-26（第 0 波；第 0.1 波追加 D-015；第 0.2 波追加 D-016；第 0.3 波追加 D-017；第 0.4 波追加 D-018；第 0.5 波追加 D-019；第 0.6 波追加 D-020，按主人 15:40 最终口径更新现行定位；第 0.8 波追加 D-021，承载主人 15:42 的难度配置要求；第 0.9 波追加 D-022，承载病例结束科普复盘与少量冷知识要求；第 0.10 波补记 D-023 的现行可读可跳过运行时并追加 D-024，承载职业主线可玩切片要求；第 0.11.0 波追加 D-026，将 UI Worker 后续交付的可选音频展示/事件契约并入主入口审阅基线，补记 D-025 的合并事实；第 0.12.0 波追加 D-027，承接 P1 双病例首急诊白班独立参考内核；第 0.13.0 波追加 D-028，审阅并接入美术首切片，保留只读/作者/合成边界）。状态分为：**主人决策**（来自项目主人/任务说明，不可由工作包擅改）、**已采纳**（已体现在代码，可由主智能体审阅后调整）、**待议**（尚未决定，不应假装已经完成）。修改已采纳决策时追加新条目并说明取代关系，不静默改写历史。

## 快速索引

| ID | 主题 | 类型 | 状态 |
| --- | --- | --- | --- |
| D-001 | 产品方向：原创虚构医院、新住院医师、黑色幽默+惊悚、PC 浏览器、非商业、多夜班、开放结局 | 主人决策 | 生效 |
| D-002 | 原创边界与第三方素材不得随意引入 | 主人决策 | 生效 |
| D-003 | 许可拆分：代码 MIT；原创内容/文档 CC BY-NC-SA 4.0 | 主人约束 + 架构落地 | 已采纳 |
| D-004 | 技术栈：TypeScript + React + Vite + Vitest + 原生 CSS | 架构决策 | 已采纳 |
| D-005 | 内容包纯数据、显式 schema、静态校验后编译 | 架构决策 | 已采纳 |
| D-006 | 规则引擎纯函数、不可变、无系统时钟（随机条款由 D-015 接管） | 架构决策 | 已采纳，部分由 D-015 补充 |
| D-007 | 多夜班状态分层与核心变量占位值 | 架构决策 | 已采纳 |
| D-008 | 三种结局声明 + 无命中自然开放停顿 + 确定性优先规则 | 架构决策 | 已采纳 |
| D-009 | 版本化全量存档、严格校验、不静默迁移、本地自动槽 | 架构决策 | 已采纳 |
| D-010 | 相对路径静态构建、同源离线壳、无外部运行时请求 | 架构决策 | 已采纳 |
| D-011 | 目录所有权隔离与共享文件协调 | 架构决策 | 已采纳 |
| D-012 | 医学信息审校与工程/叙事分离，台账为侧车、尚非发布门禁 | 主人决策 + 架构接缝 | 生效 / 待后续实现 |
| D-013 | 发布前基线检查与 CI | 架构决策 | 已采纳 |
| D-014 | 待议：存档迁移、编辑器形态、正式包编目、部署等（随机机制由 D-015 决定） | 待议 | 部分仍待议 |
| D-015 | 可复现随机病例池：显式种子 RNG、拍点编排、冷却/互斥/权重、来源与审校字段、可选兼容扩展 | 架构决策 | 已采纳（第 0.1 波） |
| D-016 | 多科室协作、会诊/转诊与真实向诊断模拟参考内核；临床结局与调度桥接待接 | 主人追加要求 → 架构决策 | 机制已落地；桥接/UI/正式内容未完成 |
| D-017 | 规培轮转基座：角色∩阶段∩岗位权限、带教与岗位级强制请示、病例池解锁和夜班绑定元数据 | 主人追加要求 → 架构决策 | 接口/参考实现已落地（第 0.3 波）；自动调度/UI/正式内容未完成 |
| D-018 | 医生工作站基座：通用国内医院工作流的信息架构、医嘱/检查/会诊有状态事务、异步回传与审核留痕、防呆/无障碍及桥接契约 | 主人追加要求 → 架构决策 | 独立契约/参考内核已落地（第 0.4 波）；UI/目录/桥接/存档未完成 |
| D-019 | 产品定位改为《规培医生》：多科室、多班次、多阶段的职业模拟；夜班降为班次类型之一；独立职业轨道内核与标题页静态预览落地 | 主人新增定位 → 架构决策 | 核心轨/目录已落地（第 0.5 波）；**现行主角/成长阶段与演示口径已由 D-020 取代**，统一主流程/主存档接线未完成 |
| D-020 | 最终定位修订：主角规培最后一周、即将转正；白夜同等重要、多科室轮换且急诊为主轴；仅初期规培受监督（前史/对照），当前末期在授权内承担一线工作；v0.7 契约/演示/UI/文档同步 | 主人最终口径 → 架构决策 | 契约/校验/演示/预览已更新并测试；v0.10 另有独立职业切片可玩入口与独立档（D-024）；正式内容、转正后阶段、统一主流程/主存档未完成 |
| D-021 | 整体难度可配置：五档旧数值兼容，新增 standard/hard/expert 作者标签、池筛选与独立倍率；只调度与标注，不随机惩罚、不定医学难度 | 主人追加要求 → 架构决策 | v0.8 最小实现、演示标签与测试已落地；正式分层标准、正式 UI 展示与编辑器表单待后续 |
| D-022 | 病例结束后的科普复盘：可选少量冷知识，通俗解释疾病/治疗理由/误区/何时求助；新病例须供稿，旧包与旧档兼容；审校状态显式呈现 | 主人追加要求 → 架构决策 | v0.9 初版强制待读历史已由 D-023 放宽；内容/审校元数据仍沿用，正式内容、编辑器、医学审校与统一门禁待后续 |
| D-023 | 运行时补记：旧夜班科普改为结算后默认展示、可读可跳过；邀请队列不冻结状态机，保留审计计数并兼容 v0.9 强制待读旧档 | 架构决策（补记磁盘已有实现） | 已落盘并有测试；不适用于 v0.10 独立职业切片；未改正式内容或宣称完成真实浏览器全量 E2E |
| D-024 | 职业主线可玩垂直切片：16 个合成班次、三项长期状态、确定性选择/复盘、白夜等量、跨班存档、旧夜班入口并存 | 主人追加要求 → 架构决策 | v0.10 已实现并验证；全合成占位，不接正式临床/难度/来源/科普/RNG/正式结局，不合并两套主状态 |
| D-025 | 接入 UI 首切片 PR #1：保留纯核心与展示组件边界，由集成视图适配真实引擎事件；复盘首提示只记一次且非模态，可跳过/收起、可关档重开，不改结算与时钟；记录首切片正式内容闸门 | 主人转交 UI 交付 → 架构决策 | v0.10.1 已接入主入口并验证 217 项；合并事实与 PR 最终头由 D-026 补记；正式/待审内容未接入 |
| D-026 | 并入 PR #1 最终头的可选音频展示/事件契约：`audio` 显式注入、默认静音、仅手势启停、场景映射与降级预览；B 案、合成范围与核心不变；正式入口不传音频绑定，真实音频引擎/素材/偏好持久化未接入 | 主人转交 UI 后续提交 → 架构审阅决策 | v0.11.0 已合入 `main`；18 文件 236 项全量回归、49 项 UI 切片单测与整合冒烟通过；真实音频留待独立审阅集成 |
| D-027 | P1 双病例首急诊白班参考内核：`src/emergency/**` 独立确定性契约/校验/状态机与复盘呈现记忆；不接主入口/存档/音频 | 架构决策（承接主人急诊主轴与可配置难度探索） | v0.12.0 已落盘并验证；只限内存参考内核，不是正式病例/内容发布或主入口玩法 |
| D-028 | 首切片美术系统整合：审阅合入 PR #2，保留作者原包与证据；正式标题用无字标底图 + 真实 DOM；职业切片只读 `day/night/review` 局部主题；B 案/引擎/存档/P1/音频边界不变 | 主人转交美术交付 → 架构审阅决策 | v0.13.0 已整合并验证；AI 辅助插画待项目方人工终审，非正式病例/演出/无障碍认证 |

---

## D-001 产品方向基线【主人决策 · 生效】

**决定**

- 原创非商业 PC 文字决策游戏《夜班未结束》（工作标题 `night-shift-unfinished`）。
- 主角为**虚构医院的新入职住院医师**；气质为黑色幽默与夜班突发危重病人带来的惊悚。
- PC 浏览器优先、非商业；多夜班长流程，**绝不局限一个夜班**；可以开放/无单一固定结局。
- 不使用人类医学顾问；由专门的医学信息审核 Worker 提供资料与把关。

**理由/影响**

- 方向直接来自项目主人，是产品与内容工作的上位约束。技术、界面和内容都不得把游戏缩成单夜班 demo、单一线性结局或商业发行产品。
- 占位包里的两段夜班和“体征”等文字只验证机制，不重新定义产品方向。

## D-002 原创边界与素材纪律【主人决策 · 生效】

**决定**

- 禁止复制《扎啤医院》及任何既有作品的角色、病例、文本、素材；不把真实医院、真实患者、真人病历写进游戏。
- 第三方剧情、图片、音频、字体、图标、代码片段默认不引入；确需引入必须有清晰许可、来源与作者记录，并经素材审阅。

**理由/影响**

- 原创 IP 是非商业项目成立的前提。许可不清或“仅学习/个人使用”的素材不能因为项目非商业就放宽。
- 本波未加任何外部美术/音频/字体；`scripts/generate-icons.mjs` 生成原创几何占位图标，字体栈仅使用本机可用字体。后续引入资产需在 [ownership.md](./ownership.md) 边界内登记并接受审阅。

## D-003 许可拆分【主人约束 + 架构落地 · 已采纳】

**决定**

- 代码（`src/`、`tests/`、`scripts/`、构建/工具配置与可执行 CI 配置）使用 **MIT**，全文见 [LICENSE](../LICENSE)。
- 原创剧情、世界观、文档、原创美术/音频及后续原创内容包使用 **CC BY-NC-SA 4.0**，官方法律文本见 [LICENSE-CONTENT](../LICENSE-CONTENT)；官方摘要 <https://creativecommons.org/licenses/by-nc-sa/4.0/>。文档中的代码片段与配置示例按 MIT。
- 第三方 npm 依赖保留各自许可；不因项目分许可而改变依赖条款。

**理由/影响**

- MIT 便于代码被审阅、复用与贡献；内容采用非商业+相同方式共享，表达项目非商业定位并防止原始内容被商业闭源挪用。
- 分许可需要每个文件可辨归属；含糊的新文件默认由架构确认范围。项目主人未来可以改许可策略，但必须显式决定并更新此日志，单个工作包不得改 `LICENSE*`。

## D-004 技术栈与版本基线【架构决策 · 已采纳】

**决定**

- TypeScript 5.9.3（`strict` + 未检查索引/未使用检查/`verbatimModuleSyntax`）+ React 19.2.0 + Vite 7.2.2 + Vitest 4.0.13；样式用原生 CSS；要求 Node `>=22.12.0`。
- 当前不引入后端、数据库、状态管理框架、路由、CSS 框架、桌面壳或远程运行时依赖。

**理由/影响**

- 文字决策游戏的复杂度主要在数据与状态转换，纯 TS 判别联合和严格编译器比 UI 框架更能防止内容和存档错配。
- React 足够承载 HUD、线索与演出组件；Vite 提供快启动、相对基址静态构建与测试同栈。
- 依赖版本固定并提交 `package-lock.json`，CI 用 `npm ci`。新增依赖须经架构审阅并只由架构更新 `package.json`/锁文件，避免并行工作包互相覆盖。

## D-005 内容包采用纯数据契约与边界校验【架构决策 · 已采纳】

**决定**

- 一个 `ContentPack`（`schemaVersion: 1`）包含元数据、变量/关系/线索声明、夜班/节点/选项、结局声明与可选初始覆盖；全部可 JSON 序列化。
- 条件/效果是封闭的判别联合，不使用 `eval`、`Function` 或可执行字符串；运行时只读编译后的 `CompiledContentPack`。
- `validateContentPack` 收集所有 `error`/`warning`（`code`、`path`、`message`）；任何 error 使 `compileContentPack` 抛 `ContentPackValidationError`，不把坏引用带入运行态。warning（例如未声明任何结局）不阻断编译。
- 正式内容后续以静态 JSON 包置于 `content/packs/`，不运行时从网络加载、不动态执行内容代码。

**理由/影响**

- 内容工作者与引擎解耦；同一数据可被引擎、编辑器、审校工具、测试共用。
- 约束：新条件/效果/结局语义必须改 schema + 验证器 + 引擎 + 测试，不能绕过去在 UI 特判。空结局合法说明开放停顿是一等形态，不强迫每个包写 `final`。

## D-006 规则引擎纯函数、不可变、无系统时钟【架构决策 · 已采纳；随机条款由 D-015 补充】

**决定**

- `createRun`、`applyChoice`、`continueFromOpenEnding`、`getChoiceAvailability`、`getCurrentNode` 等为核心 API；规则不访问 React、DOM、持久化、环境变量或网络。
- 每次转换基于入参克隆出新状态，不修改入参；规则错误用带 `code` 的 `GameRuleError`；组合校验/存档问题使用列表返回而非抛一半。
- 第 0 波（v0.1）不使用随机数与系统时钟。需要“长期/重复”用 `nightsCompleted`、`loops`、线索与变量表达。**D-015 起**允许可复现的随机病例池：只能用存档内显式 `rng` 状态，仍不使用系统时钟，不调用 `Math.random()`。

**理由/影响**

- 可确定性回放测试；UI 只在转换成功后提交新状态，错误不污染进度；D-015 之后新增随机事件也必须消费并写回存档内的显式 RNG 状态（或另立 ADR 说明新方案），不能直接 `Math.random()` 导致读档漂移。
- 数值型变量/关系写入统一按定义边界 clamp，避免插件/剧情写出 101% 恐惧或负疲劳。

## D-007 多夜班状态分层与核心变量【架构决策 · 已采纳】

**决定**

- `GameState` 明确分为跨夜 `persistent`（全部变量、关系、线索、已完成夜数、循环数；D-015 另加可选的事实、RNG 状态与病例历史）与仅当前夜的 `night`（当前节点、本夜轨迹、本夜决策数；使用拍点时另加 `schedule`），另存结局历史与最近一次结算记录。
- 保留核心变量 `reputation`（声誉）、`fear`（恐惧）、`fatigue`（疲劳），当前占位初值 50/0/0、边界 `[0,100]`；允许内容包覆盖初值并添加 number/boolean/string 自定义变量；关系为有界数值，线索有 `open/confirmed/dismissed` 与发现/更新夜序、备注。
- 夜班切换、循环与开放续夜保留 `persistent`；仅重新开局重置。`night` 在非进行中阶段为 `null`。

**理由/影响**

- “交班不等于结束”直接映射到数据结构，而不是靠 UI 变量临时拼接。正式内容可替换初值与增减量，不需要改引擎字段。
- 线索状态与数值同样跨夜；备注随时间演进可用于长期线索。`visitedNodeIds`/`decisionsMade` 不是跨夜统计，需长期统计时另加明确字段或变量。

## D-008 开放结局与优先级规则【架构决策 · 已采纳】

**决定**

- 声明式结局有三类：`final`（收束）、`open`（开放停顿）、`cycle`（自动循环）。另有“没有结局命中且无下一夜”的自然开放停顿，不伪造结局记录。
- 结局匹配在选项效果后计算，受 `nightId`、`maxOccurrences`、`conditions` 约束；按 `priority` 降序、并列按声明顺序取第一个为 `chosen`，但 `matchedEndingIds` 保留全部匹配者。只有 `chosen` 的 `effects` 生效并写入 `endingHistory`。
- `open` 停在 `open-ended` 并把解析出的下一夜放入 `pendingNextNightId`，只有 `continueFromOpenEnding` 才主动继续；`cycle` 直接自动开始 `nextNightId`，可借 `maxOccurrences`/条件让位；`final` 进入 `concluded` 且无待续。自然结束按夜班 `nextNightId` → 包 `defaultNextNightId` → `null` 解析。
- 每次结算 `nightsCompleted++`；仅选中 `cycle` 时 `loops++`；`nightNumber` 为累计完成口径加一。`order` 只用于作者元数据，不负责路由。

**理由/影响**

- 同时满足多个结局时结果可预测，调试可见被覆盖的候选；开放停顿不会在玩家不知情时被强制推进；循环有显式次数上限工具防止写死无限。
- 当前没有独立结局类型之外的“必须收束”要求；未来若要新增形态（如解锁后继续但不算循环），须改类型/引擎/存档/UI 并保持旧语义。

## D-009 存档严格、版本化、不做隐式迁移【架构决策 · 已采纳】

**决定**

- 使用版本化 `SaveEnvelope`（format、schemaVersion、savedAt、packId、packVersion、完整 `GameState`），当前仅支持 schemaVersion 1。
- `parseSave` 把原始字符串当不可信输入：校验 JSON、封套、绑定内容包 id/version、完整状态类型/范围/引用/阶段一致性；返回 `ok:false` 与全部问题，不自动迁移、不自动修复、不静默降到默认值。
- 浏览器端使用 `SaveStore` 接口与 `localStorage` 适配器，键有命名空间；当前 UI 只有 `autosave` 单槽，成功选择/继续后即写，新开局首次选择后落盘；存储不可用时内存继续并提示。
- 错误存档在标题页展示原因，不覆盖；本波不提供导出/导入 UI。

**理由/影响**

- 封闭游戏的核心价值是跨夜选择的可信延续；静默修补存档会掩盖内容包不兼容或篡改。明确拒绝并告知比丢进度更安全。
- 单槽是最小可用策略；多槽、手动存档、导入导出、迁移属于后续工作包。任何存档结构或正式包不兼容变更必须升版本并补迁移/拒绝测试；旧内容包版本不自动等同于新版本。

## D-010 静态构建、离线壳与运行期零外链【架构决策 · 已采纳】

**决定**

- Vite `base: './'`、HTML 相对资源；构建产物应能在子路径静态托管。开发/预览只监听 `127.0.0.1`。
- 生产构建期生成 `sw.js`：仅缓存同源 GET 静态壳，导航回退 `index.html`，hash 变更缓存名并清理同前缀旧缓存；仅在生产注册，开发不缓存热更新。
- 运行时不加载外部脚本、样式、字体、图片或 API；React 生产包内部的错误文档/ XML 命名空间字符串常量在 `verify:dist` 中作为已登记惰性例外，不等于网络调用。
- 不使用 `dangerouslySetInnerHTML` 渲染内容；后续富文本必须经清洗方案决策。

**理由/影响**

- 满足 PC 浏览器、静态发布和离线方向；同源内容也减少供应链与隐私暴露。
- 离线只保证“已加载的静态壳”的缓存实现，不等于首次无网可打开；真实浏览器断网/更新验收是后续 QA 门禁。没有部署到 GitHub Pages，仓库公开不等于站点已上线。

## D-011 所有权隔离与并行协作【架构决策 · 已采纳】

**决定**

- 按工作包拆分目录所有权：引擎不再顺带改 UI，UI 不改引擎，叙事只写内容与叙事文档，医学审校写审校资料/台账，编辑器写自身工具/草稿目录，QA 写测试与发布文档/工作流。
- `package.json`、`package-lock.json`、Vite/Vitest/TS 配置、`src/content/schema.ts` 等公共契约及公共出口由架构工作包统一维护；需要改动走协调/提案，避免并行写同一文件。
- 正式内容与架构集成分离：叙事在 `content/packs/` 写包；将哪个正式包接入玩家 UI 的目录映射由架构完成。细节以 [ownership.md](./ownership.md) 和 [task-board.md](./task-board.md) 为准。

**理由/影响**

- 多个 Worker 并行时最昂贵的不是写代码而是合并冲突和规则漂移。所有权先于任务分配；跨范围需求通过主智能体或架构变更请求，而不是顺手修改。
- 所有权约定的基线文件由架构在本波建立；后续变更所有权同样要更新文档并通知主智能体。

## D-012 医学审校边界与集成接缝【主人决策 + 架构接缝 · 生效 / 待后续实现】

**决定**

- 项目不用人类医学顾问；由专门医学信息审核 Worker 提供资料与把关。第 0 波不写正式医学结论或病例，开发者/叙事/界面均不自行背书。
- 架构上审校与规则引擎解耦：审校资料、来源、风险标签与逐条意见放 `docs/medical/`、`content/reviews/` 等侧车；医学审校不直接改源码或正式剧情，叙事/架构据意见合入。审校元数据不写入存档、不参与引擎运行。
- 后续在正式医学相关文本进入可发布包前，建立声明覆盖与阻断项检查的发布门禁；当前仅有约定，**没有**该自动门禁，也没有已完成的正式审校。

**理由/影响**

- 把“故事里角色说了什么”与“项目声称什么是医学事实”分开，避免占位数值/惊悚演出被误当医疗建议。来源与审校记录可审计，元数据不污染玩家体验与存档兼容。
- 具体资料标准、引用格式、风险分级由医学审校工作包及主智能体决定；架构不代替审校做医学判断。

## D-013 基线检查与持续集成【架构决策 · 已采纳】

**决定**

- `npm run check = typecheck → test → build → verify:dist` 作为本地与计划中的 CI 统一门禁；CI 模板约定在 `main` push、向 `main` 的 PR 与手动触发时用 Ubuntu + Node 22 执行 `npm ci` 后跑 `check`，权限仅 `contents: read`。
- 第 0 波推送时所用 OAuth 凭据缺少 `workflow` 权限，GitHub 拒绝推送 `.github/workflows/ci.yml`。因此模板暂存 `docs/ci-workflow.template.yml`，GitHub Actions 尚未激活；不绕过权限，也不宣称远端 CI 已通过。待仓库所有者/主智能体授权具备 `workflow` 权限的接入方式后，由 QA 在 `.github/workflows/ci.yml` 启用并记录实际运行结果。
- 新功能必须带测试；发布相关配置只由指定所有权工作包改。GitHub Pages 部署工作流尚不在第 0 波启用/验证。

**理由/影响**

- 让“能跑”可复现而不只是口头声明；静态产物检查挡住缺少预缓存、外链或非相对路径。CI 结果需在推送后由远端实际运行确认，不凭工作流文件存在就宣称远端已通过。

## D-014 待议事项【尚未决定】

以下问题尚无主人或架构最终决定，不在第 0 波假装完成：

1. **存档迁移策略**：首次不兼容变更由哪个版本起需要迁移器、是否保留只读旧档案、迁移失败如何提示。
2. **编辑器形态**：独立本地浏览器编辑器、CLI + 文本源，或两者并行；是否需要可视化节点图/医学审校标记视图。第 0 波仅约定工具所有权与草案目录。
3. **正式内容包接入方式**：多包选择、按章节/夜班拆分源文件后合并、资源引用路径与懒加载粒度。
4. **随机事件机制**：（已由 D-015 决定，见下）采用显式可复现种子的病例池；更复杂的随机事件/多算法迁移仍待具体需求再议。
5. **多槽位/导入导出/跨设备**：是否在离线范围内做导出文件，云端存档仍属非目标，若改变需新 ADR。
6. **部署上线**：GitHub Pages 或其它静态托管、域名、发布节奏与谁批准上线；本波只保证可构建静态产物与待授权的 CI 模板。
7. **惊悚呈现的强度分级与默认音频**：属于 UI/内容/主人决策，须尊重可访问性与原创素材许可。
8. **正式医学审校台账格式与自动覆盖门禁**：由医学审校、叙事、QA 与架构共同细化，先确定需要哪些字段再考虑存档/内容 schema 是否扩展。

---

## D-015 可复现随机病例池与夜班拍点【架构决策 · 已采纳（第 0.1 波）】

**日期/背景**：2026-12-26。主智能体要求在第 0 波底座的夜班流程中真正接入随机病例池（不是只定义未使用的类型）：每夜从病例库抽取 2–4 例，带随机变体、冷却、互斥、权重与来源/审校字段，并保证可恢复、可测试；不写正式剧情或医学结论。本决策取代 D-006 中“永不使用随机”的绝对限制，并决定 D-014 第 4 项的核心方案。

**决定**：

1. **抽取结构**：`NightDefinition.beats?` 为有序拍点数组，支持 `scripted` 固定主线/交接分支与 `case-pool` 病例池。病例池按 `phase` 与过滤条件抽取，整夜首次进入任一池时抽定 2–4 例总目标，同夜多个池的配额共同满足该目标；无候选可按 `fallbackNodeId` 走固定兜底并结束本池，否则跳过本池。旧式无 `beats` 夜班完全不变。
2. **病例库与变体**：`ContentPack.cases?` 为可复用 `CaseDefinition[]`；每例有标签、严重度、稀有度、难度、基础权重、冷却夜数、互斥、事实/通用条件、审校状态和多个带条件/权重的变体子图。引擎抽取的是数据，不在代码中写死病例。
3. **确定性随机**：`src/engine/rng.ts` 用 `mulberry32-v1`，`createRun` 接受显式 `seed`（uint32），否则 `scheduler.defaultSeed`，再否则 `DEFAULT_RUN_SEED = 0x4e53484f`。RNG 状态、累计抽取次数、病例历史、事实表和夜间拍点/队列全部进存档；刷新/读档不重掷，同种子+同选择序列可重放。不得以 `Math.random()`/时间做运行时随机源。
4. **调度约束**：默认只抽 `approved`（`allowedReviewStatuses` 仅作显式开发/测试解锁）；同夜不重复、`cooldownNights` 按 `lastNightNumber` 控制回队；`excludes` 对称互斥；权重=基础权重×严重度/稀有度/难度倍率；示例池共 6 个原创占位病例，支持循环/开放/收束流程。首个可玩的池接入使用 `src/content/demoPoolPack.ts` 与 UI 的种子输入/自动读档入口（标题页固定加载该占位包，不提供包切换），demo 内容全为占位，不接入正式内容。
5. **来源与审校**：`CaseDefinition.source` 必填（`original|licensed|public-domain`、非空署名与许可、可审计参考），第三方/公版必须给 `reference`；`reviewStatus` 只是运行时技术筛选标签，不取代医学审校。demo 用 `placeholder` 并仅在自己的调度配置中放开；正式默认只抽 `approved`。来源/审校状态不进入玩家存档、不触发网络。
6. **兼容策略**：`schemaVersion`/存档版本仍为 `1`；新顶层/病例/调度/夜班/运行字段均可选。旧包编译、旧存档形状与旧行为保持；只有使用病例、调度配置或 `beats` 的包要求存档带 `rng`/`caseHistory`/`facts` 与夜间 `schedule`。存档严格校验新状态，不修复篡改的队列、计数、RNG 或历史；不实现旧档迁移器/多槽。
7. **文件与职责**：随机/调度/存档契约由 ARCH 与 ENG 落盘（`src/content/schema.ts`、`validate.ts`、`demoPoolPack.ts`、`src/domain/state.ts`、`src/engine/rng.ts`、`engine.ts`、`src/persistence/save.ts`、`src/ui/App.tsx` 等）；正式病历库归 NAR 的 `content/cases/<case-id>/case.json`，夜班与池编排归 `content/packs/**`，草稿归 EDITOR，审校台账归 MED，来源/状态不得由 EDITOR 或 MED 越权改；详见 `ownership.md`。

**理由**：

- 长流程需要可重复遭遇又不失变化；显式种子+RNG 入档使确定性回放、测试、QA 复现缺陷与未来每日种子等扩展可行，且不引入后端或安全级随机需求。
- 将准入、冷却、互斥、权重做成数据而非散落 UI 特判，NAR/MED/EDITOR 可在不改引擎的前提下扩展病例；旧包不变降低兼容风险。
- 来源声明与审校标签先明确边界，避免“能抽取”被误解成“医学已审核”，为后续 MED 台账/门禁提供稳定定位键。

**影响/迁移**：旧 demo 包、旧存档及原 `schemaVersion: 1` 数据无需迁移；使用新特性的包必须由新引擎/存档校验器读写，不兼容旧版本运行时（缺字段会被拒绝）。新增测试在 `tests/case-scheduler.test.ts` 覆盖种子、可重放、配额/冷却/互斥/变体/回退、队列中途存档、坏档与兼容性。未决定/未实现：正式病例库装配器、审校自动门禁、真实内容、其他随机算法或 RNG 版本迁移、多槽导出。

**取代/关联**：补充 D-005/D-006/D-007/D-009/D-012；决定 D-014 第 4 项；架构细节见 [architecture.md](./architecture.md) 第 4.6–4.8、5、7 节。

---

## D-016 多科室协作与真实向诊断模拟基座【主人追加要求 → 架构决策 · 机制参考内核已落地，桥接/UI/正式内容未完成】

**日期/背景**：2026-12-26。主人追加：新人主角需同时接触多个科室的患者；模拟医疗与诊断系统要“真实”，参考 iOS 游戏《生命》的流程方向，并要求科室/会诊/转诊与诊断状态机、UI、病例库、医学审校可分别并行。当前阶段仍不写正式剧情/医学结论，也不得复制任何既有作品的角色、病例、文本、数值、界面或素材。

**决定**：

1. **方向而非照搬**：只借鉴“多科室协作 + 连续、证据驱动的临床决策”这一通用方向；《生命》或其内容不进入仓库、不写进内容包。真实向以过程可信、信息可追踪、可由 MED 审校为工程目标，不以本波占位数值宣称医学真实。
2. **四维分离的数据模型**：患者负责科室 `ownerDepartmentId`、所在科室 `locationDepartmentId`、疑似科室 `suspectedDepartmentIds[]`、跨科标签 `crossDepartmentTags[]` 独立；主角轮转位置单独放 `rotation`。科室、角色权限、体征、场景计划（`emergency-first-contact | rotation`）、会诊服务与病例全部是 `ClinicalCatalog` 纯 JSON 配置；不硬编码科室列表、单科室单患者或夜班数。同夜允许多个并发遭遇，轮转只动主角、不搬患者。
3. **权限机制**：主角角色只有白名单动作；条件型 `mandatoryEscalations` 约束动作，命中时须有指定会诊的已响应记录且响应 `grantsActionKinds` 包含该动作；会诊响应只能解除升级，不得授予角色缺失的基础权限。哪些动作需请示由审校内容决定。
4. **诊断闭环是时间+证据状态机，不是“出题选病名”**：病例配置主诉、病史/查体项、检查（执行耗时、报告延迟、可复检、每次尝试的结果）、结果状态与 `audit`、整数证据权重、假设阈值、临时处置、按遭遇开始时间的演变规则、会诊意见/授权、转诊目标/接收条件/决定延迟、结局 id。证据分是作者机制分，不是概率/似然比；假阴性/不确定是确定性结果编排，内核不掷骰、不自动宣布病名或治愈。
5. **共享模拟时钟 + 纯函数内核**：`ClinicalRunState.clockMinute` 为非负整数模拟分钟，不读系统时间；每个动作校验→克隆→返回新 state，失败抛 `ClinicalTransitionError(code)` 不半提交。到点事件顺序固定：医嘱释放→会诊响应→转诊接受/拒绝（按当时患者状态），随后演变规则在窗口内按守卫触发/过期，同刻迭代至稳定；具体实现见 architecture §16.2。只有显式动作或 `advanceClinicalTime` 推进时钟，后续夜班桥接也必须走这一入口；存档保留时钟和所有 pending 记录。
6. **边界与依赖**：`src/domain/clinical.ts`、`src/content/clinicalSchema.ts` 为纯数据契约，`src/content/clinicalValidate.ts` 只做静态结构/引用/可满足性校验，`src/clinical/kernel.ts` 为不依赖 React/存储/引擎的参考内核；`compile.ts`/`engine.ts`/`save.ts` 只在 `clinical?` 存在时编译/初始化/保留/严格校验。`ClinicalRunState` 随主存档一起原子保存，不独立槽位。
7. **兼容策略**：`clinical?`、`CaseDefinition.clinicalCaseId?` 均可选，`schemaVersion`/存档版本维持 `1`；无临床目录的旧包/旧档形状与行为不变。含 `clinical` 的包要求 `state.clinical`，无该目录却有运行态的错误档被拒；不实现迁移器。`clinicalCaseId` 目前只校验引用并存来源键，不自动触发临床遭遇。
8. **明确未做/待并行**：本波只交契约、占位夹具、参考内核（13 个临床测试）与持久化接入；**没有**把临床动作/结局接入 UI、随机池抽取自动开遭遇、病程时间与夜班拍点自动推进、临床结局写回声誉/事实/线索/叙事开放结局、跨夜归档/重置策略、床位排班、概率诊断或真实病例。桥接契约见 architecture §16.3，任务板拆为 CLIN/ENG/UI/EDITOR/NAR/MED/QA 各自验收。现有测试只证明机制与坏档拒绝，不证明临床正确性或真实感充分。

**理由**：

- 把“患者归属/位置/嫌疑/医生位置”拆开后，“急诊首诊—跨科会诊—转诊收治—主角轮转”无需为每种组合写死流程；新科室和新夜班只加配置。
- 信息延迟、证据渐进、协作等待、病情演变与复核接收条件都是可以用时间线/状态断言验证的机制，比在 UI 里写阈值或直接弹诊断结论更可维护，也给医学审校稳定的定位点。
- 不把未接通的桥接包装成已完成功能；先冻结纯数据与参考时间语义，可让临床内核、UI 原型、病例库/编辑器与医学审校在清晰所有权下并行。

**影响/迁移**：新文件见 `ownership.md` v0.3；所有目录/病例/规则仍为占位，不是临床建议。自动测试与命令见 README。后续若要引入随机诊断概率、离线现实时钟、跨夜自动重置、新的临床动作/事件类型或叙事桥接字段，必须先补 ADR 并同步内容/存档校验与测试；正式启用审校门禁归 MED/ARCH 后续决定。

**取代/关联**：不推翻 D-007/D-009/D-012/D-015，补充其长期状态/存档/审校/随机机制；下游工作包见 [task-board.md](./task-board.md) `CLIN-*`、`ENG-202`、`UI-201`、`EDITOR-201`、`NAR-201`、`MED-201`、`QA-201`；详细设计见 [architecture.md](./architecture.md) §14–§16。

---

## D-017 规培轮转、岗位权限交集与夜班病例解锁基座【主人追加要求 → 架构决策 · 接口与参考实现已落地，调度/UI/正式内容未完成】

**日期/背景**：2026-12-26。主人追加：新人主角需要在夜班中接触多科室病人，但必须明确其权限边界，并支持轮转、带教请示、病例池解锁与跨夜绑定；要求将科室/会诊/诊断状态机、UI、病例库、医学审校分给不同 Worker。本轮仍只写架构、接口与占位机制，不写正式规培制度或医学结论。

**决定**：

1. **培训层叠加在临床协作层之上，不另起引擎**：`ClinicalCatalog.training?` 为可选培训目录；`rotation` 场景计划可绑定 `trainingPlanId`。急诊首诊与跨科协作仍是主角接触多科室患者的主要机制；轮转只改变当前岗位上下文，不搬动既有患者，不改变 §16.2 的共享时钟与到期顺序。
2. **三层权限只收紧、不放宽**：`ClinicalPermissionDecision` 依次检查主角角色、培训阶段、当前轮转岗位白名单。会诊响应仅可解除已适用的全局或岗位级强制会诊；缺失的基础动作权限永远不会被会诊响应补足。动作函数调用同一判定，不能绕过 UI 越权。
3. **强制请示是当前岗位的数据规则**：`ClinicalTrainingEscalationRuleDefinition` 继承既有会诊规则并增加 `supervisorId`；未满足时返回 `mandatory-escalation-required`、`unmetRuleIds`、`requiredConsultServiceIds` 与 `requiredSupervisorIds`，由 `requestConsultation`/`advanceClinicalTime` 走既有等待与到点响应。带教目前是责任与叙事路由标识，没有独立排班或自动通知。
4. **状态只保留一个真源，存档一起走**：`ClinicalRunState.training` 保存 `planId/rotationIndex/currentRotationId/visitedRotationIds`，与场景 `rotation` 由 `advanceClinicalRotation` 同步更新。`validateClinicalRunState` 要求绑定计划的运行态带同步的 `training`，拒绝缺失、多余、错版本和不同步坏档；无培训计划旧形状不变，`schemaVersion`/存档版本保持 `1`。
5. **夜班与病例池只读接口先行**：当前岗位声明 `unlockedCasePoolIds`（引用已声明培训池，池引用已声明临床病例），`getUnlockedTrainingCasePoolIds` / `getUnlockedClinicalCaseIds` 为无副作用查询；`nightAssignments` 只在校验期核对叙事夜班/培训计划，并可由 `getTrainingNightAssignmentsForNight` 读取，**不会**自动换计划或自动解锁/抽取。`contentTags` 目前仅元数据。
6. **静态可满足性是保守包级门槛**：阶段/岗位动作不得超出角色/阶段上界；规则动作必须在岗位白名单内、责任带教必须在岗位名单中、要求服务必须有可用时段且包内每个临床病例都有授予相应动作的响应，否则拒绝编译。它是技术一致性，不是临床正确性或真实规培政策。
7. **明确未做**：培训/临床 UI、正式病例与带教文本、由夜班/表现自动升阶或换岗、叙事 `beats`/随机池自动拉起临床遭遇并引用培训池、临床结局/时间/岗位结果写回长线变量或结局、编辑器、发布审校门禁。留给 `CLIN-TRAIN-*`、`ENG-202`、`UI-201`、`EDITOR-201`、`NAR-201`、`MED-201`、`QA-201` 后续工作包；桥接需遵守 D-016 第 5/8 条与 architecture §16.3、§17。

**理由**：把角色/培训阶段/岗位分开配置，才能让“同一位新人在观察、跟班、专科轮转时能做不同的事”由数据表达，避免为每夜或每科写特判；权限取交集且静态/运行时双重检查，比“会诊即解锁任意动作”更可控、更可测试；把跨夜状态放进已有严格存档，保证读档不能把新人改成高权限。

**影响/迁移**：`training`、`ClinicalRunState.training`、`trainingPlanId` 均为可选扩展；已有无培训内容与存档不受影响。新文件 `src/content/trainingSchema.ts`、`src/domain/training.ts`、`src/clinical/training.ts` 与 `tests/training.test.ts`，扩展 `kernel.ts`、`validateState.ts`、`clinicalValidate.ts`、`clinicalSchema.ts`、`domain/clinical.ts`、`index.ts` 与夹具；无依赖/构建/内容版本升级。`npm run check` 7 个测试文件、81 测试通过，构建与 `verify:dist` 通过；UI 与自动调度尚无接入，不得对外宣称已实现。

**取代/关联**：补充 D-016 与 D-007/D-009/D-011/D-012，不推翻 D-015 随机/来源规则，不改写历史。详细设计见 [architecture.md](./architecture.md) §17，权限分派与验收见 [task-board.md](./task-board.md) §7 与 [ownership.md](./ownership.md)。

---

## D-018 医生工作站：通用医院流程、有状态事务与异步工作流基座【主人追加要求 → 架构决策 · 独立参考内核已落地，UI/目录/桥接/持久化未完成】

**日期/背景**：2026-12-26，主人追加界面/流程要求：PC 浏览器端可按国内医院真实的医疗程序组织，例如开药、安排检查，参照医生电脑上的工作程序。要求纳入架构/任务板/所有权，不复制厂商专有界面、商标或真实患者数据；当前先落接口/文档/最小类型与测试。

**决定**：
1. **原创合成、只借通用流程**：工作台采用“患者列表 → 病历/体征 → 诊断假设/证据 → 医嘱/处方 → 检验/影像 → 会诊/转诊/收治 → 回传/待办/危急值 → 确认/处置”的通用信息层级，沿用本项目原创深色夜班视觉；不仿制任何厂商的专有布局、logo、图标、配色、文案或真实医嘱套餐，不接入真实 HIS/LIS/PACS/RIS/医保/处方/电子签名；测试与演示只用合成患者和占位目录，界面持续标注模拟数据。医学内容全由 NAR/EDITOR 起草、MED 审校，不在工程层编造。
2. **独立工作台事务层**：`src/domain/workstation.ts`、`src/content/workstationSchema.ts`、`src/workstation/kernel.ts` 定义目录 + 状态机。医嘱、非药物医嘱、检验、影像、会诊、转诊、入院、处置均为目录引用的判别载荷；生命周期 DRAFT/RETURNED → PENDING_REVIEW → PENDING_EXECUTION → ACTIVE（长期）或 PENDING_RESULT → RESULTED → COMPLETED，未完结且允许时 CANCELLED。真实内容与时间盒不在代码硬编码。
3. **权限、审核与签名是模拟流程**：`WorkstationActor` 为 clinician/supervisor/service/system 粗粒度角色，非身份认证；可信桥接从培训/权限层构造 actor，UI 不自报 supervisor。目录可要求上级审核，权限层可追加但不能绕过目录阻止项；提交者不能自审；被退回可保留修订史重提；已提交修改走带理由取消/停用 + 新草稿 `replacesTransactionId` 软引用，完成/有回传者不可取消。`WorkstationSignature` 只是流程归属记录，不具真实电子签名效力；目录级声明表尚未实现，参考内核暂用默认 `'submission'`。
4. **安全提醒数据驱动**：过敏/相互作用等由审校规则及 `WorkstationMedicationContext` 评估；`blocking` 不可覆盖，`warning` 必须逐条确认并填写理由且进入审计；备注是展示文本，不参与规则。参考内核检查流程约束，不判断规则医学正确性。
5. **纯显式时钟、异步回传不自动完成**：不读系统时钟、不使用真实定时器或 `Math.random()`；`advanceWorkstationTime` 按分钟推进且不可回拨，同分钟按执行→长期停止→回传的固定顺序及事务序号级联。到执行时刻才排结果；到回传时刻只是 `RESULTED`，须由有权限的临床角色在匹配时钟显式 `acknowledgeWorkstationResult` 才完成；`resultRef` 只引用临床结果，不存数值/意见正文。危急/恶化提醒仅 system/service 适配器可发起并置顶，确认仅代表知悉。
6. **与既有系统解耦、桥接约定**：本波 `WorkstationCatalog` 独立于 `ContentPack`，`WorkstationState` 独立于 `GameState`/`SaveEnvelope`，内核不导入临床/叙事/持久化/UI。§18.5 约定未来由受控桥接统一逻辑时钟、从已激活的随机池遭遇建立 `encounterId`、映射执行/回传/会诊/转诊等到临床动作（以事务+回传引用幂等）、把未完结医嘱/回传/提醒跨夜保留，并经严格版本化快照与命令序列重放。桥接/自动调度/结局回写/UI 持久化尚未实现，不能宣称已具备。
7. **UI 验收与防呆**：桌面浏览器优先；患者列表/上下文/工作区/待办托盘分层；状态以文字+形状+颜色共同表达；危急提醒 live region；全流程键盘可达、可见焦点、弹窗焦点管理、200% 缩放、reduced-motion；提交/审核/取消前展示摘要并防重复，blocking 无继续入口，错误定位且不丢草稿，所有按钮禁用仅作提示，最终以引擎校验为准。规格详见 architecture §18.2、§18.6。

**理由**：把“医嘱/检查/会诊”做成可审计的异步事务而非即时按钮，才能表现新人等回传、等上级、等会诊的真实压力，并让误操作、取消、修改、待办堆积和交班后果可追溯；独立内核先固定流程语义，避免 UI/内容/医学审校并行时各自发明状态机。按通用流程原创实现而不照搬真实系统，避免商标/著作权/隐私风险，也不把虚构游戏包装成医疗软件。

**影响/迁移**：新增独立文件 `src/domain/workstation.ts`、`src/content/workstationSchema.ts`、`src/workstation/kernel.ts`、`tests/workstation-kernel.test.ts`，扩展 `src/index.ts`、架构/决策/所有权/任务板/README；不改旧引擎、旧内容包、旧存档格式。工程版本升至 0.5.0。本波测试 8 文件 92 项（v0.4 基线 81 项 + 工作站内核 11 项）；静态构建与产物检查以实际运行结果为准。未来接入 `ContentPack.workstation?`、`GameState.workstation?` 与 `SaveEnvelope` 时必须先补 ADR 并保持旧包/无工作站存档兼容，增加坏档/时钟/权限交叉校验及迁移/拒绝策略。

**取代/关联**：补充 D-004（纯规则/静态离线）、D-007（长线状态）、D-009（严格存档）、D-011（所有权）、D-012（医学审校）、D-016/§15（诊断内核）、D-017（权限/轮转）；不推翻先前决定。详细设计见 [architecture.md](./architecture.md) §18，工作包与可测验收见 [task-board.md](./task-board.md) §8，逐路径归属见 [ownership.md](./ownership.md) §3、§5、§6。

---

## D-019 规培医生：多科室、多班次、多阶段的职业模拟【主人新增要求 → 架构决策 · 历史条目，现行定位已由 D-020 取代】

**日期/背景**：2026-12-26。项目最初以《夜班未结束》作为工作标题，底座围绕单夜、多夜与开放结局设计。主人明确当前项目不是单一夜班游戏，而是从新入职住院医师起步，经历多科室、多班次、多阶段的规培职业成长；夜班仍保留为主角压力的重要来源，但不得再作为唯一主线。

**决定**：

1. **对外定位/包名**：产品名《规培医生 / Resident Doctor Simulator》，npm 包名 `resident-doctor-sim`，版本 `0.6.0`；标题页、README、manifest、metadata 同步更新。历史文档中的《夜班未结束》与 `night` 属于旧章节/兼容名称，不追溯篡改历史或旧存档。
2. **先修核心模型，不换技术栈**：继续 TypeScript + React + Vite + Vitest、数据驱动、纯函数、无运行期后端。新增独立领域模块 `src/domain/career.ts`，夜班成为十种 `ShiftKind` 之一；阶段/科室/班次模板/轮转/轨道均为可配置数据，不硬编码现实规培制度与固定科室清单。
3. **排班与运行态分离**：排班目录不可变、确定性展开为时间线；运行态仅保存目录 id、索引、逻辑分钟、活动班次与累计计数。沿用显式时钟、纯函数、不读系统时间、不用 UI 内部定时器、不隐式修复坏数据；`completeCareerShift` 未到结束时刻必须拒绝。
4. **阶段成长与开放长线**：本波以轨道顺序自然进入下一阶段，并累计科室/班次/阶段/轮转重复次数；知识、临床、沟通、抗压、荣誉、疲劳等角色属性与晋级门槛继续复用长线状态/条件系统，列为下一步桥接与角色工作包，不把“完成班次”写成单一固定结局。职业模拟应支持多阶段事件、多结局与无强制终点的开放停顿/继续。
5. **先不贸然改主存档**：`CareerState` 作为独立可序列化核心并接受严格校验；将 `career?` 嵌入 `ContentPack`/`GameState`/`SaveEnvelope`、随机病例池按班次调度与临床/培训/工作站共享时钟须另走桥接 ADR（ARCH 与相关所有者评审），保持旧包/旧档兼容。禁止在 React 中复制职业规则。
6. **演示与诚实边界**：新增原创合成夹具 `src/content/demoCareerCatalog.ts`（3 阶段、6 科室、14 模板、16 班次，其中仅 2 个夜班），供校验/测试/标题页静态预览；**不接入试玩主流程**。主试玩入口仍标注为“早期夜班切片”，以免把预览或独立内核冒充完整游戏。

**理由**：医生职业成长的关键张力来自跨科室轮转、带教/授权变化、长线患者与关系、不同班次节奏与休息代价，而不只是夜班病例堆叠。把排班和阶段做成数据驱动纯内核，可让 UI、叙事、编辑器、审校、QA 围绕稳定契约并行；保留旧夜班引擎与存储键，避免破坏已测的随机病例池、存档及大量历史组件，采用增量桥接而非大爆炸重写。

**影响/迁移**：新增 `src/domain/career.ts`、`src/content/careerSchema.ts`、`src/content/demoCareerCatalog.ts`、`tests/career.test.ts`（10 项）；修改 `src/index.ts` 导出、`src/ui/App.tsx`、`src/styles/base.css`、`scripts/generate-icons.mjs` 注释、`package.json`/`package-lock.json`（包名与版本）、`index.html`、`public/manifest.webmanifest`、`public/icon.svg` 可访问标签、`README.md` 及四份文档。既有内容包/存档 schema 与存储键不改；不触碰其他项目也不复制第三方素材。构建/静态产物/全量测试结果以本波实际命令记录为准。

**取代/关联**：更新 D-001/D-007 中“以夜班为唯一或默认组织单位”的旧表述，夜班作为重要子类型与压力源继续保留；D-009 存储键兼容、D-011 所有权、D-012 医学审校边界、D-016 临床/WSCORE 桥接、D-017 培训权限继续适用。详细设计见 [architecture.md](./architecture.md) §19，工作包见 [task-board.md](./task-board.md) §9，逐路径归属见 [ownership.md](./ownership.md) §7。

---

## D-020 规培最后一周：白夜同权、急诊主轴与授权分层【主人最终口径（2026-12-26 15:40）→ 架构决策 · v0.7 契约/演示/预览已落地，主流程未接线】

**日期/背景**：2026-12-26。v0.6 的 D-019 及此前 rebrand 草稿曾带“新入职/第一年/白班为主/全程受监督”的探索性口径；主人 15:40 给出最高优先级最终设定并明确覆盖此前口径：“主角正处于规培的最后一周，马上转为正式医师，然后白班夜班同样重要，多科室轮换，急诊科为主，受监督只有初期规培受监督。”

**决定**：

1. **对外名称与版本**：工作名仍为《规培医生 / Resident Doctor Simulator》，包名/仓库名 `resident-doctor-sim`，工程版本 `0.7.0`。不把 D-019 的早期成长叙事当作现行主角设定；历史决策保留原文，仅在现行文档与入口提示取代关系。
2. **主角阶段**：当前为虚构医院的规培最后一周、即将转为正式医师。只有初期规培阶段受监督，保留为前史与授权对照；当前阶段没有普遍性的带教监督，可承担**授权范围内的一线工作**，但“一线授权”不等于无限授权，超出范围仍须请示、会诊或上级审核。该分层首先是职业层口径；具体医嘱/检查/处方仍按第 0 波的规则、培训、工作站与医学审校取交集。
3. **班次与科室政策**：白班与夜班同等重要，均为正式班次；多科室轮换以急诊科为主轴。`CareerScheduleCatalog.practice` 声明 `currentStageId, phaseLabel, nextRoleLabel, shiftPolicy: { dayNightParity: 'equal', anchorDepartmentId }`。对声明 `practice` 的目录，当前轨道的显式 `day`/`night` 班次数须同时大于 0 且相等，急诊主轴科室须存在、`kind: 'emergency'`、实际排班且展开班次数严格多于其他任一科室。旧的通用无 `practice` 排班夹具不被强制写成某一角色设定，证明引擎不写死夜班或单科室；“班次数相等”是本版目录的同权结构校验，不是对所有现实排班的普遍断言。
4. **加性契约，不破坏存档**：`CareerStageDefinition.authorizationMode?`、`CareerPracticeDefinition`、`CareerAuthorizationProfile`、`getCareerAuthorizationProfile`、`getCareerPracticeOverview` 为 schemaVersion 1 的向后兼容扩展；`CareerState` 形状、GameState、ContentPack、SaveEnvelope、localStorage 存档键与 schema 均不改。未声明 `practice` 的旧目录、未接入职业轨道的主流程与旧占位存档保持原行为。
5. **示例、UI 与诚实边界**：`demoCareerCatalog` 更新为 2 阶段（初期受监督前史 + final-week 当前）、6 科室、12 班次模板、16 个展开班次（白/夜各 5，急诊 6 班次严格最多）；标题页三张说明卡与时间线预览由公共读模型/目录数据驱动。它仍是原创合成占位，不代表真实规培制度或医学结论；**未重写正式剧情/病例**。职业轨道仍未接入 `GameState`、存档、随机病例池或正式 UI，主试玩入口仍是早期夜班合成占位切片，并在页面上明确标注。

**理由**：最后一周与即将转正将压力从“新人学规矩”转向“即将独立承担责任的临界点”，同时保留初期受监督记忆以照见成长；白班与夜班、多科室与急诊主轴共同构成轮转现场，而非单夜关卡。把当前/前史授权、白夜同权与主轴做成可校验的纯数据契约，能让引擎、内容编辑器、叙事、UI、审校和 QA 在不各自发明规则的前提下并行；加性字段与独立内核降低对已测占位切片和旧存档的回归风险。

**影响/迁移**：修改 `src/domain/career.ts`（授权 profiles、practice 与读模型）、`src/content/careerSchema.ts`（practice/轨道政策校验及主轴班次数修正为 `模板数 × repetitions`）、`src/content/demoCareerCatalog.ts`、`src/content/demoPoolPack.ts`（旧切片首节点说明与项目署名）、`src/content/demoPack.ts` 与 `tests/clinicalFixture.ts`（占位包/合成夹具的项目署名，不改变测试语义）、`src/content/clinicalSchema.ts`（角色注释）、`src/ui/App.tsx`、`src/styles/base.css`、`tests/career.test.ts`（10→13 项，原通用夹具未删除）；同步 `README.md`、`docs/architecture.md` §19 及旧现行措辞、`docs/task-board.md` §10 增补、`docs/ownership.md` §8 增补、`package.json`/`package-lock.json` 版本 0.7.0 与元数据。未修改公共主存档/旧包/依赖或引入第三方素材。验证以实际 `npm run check`、`git diff --check`、部署/远端核验记录为准。

**取代/关联**：明确取代 D-019 中“从新入职起步/多阶段成长”的现行主角与演示口径，以及 D-001 原“新入职住院医师”当前适用描述；保留 D-001 的原创、非商业、长线多夜与开放/无固定终局方向，保留 D-002/D-003 原创与许可、D-004–D-011 技术与存档及所有权、D-012 医学审校、D-016–D-018 临床/培训/工作站基座、D-019 的独立职业轨道结构和兼容名。第 0 波“多夜班”、状态分层与开放结局契约仍服务早期占位切片与长线基座，但不再代表当前职业设定只发生在夜班。工作包与验收见 [task-board.md](./task-board.md) §10，路径归属见 [ownership.md](./ownership.md) §8，架构细节见 [architecture.md](./architecture.md) §19。

---

## D-021 病例整体难度可调：兼容旧数值的三档作者标签、筛选与倍率【主人追加要求（2026-12-26 15:42）→ 架构决策 · v0.8 最小实现已落地，正式难度标准/UI/编辑器待后续】

**日期/背景**：2026-12-26。主人追加：“我们可以调大病例的整体难度。”要求把整体提高病例难度与可配置层级纳入正在进行的 rebrand/内容契约：预留病例/遭遇的难度或复杂度字段、支持按难度标注/筛选和后续 UI 显示；不写正式病例、不凭空增加医学术语；难度应来自多重问题、演变、资源限制等，由医学/调研 Worker 定义，工程只承载标签与调度，不做随机惩罚。

**决定**：

1. **两层轴并存、旧轴不迁移**：保留 `CaseDefinition.difficulty: 1..5` 及原 `scheduler.weights.difficulty` 语义；新增可选 `difficultyTier?: 'standard' | 'hard' | 'expert'`（`CASE_DIFFICULTY_TIERS`）。`CASE_DIFFICULTY_TIER_BANDS` 仅是本版工程约定的数值窗口：standard 1–2、hard 3–4、expert 5。`getCaseDifficultyTier` 有显式标签用显式值，否则按窗口确定性推导；`difficultyTier` 省略是受支持的正常旧包形态。`content schemaVersion` 仍为 1，不改 GameState、存档封套、RNG 算法或旧包。
2. **静态校验作者数据**：显式 tier 非枚举 → `INVALID_CASE_DIFFICULTY_TIER`；合法 tier 与 numeric difficulty 窗口矛盾 → `CASE_DIFFICULTY_TIER_MISMATCH`；旧 `difficulty` 的非法值仍走既有校验。这里是结构一致性，不是把某个现实病例认定为某个医学难度等级。权重非法（包括层级表未知键、负数、非有限）→ `INVALID_SCHEDULER_WEIGHT`。
3. **调度只做准入与权重**：`CasePoolFilters.difficultyTiers?` 非空时有效层级须命中任一档，与已有 `minDifficulty/maxDifficulty`、审校状态、阶段、标签、严重度、事实、条件等取交集；空/省略=不限。`SchedulerWeights.difficultyTier?` 与原 severity/rarity/difficulty 倍率独立相乘；未列键或整维省略=1，0 排除。保留整包 `weight > 0`、候选声明顺序、`randomValue × total` 单次抽样、不改 RNG/种子/冷却/互斥等规则。没有给标签附默认难度倍率，更没有随机增病、加伤、扣资源或罚时的机制。
4. **整体调难的工程手段与内容边界**：后续可通过池筛选、显式正倍率（如给 hard/expert 配置更高权重）、以及内容侧增加高复杂度遭遇的比例来调整抽取构成；这些是可配置调度，不是保证每位玩家每夜固定遇到某档，也不把“整体提高”写死成硬惩罚。真正难度来自多重问题、演变、时间/资源限制、信息不全等临床与叙事设计，由 NAR／调研与 MED 定义、审校并给出证据；工程不新增医学术语、不写正式病例、不声称已设定正式难度标准或最佳配比。演示层级映射/测试倍率仅是合成机制样例，不是医学结论或最终平衡。
5. **示例、UI 契约与诚实边界**：`demoPoolPack` 六个既有合成病例只补显式 tier 元数据（四 standard、一 hard、无 expert），不改 numeric difficulty、文本、选项、节点或旧权重；新增 `tests/difficulty.test.ts` 覆盖机制，测试的 expert 倍率只在内存夹具中。标题页、主流程 HUD 尚未展示 tier 或加难度开关；公共 `getCaseDifficultyTier`/常量可供后续 UI、编辑器与 QA 读取。整体提高案例难度已获主人授权，但本波是标签/配置最小实现，不是正式内容扩充。

**理由**：旧数值标度及其调度倍率已被测试与占位包依赖，直接重定义会造成隐性回归；三层作者标签更便于后续内容分层、编辑与展示，保留旧五档并支持推导可平滑升级。把“提高难度”落实为明确可选的准入/加权配置，把“难度从何而来”留给医学与内容审校，避免工程伪医学或通过隐藏随机惩罚制造不公平。可选字段与默认 1 保证省略时不改变行为与确定性。

**影响/迁移**：修改 `src/content/schema.ts`（tier 联合类型、窗口/推导读取函数、可选 CaseDefinition/Filter/Weights 字段）、`src/content/validate.ts`（新增校验错误）、`src/engine/engine.ts`（准入、独立倍率乘积）、`src/content/demoPoolPack.ts`（仅元数据标签）、`tests/difficulty.test.ts`（新增 10 项）；同步 `README.md`、`docs/architecture.md`（§4.6/4.7、§10–§12、§20）、`docs/task-board.md` §11、`docs/ownership.md` §9 与 `package.json`/lock 的版本 `0.8.0`。`src/index.ts` 已有通配导出覆盖新增公共声明，无须修改；`manifest.webmanifest` 与 `index.html` 没有版本字段，本波不改 UI 资源。元数据/版本同步不改行为。无需迁移旧内容或存档；旧测试完整保留。验证以实际 `npm run typecheck`、`npm test`、全量 `npm run check`、`git diff --check` 与远端核验为准。

**取代/关联**：补充 D-015 的随机池权重与可选兼容扩展；不改变 D-004/D-005/D-006/D-009/D-010 的技术、数据契约、纯函数、存档与离线原则；不改变 D-012 医学审校责任、D-020 规培末期定位或既有临床/培训/工作站内核。若未来需要新的层级名称、自动调难机制、跨局动态难度、结局加权或医学校准量表，须另行提出并由内容/医学审校定标准，不修改本 ADR 的历史。架构细节见 [architecture.md](./architecture.md) §20，工作包见 [task-board.md](./task-board.md) §11，路径归属见 [ownership.md](./ownership.md) §9。

---

## D-022 病例结束后的必读科普复盘与少量冷知识【主人追加要求（2026-12-26）→ 架构决策 · v0.9 初版历史；运行时门控已由 D-023 补记取代，正式内容/医学审校/编辑器待后续】

**日期/背景**：2026-12-26。主人在 v0.9 追加：“冷门知识可以少量加入，但【病例结束要加上科普】。”目标是让病例不只考验选择和结算，也在结束后用低难度、通俗的语言帮助玩家理解该疾病、为何这样处理、常见误区与何时应及时求助，让非专业玩家也能读懂，不靠堆术语提高门槛。主人与本项目不设人类医学顾问；工程不凭空编写医学知识、诊断或治疗建议，所有正式科普由 NAR 依据可信资料供稿、MED 审校并记录来源，工程只提供承载、呈现与流程约束。

**决定**：

1. **新病例必填、旧契约可选以兼容**：`CaseDefinition.education?: CaseEducationDefinition`。产品规则是新投稿病例、演示包与正式发布流程均须包含 `education`；但 TypeScript 字段与静态校验保留可选，让旧内容包、旧夹具与旧存档无需迁移即可运行。未声明 `education` 的旧包继续原来的结案推进方式，这是兼容路径，不是新病例可以省略科普的许可。后续编辑器、内容入库与发布门禁应落实必填与审校要求；现有 `validateContentPack` 只校验“提供了就必须合法”，不把旧包一刀切判错。
2. **内容结构以通俗可读为先**：`CaseEducationDefinition` 包含 `title?`、`diagnosis_plain: string`（用大白话解释疾病或问题）、`red_flags: string[]`（需要留意的信号）、`reasoning: string[]`（复盘思路与为何这样处理）、`pitfalls: string[]`（常见误区）、`seek_care_now: string`（何时应及时求助）、`scope_disclaimer: string`（适用范围与边界）、`curiosities?: string[]`（可选少量冷知识）、`source_refs: Array<{ id; citation; locator? }>`、`review_status: ReviewStatus`。字段名用于工程承载，不规定正式医学术语、病种或处理结论；UI 使用固定中文栏目“通俗解读 / 需要留意的信号 / 常见误区 / 复盘思路 / 何时应及时求助 / 延伸一点（可选冷知识）/ 参考来源”，纯文本渲染。
3. **冷知识是可选延伸，不是门槛或奖励外挂**：`curiosities` 可省略或为空；出现时须为内容合法的非空字符串列表，界面仅在有内容时附在科普主体之后，不打断主线、不要求玩家额外作答，也不与分数、抽题或随机奖励绑定。工程不设硬性条数上限，但“少量、与病例有解释关联、不喧宾夺主、不得增加术语负担”是作者与内容/医学审校的编辑标准；不写正式冷知识或术语，后续可增加编辑提示与审校清单。
4. **审校与来源显式、不得冒充已审校**：复用 `ReviewStatus = 'placeholder' | 'draft' | 'in-review' | 'approved'` 与 `source_refs`。静态规则：字段存在时逐项检查类型、非空字符串、数组与对象结构；`review_status` 非法报 `INVALID_EDUCATION_REVIEW_STATUS`；`approved` 必须至少有一条合法 `source_refs`，否则报 `EDUCATION_SOURCES_REQUIRED`；其他状态允许空来源以支持未完成草稿。错误统一为 `INVALID_CASE_EDUCATION`（审校与来源错误另用上述专用码）。界面始终显示状态与提示：placeholder→“开发占位”，draft→“草稿”，in-review→“审校中”，approved→“已标记审校通过”，并提示虚构故事中的复盘不能替代合格医疗专业人员的面诊、诊断或治疗建议；来源为空也明确提示不可视为已审校。该结构校验与标签不是 MED 的实质审校，`approved` 仍须走内容与医学审校并保留可追溯来源。
5. **结算一次，复盘必读，确认后才推进**：`ActiveCaseEncounter.stage?: 'in-progress' | 'awaiting-education'`（省略等同旧档 `in-progress`）。当前病例的最终选择先照常克隆状态、应用该选项效果并增加决策计数，然后进入结算：若病例声明了 `education`，不立即完成该病例，也不让同夜的下一例、下一拍点或夜结算继续，而是把 `activeCase.stage` 设为 `awaiting-education` 并返回；此时 `getCurrentNode` 返回 `null`，可用选项为空，若直接调用 `applyChoice` 则以 `EDUCATION_NOT_ACKNOWLEDGED` 拒绝且不产生部分变更，`getAvailableChoices` 与 `getChoiceAvailability` 也不暴露旁路。`getPendingCaseEducation` 只在该状态返回 `education`、当前遭遇上下文、`nightId`、`nightNumber` 等只读投影；若状态损坏缺少对应内容则拒绝。玩家只能调用 `acknowledgeCaseEducation(state, compiled)`（界面唯一按钮“我已读完，继续”）离开待读态，之后才执行原 `completeActiveCase`：清除当前遭遇并启动同夜下一例或推进到下一拍点，可能进入夜结算；没有待读时调用以 `NO_PENDING_EDUCATION` 拒绝。确认不消耗随机数、不重新抽取、不改队列与已结算效果。未声明 `education` 的旧包行为不变。
6. **可恢复、不可刷新绕过**：新存档仍是 `schemaVersion: 1`、同一存储键；`awaiting-education` 写入既有 `GameState`，读档校验枚举、且在待读状态必须能查到当前病例的 `education`。刷新、返回标题或读档后仍停留在该病例的科普复盘，直到显式确认。旧的没有 `stage` 的存档与夹具按进行中处理，不需要迁移文件。当前职业轨道与其他参考内核未接入该主循环，不能据此声称全游戏所有流程已统一。

**理由**：病例的价值不应止于“选对或扣血”，可读的复盘让失败也有学习，让医学惊悚不只制造恐惧；冷知识只作轻量延伸更不打断节奏。把结案拆成“效果已结算的待读态”可确保科普是流程的一部分而非可关闭弹窗，同时保持单一纯函数状态机、确定性与可恢复性。契约兼容可选是为了不破坏既有 115 项测试与旧包；新内容必须带科普由产品规则和后续门禁落实，而不是偷改旧数据。

**影响/迁移**：修改 `src/content/schema.ts`（公共 `CaseEducationDefinition`、`CaseDefinition.education?`）、`src/content/validate.ts`（`validateCaseEducation` 及错误码）、`src/domain/state.ts`（`CaseEncounterStage` / `ActiveCaseEncounter.stage?`）、`src/engine/errors.ts`、`src/engine/engine.ts`（待读拦截、结案条件分支、`getPendingCaseEducation`、`acknowledgeCaseEducation`）、`src/persistence/save.ts`（阶段与科普存在性校验）、`src/index.ts`（导出公共类型与函数）；新增 `src/content/demoEducationPack.ts`（在旧演示包上仅补六个明确标注的开发占位复盘，不改原包、节点、数值与种子）、`src/ui/EducationView.tsx`、`tests/education.test.ts`（43 项）；`src/ui/App.tsx` 主试玩改挂 `caseEducationDemoPack` 并接入待读态与确认推进，`src/styles/base.css` 增复盘版式。`ContentPack.schemaVersion` 与存档 schemaVersion 保持 1，无新依赖、无第三方素材或真实医疗数据；旧包、旧夹具与旧存档不迁移且语义保持，声明了 `education` 的新包按必读流程执行。版本、README、architecture §21、task-board §12、ownership §10 同步到 `0.9.0`。验证以实际 `git diff --check`、全量检查与远端核验为准。

**取代/关联**：本决策追加而非取代任何既有 ADR。补充 D-005/D-006 的内容契约与纯函数状态机、D-009 的严格版本化存档、D-012 的医学审校边界（科普来源与审校状态是审校承载，不是架构员背书）；保留 D-015/D-021 的确定性抽取、权重与难度元数据不变（结案前先复盘，不重抽、不随机惩罚）；保留 D-020 的规培最后一周、白夜同权、急诊主轴定位和既有参考内核。正式科普标准、作者指南、术语/可读性与医学审校由 NAR/MED 负责，工程不编造医学事实；编辑表单、术语一致性检查、多内容入口接入与端到端验收列后续工作包。架构细节见 [architecture.md](./architecture.md) §21，工作包见 [task-board.md](./task-board.md) §12，路径归属见 [ownership.md](./ownership.md) §10。

---

## D-023 病例后科普改为默认展示、可读可跳过【架构决策 · 已采纳；磁盘运行时补记】

**日期/背景**：2026-12-26。v0.10 接手核对时发现磁盘运行时及测试已经采用引擎注释所称的“D-023 B 版”：旧夜班主循环中科普不再阻断结算，支持显式跳过与首次提示。此前决策日志只记到 v0.9 D-022 的必读门控，文档与真实运行行为不一致。本条补记已经观察到的实现并把它作为现行契约；不静默修改 D-022 原文，不把旧版强制门控继续描述成当前行为。

**决定**：

1. **结算先于展示**：`settleEndOfCase` 在病例最后一次选择已结算效果后，若病例声明 `education`，先把 `{ encounter, nightId, nightNumber }` 快照压入 `state.education.pending`，再**立即**调用 `completeActiveCase`，照常进入下一例、下一拍点或夜结算。`education` 是结算后的只读邀请，不是 `activeCase.stage`；不冻结节点、队列、时钟或随机数，不重复结算，也不再把 `awaiting-education` 当作新版可进入的阶段。
2. **可读、可跳过，均无惩罚**：`acknowledgeCaseEducation(state, compiled)` 与 `skipCaseEducation(state, compiled)` 共用 `dismissEducationOffer`：仅校验当前存在可解析的队首邀请，克隆状态、移出队首、置 `introSeen = true`、分别使 `acknowledgedCount` 或 `skippedCount` 加 1；不推进节点，不改数值/行动可用性，不重放效果、不扣分、不消耗 RNG。两者都只消费当前队首，多次邀请按结算顺序处理；无邀请时抛 `NO_PENDING_EDUCATION`。`markEducationIntroSeen(state)` 只将 `introSeen` 设为 `true`，不消费邀请；无账本或已提示时返回原引用。
3. **可选账本与可恢复**：`GameState.education?: EducationRuntimeState`，其中 `pending: EducationOfferRecord[]`、`introSeen: boolean`、`acknowledgedCount/skippedCount: number`。仅实际产生邀请时才存在，未声明 `education` 的旧包保持原状态形状；计数/队列随旧 schemaVersion 1 存档持久化，不参与条件判断或奖励。`getPendingCaseEducation` 只读解析账本队首；`validateStoredState` 校验账本、快照与内容匹配、计数等，畸形档拒绝。
4. **旧强制待读档兼容**：`parseSave` 对已通过旧格式校验且 `activeCase.stage === 'awaiting-education'` 的状态调用 `normalizeLegacyEducationState`：为当前遭遇补发复盘邀请并立即完成遭遇，使 v0.9 A 版旧档等价迁移为 B 版可继续状态；迁移失败返回 `LEGACY_EDUCATION_MIGRATION_FAILED` 而不读取半迁移态。新档不再产生该 stage；`CaseEncounterStage` 保留联合值仅为读旧档兼容。
5. **界面契约**：旧夜班入口主试玩默认显示病例复盘；`EducationView` 提供独立主操作“我已读完，继续”与次操作“跳过科普，继续”，两个动作都回调主容器再走对应纯函数。一次性提示由 `showIntroHint` 驱动，可关闭，关闭只记提示已见，不丢失邀请；结束后仍可返回标题保留未消费邀请。科普仍保留 D-022 的八字段内容、审校状态、来源与“不替代医疗建议”提示；跳过并非删除历史记录，不改变展示过的内容或医学声明。

**理由**：文字决策游戏的复盘应有学习价值，但强制停留会把阅读变成额外门禁，打断夜班节奏；将“结算/行动”与“阅读确认”解耦可保留学习邀请、访问性和可恢复性，同时让不同阅读需求玩家自行选择。保持旧邀请账本并使确认与跳过对等，避免隐性惩罚和状态分叉。

**影响/迁移**：实际落盘在 `src/engine/engine.ts`（`enqueueEducationOffer`、`settleEndOfCase`、`dismissEducationOffer`、`acknowledgeCaseEducation`、`skipCaseEducation`、`markEducationIntroSeen`、`normalizeLegacyEducationState`）、`src/domain/state.ts`（`EducationOfferRecord`、`EducationRuntimeState`、`GameState.education?`、旧 stage 注释）、`src/persistence/save.ts`（校验/解析迁移）、`src/ui/EducationView.tsx`、`src/ui/App.tsx`、`src/content/demoEducationPack.ts`（占位科普及提示调整）及 `tests/education.test.ts`（现 47 项，含旧档迁移回归）、新增旧档迁移夹具 `tests/fixtures/education-v09-awaiting.json`；`src/persistence/browserSaveStore.ts` 未改动，继续复用原存储适配器。文档 v0.10 同步到 architecture §21/§22 与 task-board §12/§13、ownership §10/§11。无新依赖、无外部素材、不改内容 schemaVersion、旧夜班存档键或职业切片状态。

**取代/关联**：就运行时门控取代 D-022 第 5–6 条及理由中的“必读、唯一确认、确认后才推进”旧实现；D-022 对内容结构、科普/冷知识、来源审校、占位披露的产品方向继续有效。D-020 定位、D-021 难度与 D-024 职业切片不受影响；职业切片复盘只确认职业选择，未接 `EducationRuntimeState`，不得把本条误写成职业切片已展示科普。

---

## D-024 职业主线可玩垂直切片：白夜等量、确定性跨班状态与独立存档【主人追加要求 → 架构决策 · v0.10 已落地，合成原型】

**日期/背景**：2026-12-26。主人要求沿用《规培医生》规培最后一周口径，把职业主线由标题页静态预览推进为真正可玩主入口：从第一班开始经选择、结算、复盘到下一班；白班和夜班等量、多科室轮换急诊主轴；团队信任/职业声誉/疲劳三项长期状态跨班保留，刷新或退出恢复；旧夜班占位入口兼容且不覆盖存档；不写正式剧情/医学结论。此前 D-020 只交付独立目录内核和静态预览，无持续可玩流程；v0.10 补齐一条可验收端到端纵切而非宣称完成正式全游戏。

**决定**：

1. **先交付一条真实可玩闭环，不伪装正式全系统**：新增独立纯函数切片内核 `src/career/slice.ts`、全合成 `src/content/demoCareerSlicePack.ts`、`CareerSliceView.tsx`，标题页突出“进入职业主线试玩切片”，旧夜班及种子入口置于独立“旧兼容入口”。主切片复用 `demoCareerCatalog` 的 2 阶段/6 科室/12 模板/16 实际排班；16 个模板全部各有恰好一个原创工程占位遭遇，每遭遇 2–4 选择，文本仅便签/灯/白板/交接等，不写正式病例、医学术语、真实制度或固定真结局。结局页只表达“开放原型终点”。
2. **状态最小而明确**：`CareerSliceState` 持 `schemaVersion:1, packId, packVersion, stats, phase, pendingChoiceId, history, career`。`stats` 仅 `trust/reputation/fatigue` 0–100 整数（演示初值50/50/20），是工程占位；`career` 是既有 `CareerState`，继续承载排班、活动班次、逻辑时钟与累计。`CareerSlicePack` 独立于旧 `ContentPack`，不从旧 GameState 偷带夜班/临床/教育等字段，不复用/发明正式结局引擎。
3. **确定性与两阶段结算**：无 RNG/种子/随机惩罚/隐藏倍率。选择 `resolveCareerSliceChoice` 立即应用显式整数增量并截断 0..100，进入 `debrief` 且 `pendingChoiceId` 记录选项；此时尚不写历史、不推时钟不计完成。确认 `completeCareerSliceShift` 才推进逻辑时钟、调用既有 `completeCareerShift` 累计、追加真实 delta 与快照到 `history`，并进入 `between-shifts` 或最后的 `finished`。门槛 `requires` 只读当前三项 stats 的 0..100 闭区间，全部满足才可选；锁住给可读原因；重复选择/跳过确认/未选确认/错阶段等抛类型化错误且原状态不变。
4. **静态校验与严格重放**：`CareerSliceError` 公共码覆盖非法包/非法选择/门槛/阶段/状态/存档。`validateCareerSlicePack(pack, catalog)` 验证字段、所有班次模板恰好绑定一个遭遇、选择唯一/文本非空/非零效果/合法门槛，并要求当前授权为规培末期 `first-line-authorized` 的目录。`validateCareerSliceState` 不只做形状/范围，还从头按历史重放三状态、活动班次、下一索引、逻辑时钟与累计，并重验待确认结算及门槛；不合法输入直接拒绝，不静默清洗/修复。修改效果/门槛/排班等语义需提升版本与明确迁移策略，当前不做隐式迁移。
5. **独立自动档，不动旧主存档**：`src/persistence/careerSliceSave.ts` 用独立槽 `career-slice-auto`（实际键 `night-shift-unfinished:save:career-slice-auto`）和 schemaVersion 1 信封，`serializeCareerSliceSave` 写前严格校验，`parseCareerSliceSave` 将原始字符串视为不可信并检查 JSON、信封、包 id/version、重放状态；坏档报错不覆盖。标题分别查询旧 `autosave` 与切片档，二者不互写不迁移、切片档不覆盖旧档；重新开始只覆盖切片档。`GameState`、旧 `SaveEnvelope`/存档键与内容 schemaVersion 均不改。
6. **呈现与诚实标注**：`CareerSliceView` 展示“职业主线试玩切片 · 全合成占位”、当前科室/白夜/班次进度、状态数值与变化、定位/授权、逻辑时钟、历史、门槛锁因；复盘显示确定性结算增量与明确确认，终点显示完成 16、白/夜各 5、三项最终值与开放原型说明。标题/界面不写正式转正、唯一结局或已实现统一临床/难度/科普。未接临床/培训/工作站参考内核、旧夜班引擎、难度标签/倍率、来源审校/科普、随机病例池与正式内容；团队信任/职业声誉/疲劳不等同于旧引擎的声誉/恐惧/疲劳，不声称已统一。

**理由**：先把“可玩、可恢复、可复现”做扎实，才能让后续 UI/叙事/医学与编辑器围绕稳定边界协作；复用已验证职业目录和排班完成态，避免重写时钟/权限规则。把三项长期状态显式化并限制为合成启发式，可验证跨班连续性而不越过医学审校边界；独立存档降低回归和旧档破坏风险。保留“没有唯一固定终局”的思想以开放原型终点表达，不把工程里程碑抬成产品终局。

**影响/迁移**：新增 `src/career/slice.ts`（初始基线归 ARCH，待验收交接）、`src/content/demoCareerSlicePack.ts`、`src/persistence/careerSliceSave.ts`、`src/ui/CareerSliceView.tsx`、`tests/careerSlice.test.ts`（14 项）；改 `src/ui/App.tsx`（入口、标题两档状态）、`src/styles/base.css`（career 命名空间）、`src/index.ts`（公共出口）、`package.json`/`package-lock.json`（0.10.0）；文档同步 README、architecture §22、本日志、task-board §13、ownership §11。无新依赖/外链/第三方素材，旧测试保留。`npm run check`：12 文件176项通过、Vite 64模块、dist校验通过；桌面真实浏览器冒烟完成16选择+16确认、白/夜各5、刷新恢复待确认、终点、旧入口不覆盖。该冒烟是临时验收证据，不是入库E2E。

**取代/关联**：追加并落实 D-020 的可玩主流程/跨班状态要求（仅限独立合成切片，不视为整个正式主线完成）；D-019 独立内核及通用夹具继续有效；D-021 难度配置未接入本切片；D-022/D-023 科普仍仅旧夜班入口，切片 `debrief` 是职业班次复盘，不能混称科普。D-001–D-018 基座和长期原则保留。后续统一桥接、正式内容、医学审校、编辑/可访问性验收列 [task-board.md](./task-board.md) §13。

---

## D-025 UI 首切片整合：真实引擎适配、B 案非模态复盘与内容闸门【主人转交 UI 交付 → 架构决策 · v0.10.1 已落地】

> **合并事实补记（v0.11.0 / D-026）**：下文的“经 GitHub 合并 PR #1”表述不准确。`6db698d` 是 ARCH 本地将当时 PR 提交 `aafe851` 集成的合并提交，GitHub 当时仍显示 PR #1 为 OPEN；之后 UI Worker 又向同一分支追加音频提交。ARCH 在 v0.11.0 审阅并合入最新 `3eaa736`，形成真实集成交叉合并 `cb2e27a`。D-025 的适配层、B 案、验收基线（当时 17 文件 217 项）与内容闸门继续有效；最新范围与验证见 D-026。

**日期/背景**：2026-12-26 晚。`resident-ui-dev` 交付分支 `feat/slice-ui-01`、提交 `aafe851979cb64d794e0baed152bed7e9d032a54`，GitHub PR #1（OPEN/MERGEABLE；相对 v0.10 核心 `e38d3dd`，36 个文件、+8024 行）包含独立展示组件 `src/ui/slice/**`、`src/styles/slice.css`、`tests/ui/slice/**` 30 项、原始 `evidence` 14 图与 `INTEGRATION.md`。主人要求在 v0.10 整合阶段审阅并实际接入，同时保留 UI 的 B 案（可跳过、首次提示仅一次、非模态、不锁焦点/滚动）与证据；同日医学/叙事又交接首切片内容，需明确已审/待审/禁止接入的边界。

**决定**：

1. **合入主入口并用适配层接线，不让展示组件直接操纵引擎**：ARCH 审阅后用 GitHub 合并 PR #1 到 `main`（merge commit `6db698d`，父 `e38d3dd` 与 `aafe851`），随后在 `main` 同工作区交接。保持 `src/career/slice.ts` 与职业目录为唯一纯核心；新增 `src/ui/careerSliceAdapter.ts` 只把既有读模型与确定性效果投影成 UI props；`CareerSliceView.tsx` 作为唯一集成容器负责 `act`/`commit`、存档、切阶段；`SliceWorkbench`/`SliceCaseEncounter`/`SliceEducationDebrief` 仅 props/事件，不导入内核或存储。旧 `GameState`、独立槽键、schemaVersion、16 班统计与引擎规则不改。
2. **统一对齐 props/事件与真实状态**：外壳 HUD 从目录/排班/授权读模型取值，明确“全合成占位/规培最后一周/一线授权/逻辑时钟/历史”；遭遇以 `work-situation` 标明无患者、无诊断治疗内容，选项展示真实确定性效果并由引擎门槛锁定，`onSelect(id)` 直接调用 `resolveCareerSliceChoice`，不在 UI 复制结算或选择规则。待确认复盘用同一 `SliceEducationDebrief` 的 `framing="shift"` 呈现八字段全占位内容，明示不是旧科普、不是医学结论，不调用旧 `skipCaseEducation`。
3. **B 案以可选、可验证的 UI 元数据持久化**：`CareerSliceState.debrief?: { introSeen: boolean; reviewOpen: boolean }` 是向后兼容的可选扩展，仍用 `schemaVersion: 1` 与同一 `career-slice-auto` 槽；v0.10 初版合法档缺该字段可读（按未看过处理，下一次状态写入补齐），非法形状或没有归档历史却标记正在回看由严格校验拒绝。新增纯幂等动作 `markCareerSliceIntroSeen`/`openCareerSliceReview`/`closeCareerSliceReview`：首次提示只说明一次，非模态、不锁焦点/滚动；点击“知道了”不结束班次；跳过/收起待确认复盘都经 `finishActiveReview` 先记录已看过再调用既有 `completeCareerSliceShift`，结算及推进时钟只发生一次；班间/终点的“再次查看”只切回看标记，不动三状态、历史、逻辑时钟或完成计数，收起返回原阶段且不重播说明。该元数据不参与门槛、效果或重放一致性。
4. **样式隔离挂载与证据入库**：`src/main.tsx` 依次加载 `base.css`、`slice.css` 与新增的集成版式 `career-slice.css`，不直接复制整套 PR 布局覆盖旧入口，不引入外网资源、第三方素材或依赖。PR 原始 `src/ui/slice/evidence/**` 保留为组件原型证据；整合后由 ARCH 入库可重复的 `scripts/smoke-ui.mjs`（仅 Node 22 内置 WebSocket + 隔离 Edge 用户目录 + 本地预览），产出 `evidence/v0.10/` 10 张截图与报告，记录真实主入口、选后待确认、一次性提示、刷新读回、归档重开、16 班终点及 390×844 无横向溢出；不把冒烟称完整 E2E 或无障碍认证。
5. **首切片正式内容不越过医学/叙事门禁**：同步建立 `docs/content-gates-slice01.md`。医学侧只读交接中 `approved` 的 `epilogues.json` 仅覆盖两例已审原文（内部 AI 双审；推荐急性胸痛或急性上消化道出血，首选前者），不等于叙事改稿或工程接入批准；叙事 `v1.1-cross-review-response-draft02` 仍 `draft / pending_medical_recheck`，旧“只是胃不舒服”稿禁止再用。本波不把任何正式或待审病例文案/科普贴进合成遭遇，不为赶工绑定未核对的 ID 或把医学 `approved` 转嫁给改写文本。正式接入须 MED 对齐复核、NAR 锁定映射、ARCH 新正式版本内容契约与 QA 核对，按任务板 §14 执行。

**理由**：UI 组件已具备原创评审和证据，但若原样当游戏会一直停留在演示状态；另写一套界面或把结算写进 React 会形成双核心/双规则。保持纯内核 + 薄适配 + 展示层的方向，可复用 UI 并保留确定性、独立存档与旧入口回归安全。B 案是体验约定而非装饰：首次说明需可见，但不得变成模态拦截或反复打扰；归档回看不能奖励二次结算。明确内容闸门，避免医学批准边界被 UI 挂载顺带扩大。

**影响/迁移**：版本 `0.10.1`（`package.json`/lock）；`src/career/slice.ts` 增可选 debrief 与三个纯动作/校验；新增纯适配器 `src/ui/careerSliceAdapter.ts`；改 `src/ui/CareerSliceView.tsx`、`src/main.tsx`、`src/ui/slice/{types,index,SliceWorkbench,SliceCaseEncounter,SliceEducationDebrief}.tsx`；新增 `src/styles/career-slice.css`、`tests/ui/careerSliceView.test.tsx`（11 项）、`scripts/smoke-ui.mjs`、`evidence/v0.10/**`、`docs/content-gates-slice01.md`。同步 README、architecture §23、task-board §14、ownership §12。`npm run check` 实测 **17 文件 217 测试通过**、生产构建与 `verify:dist` 通过；真实 Edge 冒烟 **239 检查、10 图、0 异常**。v0.10 初版独立存档/旧夜班槽无需迁移且不被新键污染；仅 UI 标记按可选字段兼容。正式病例/科普、临床/难度/工作站桥接、真实转正阶段与正式多结局仍未接入；合成复盘八字段不是医学审校产物，运行态未实现不等于医学判断。

**取代/关联**：接续 D-024，不改变其纯核心/合成范围；D-024 中“冒烟临时不入库/只有确认”的初版 UI 描述由本决定取代。D-023 旧夜班可跳过规则保持并独立适用。D-021 难度暂未在切片 UI 显示。D-020/D-022 与全部基座原则保留。具体交付/后续闸门见 [content-gates-slice01.md](./content-gates-slice01.md)、[task-board.md](./task-board.md) §14、[ownership.md](./ownership.md) §12。

---

## D-026 并入 PR #1 可选音频展示/事件契约：显式注入、默认静音、不扩真实音频边界【主人转交 UI 后续提交 → 架构审阅决策 · v0.11.0 已落盘】

**日期/背景**：2026-12-26 晚。主人转交 `resident-ui-dev` 的更新：PR #1 分支 `feat/slice-ui-01` 已在初版 `aafe851` 之后追加 `678d804`（可选音频控件与声音事件映射）及 `3eaa736`（整合说明与实证），任务是以 v0.10 垂直切片实际状态审阅并按需接入，保持 B 案、全量测试与证据。ARCH 比对 `aafe851..3eaa736`、逐项审阅新增组件/类型/测试与声明范围，并在合入后的 `main` 工作区完成验证。

**决定**：

1. **合入最新头而非停在初版**：ARCH 合入 `origin/feat/slice-ui-01@3eaa736644c55fb30e5ba7ec3d173ea722fe850e`，合并提交 `cb2e27ade05bfefee2dd1949d781c57424c96d68` 的两父为 ARCH 集成 `eb600e8` 与 UI 最新头 `3eaa736`。它是针对同一 PR 的增量审阅，不是新建并行整合分支；旧 `6db698d` 未被 GitHub 认作 PR merge 的事实以本节为准更正。
2. **UI 只声明契约，不接管音频实现**：`src/ui/slice/audioContract.ts` 定义可选 `SliceAudioBinding`（默认静音、可用性、场景、三通道音量、仅在用户手势启停、提示音回调等）；`SliceAudioControls` 只在显式传入 `audio` 时出现，`SliceAudioSceneSync` 在传入场景绑定时同步，`useSliceSfx` 只由交互回调触发，不在渲染或副作用中自动播放。`deriveSliceAudioScene` 等是 UI 演出投影，不是临床状态、难度或结算规则。本仓库没有 `src/audio/slice/**` 的真实控制器/媒体；预览构建在引擎不存在时使用 `available:false` 的 `previewAudioFallback.ts`，不得当成已交付声音。后续真实音频仍由独立 PR #3/音频线交付与审阅。
3. **正式应用保持零音频注入**：`src/ui/CareerSliceView.tsx`、`App.tsx`、`main.tsx` 不传 `audio`/`audioScene`，故当前游戏不显示音量控件、不创建 `AudioContext`/音频对象、不会播放或请求媒体；已接入的是可选的展示组件与事件/schema 契约，不是“游戏已经有声音”。真实引擎集成时需由单一集成者传绑定并另行验证默认静音、首次手势、失败降级、偏好持久化与无障碍，不在本决定预设音效素材/第三方权利。
4. **不回归 B 案与合成范围**：合入时 `SliceEducationDebrief.tsx` 保留 ARCH 的 `framing` 区分与 `framing="shift"` 合成班次复盘，不把八字段合成占位当医学知识，也不恢复旧强制科普；同时保留 UI 新增的可选 `onFieldToggle` 等交互接缝（未接线不启用）与 `SliceEducationFieldId` 导出，`SliceWorkbench`/`types` 的 `audio?` 为可选，原调用与存档完全兼容。`INTEGRATION.md` 对“最新头已进 main / 正式入口不传音频 / 真实证据仅来自临时 worktree”追加 ARCH 说明；原 UI 证据不改写。
5. **证据分层，不夸大验收**：PR 保留的作者 19 项 `slice-audio` 测试是纯绑定/呈现/事件测试；`evidence/.../audio-real/` 是对方在临时 worktree 合入 PR #3 后的记录，不等于本仓库合并音频或 ARCH 独立复验。本波 ARCH 实际验证为 `npm run check` **18 文件 236 项**、`tests/ui/slice` **5 文件 49 项**、重建 `dist`/`verify:dist` 与主入口隔离 Edge 冒烟 **239 检查、10 图、0 异常**。初版 `evidence/v0.10/**` 与原作者截图保持原用途。

**理由**：增量主要是可复用的表现层接缝，直接合入能减少 UI/ARCH 分叉并保留原创交互资产；缺省不注入、显式能力对象、纯 UI 元数据使默认路径不产生音频副作用，也避免把未接入的控制器或素材声称为已交付。保留 framing 与 B 案可防止在上游追加功能时丢失 v0.10.1 已验收的合成边界。

**影响/迁移**：版本 `0.11.0`（`package.json`/lock）。合入 `3eaa736` 带来的 `src/ui/slice/{SliceAudioControls.tsx,SliceAudioSceneSync.tsx,audioContract.ts,audioEvents.ts,audio-runtime.d.ts,previewAudioFallback.ts}`、`tests/ui/slice/slice-audio.test.tsx`、更新 `tests/ui/slice/browser-check.mjs` 与证据；ARCH 冲突解决涉及 `SliceEducationDebrief.tsx` 与 `INTEGRATION.md`，并同步 README、architecture §24、task-board §15、ownership §13。无存档 schema/槽变化、无依赖新增、无真实音频资源或运行时代码接入；`SliceAudioBinding` 是后续接线点，不是稳定已接能力。

**取代/关联**：接续 D-025，不改 D-020/D-021/D-022/D-024 的合成范围、难度仅标签、可跳过科普或独立切片存档；补正 D-025 初次交付的合并事实与 217 项历史基线。它不选择正式音效/音乐素材，不构成医学内容、正式病例或真实音频引擎的批准。

---

## D-027 P1 双病例首急诊白班：独立参考内核、确定性因果与未接入边界【架构决策 · v0.12.0 已落盘】

**日期/背景**：2026-12-26 晚。主人要求在既有合成主线之外先落一个 P1“双病例首急诊白班”的纯逻辑参照：两病例同班并存、可切换聚焦，点击/团队回传/等待按逻辑时间推进，规则与终局确定，有可选处置项和可跳过复盘。当前阶段只交工程契约/校验/内核、合成夹具与验证，不新增正式病例、医学结论或产品 UI；具体临床依据、叙事文本与审校状态由 MED/NAR 冻结输入。此前 v0.11.0 基线为 PR #1 最终头与可选音频契约，主入口是 16 班合成职业切片；本决定不改写 D-019–D-026。

**决定**：

1. **独立模块，不清洗进主循环**：新增 `src/emergency/{contract,validate,kernel}.ts` 并从 `src/index.ts` 公开导出。固定契约 `schemaVersion: 1`、`kind: 'p1-first-emergency-day-shift'`、急诊白班第 1 班、双病例 `CS-01` / `CS-06`；不复用或改动 `src/engine/**`、`src/career/**`、`GameState`、职业切片存档或 UI 容器。当前没有 P1 主入口、localStorage 槽、迁移、编辑器或难度配置；跨夜持久化与真实内容装配另立决定。测试夹具 `tests/fixtures/emergencyFixture.ts` 是 `synthetic-test-fixture` / `synthetic-fixture`，不冒充正式已审病例。
2. **内容只作不透明引用，不写医学断言**：动作/选项/终局/复盘只通过 `contentRef`、`outcomeRef`、`educationId`、追溯引用等指向外部版本化叙事与审校包；工程不内联正式患者文案、剂量、阈值或干预结论，也不因 ID `CS-01/CS-06` 推导任何临床含义。`release.track: 'P0'` 表示沿用 P0 轨迹来源血缘的版本字段，不代表本仓库已交付 P0 正式内容。
3. **P0 权限与订单模式数据化**：`R-OWN`/`R-ACTIVATE`/`R-REQUEST`/`TEAM-ONLY`/`BLOCKED` 标签约束可执行入口。`direct` 属于本人直接动作（权限含 `R-OWN`、执行者含 `PLAYER`，不得混入 `R-REQUEST`/`TEAM-ONLY`）；`staged` 点击与执行分离（`R-ACTIVATE`/`R-REQUEST`、执行者不得含 `PLAYER`），`afterMin` 为相对点击时刻的累计分钟且单调不减，首阶段不早于点击耗时，最后阶段事件为终局；`team-report` 仅 `TEAM-ONLY`、玩家不可点击、不接受非空玩家选项，只记录合法执行者的团队终局回执。`BLOCKED` 不是可执行权限。
4. **两病例各自的逻辑时钟与确定性状态机**：每个病例有独立 `clockMin`、`values`、追加 `records`、动作运行态、待执行阶段、事件、效果审计、已触发规则与终局。`clickEmergencyAction` 以当前逻辑时钟记账，直接动作或分阶段点击会推进到相应完成/点击耗时，`advanceEmergencyClock` 仅推进当前聚焦且未终局病例，团队回传不推进时钟；不读取墙钟/RNG/网络。`settleEpisode` 按逻辑时间结算已到期的阶段、事件后果、时钟规则并评估终局；补记跨大步等待回归，确保较早到期后果不被较晚终局跳过，较晚规则不提前触发。时间算术要求安全非负整数，异常选择/非法操作抛 `EmergencyShiftError` 并保持原状态。
5. **后果确定、选项不暗扣**：效果只有 `set` / `increment` / `append`，追加审计 `ledger`，每条后果规则每病例最多一次；`evidenceTag` 仅展示，不转分数、不施加隐藏偏好或随机惩罚。动作若声明非空 `options`，执行时必须提交唯一可用选项；无选项动作不得提交选项。是否应扣分/延时/触发不良结局由审校后的作者规则显式表达，工程不凭标签推断。
6. **静态校验与发布门禁分离**：`validateEmergencyShiftPack` 严格拒绝坏形状、未知键、标识冲突、权限/执行者/模式错配、重复/非法模板、错误引用及非 B 案复盘；`compileEmergencyShiftPack` 对任何内核入口先验包。事件模板记录所属病例，未知或跨病例触发被拒绝；`team-report` 的非法玩家选项/执行者被拒绝。`getEmergencyPublishabilityIssues` 与 `assertPublishableEmergencyShiftPack` 只让 `origin: 'formal'`、`approved-locked`、四类摘要齐全且格式为 `sha256:<64位小写hex>` 的内容成为发布候选，测试夹具/待审/缺锁一律不可发布。但内核不读取外部内容、不重算锁文件哈希、不替代 MED 的独立医学审核。
7. **B 案复盘是内核呈现记忆，不是结算**：终局后复盘默认可展示、可略过/确认、可再次打开；一次性提示已读、跳过、已读和打开状态存入 `EmergencyEducationMemory`，不影响临床值、时钟或终局。`skipped` 与 `acknowledged` 是独立历史标志（允许先跳过、后重开并标记已读），不写成互斥。当前这段记忆只在内存中，未接存档/跨夜；与已上线 `CareerSliceState.debrief` 元数据不同名、不同形状、不共享槽。
8. **合成夹具与工程验证**：新增 `tests/emergency-validator.test.ts` 9 项和 `tests/emergency-kernel.test.ts` 22 项，覆盖契约/门禁、初始态、聚焦、条件、直接/分阶段/团队回传、可选处置、非法输入原状态不变、重复使用、因果时序、终局优先级与复盘记忆。修复了事件模板跨病例归属与 `team-report` 非空选项漏洞，并补强运行期 `disposition`／时长防护。最终 `npm run check` 实际 20 测试文件 267 项通过、Vite 77 模块构建与 `verify:dist` 通过，无新增运行时依赖；`package.json`/lock 版本升至 `0.12.0`。这是逻辑/构建验证，不是临床验证或浏览器验收。

**理由**：先冻结一个与 UI/存档解耦的参考状态机，使后续内容作者、MED/NAR、UI/ENG/QA 可围绕同一可测试契约协作；把时间、终局、使用次数、来源归属和发布候选校验放在纯内核可避免 UI 复制规则或以表现标签暗改结算。把正式叙事、医学裁量和复盘文案留在外部冻结包，避免工程侧凭空造术语或把合成占位冒充正式内容。

**影响/迁移**：新增 `src/emergency/**`、`tests/emergency-*.test.ts`、`tests/fixtures/emergencyFixture.ts`、公共导出；package/lock `0.11.0 → 0.12.0`。无旧存档/旧内容包/UI/路由/字体/素材/依赖变更，零迁移。`README.md`、`docs/{architecture,decisions,task-board,ownership}.md` 同步至 §25 / D-027 / §16 / §14。后续真实内容接入、P1 根存档与跨夜、UI/无障碍、难度标签、编辑器或真实计时必须另派工作包与决定，保持现有合成主线和存档槽不变。

**取代/关联**：承接 D-020（规培最后一周、急诊主轴）、D-021（难度只作内容标签、不随机惩罚）、D-022/D-023（病例后科普可读可跳过），沿用 D-024/D-025/D-026 的主入口隔离与证据原则；不修改这些决定的适用范围，不批准任何正式病例、真实音频或医学结论。

---

## D-028 首切片美术系统整合：真实 DOM 标题、三态局部主题与只读氛围带【主人转交美术交付 → 架构审阅决策 · v0.13.0 已落盘】

**日期/背景**：2026-12-26 晚。`resident-art-dev` 交付 PR #2（分支 `feat/art-slice-01`，头提交 `ced874dd7c03c355225931ec13c08a0ad5e7bd4f`）：A 档「极简临床工作台」，71 个 Web-ready 资产文件、tokens、风格规范、来源台账与离线预览；主人要求在职业主线垂直切片整合阶段接入首切片美术。基线 `9b9e058` 为 v0.12.0 P1 内核，主入口是已接引擎的 16 班合成职业切片（v0.10.1 UI + v0.11 音频只读契约）。美术作者声明原创几何/图标/字标与 AI 辅助插画，待项目方独立人工美术终审；本轮是工程整合，不是正式病例、医学审校、独立人类终审或新音频/玩法发布。

**决定**：

1. **审阅并合并作者 PR，保留原作者与来源**：PR #2 在本地合入 main，合并提交 `84508b7343e7bf4c53a16e02ce27d5c99f81cd1a`（第一父 `9b9e058`，第二父 `ced874d`）。`src/assets/slice/**`、`docs/art/**` 原有资产、台账/预览、许可声明原样保留，不将他人交付压成 ARCH 创作，不改写作者证据；新增接入代码与测试单独提交。整合采用可直接使用的作者组件素材与 tokens，而非另建一套视觉系统。
2. **正式标题页用无字标底图 + 真实 DOM 文案**：`src/ui/App.tsx` 的 `TitleScreen` 加 `.title-screen--art[data-rd-theme=day][data-art-entry=v0.13]`；hero 使用 `hero-title-bg-1920/2560.webp` 背景，真实 `h1#resident-doctor-title`、导语、职业主线 CTA 与读档提示均由 DOM 表达。装饰图 `alt=""`，品牌 mark 与 7 个白名单图标由 `src/ui/art/ArtIcon.tsx` 静态引用；不把带字成品图当标题，不接收任意 SVG/URL。旧兼容入口、可选种子、读档、错误/状态用原生控件与 `role="alert"`/`role="note"` 保留，三张现行要点卡和 16 班轨道仍从现行职业数据渲染。
3. **样式分层挂载，不做全站粗暴浅色替换**：`src/main.tsx` 在作者 tokens 与三个旧样式之后最后引入新 `src/styles/art-integration.css`。它只重绘标题页（暖纸、藏青 hero、纸卡、等权轨道、琥珀/青绿按钮）与职业切片的局部氛围面板；工作台主体维持原高对比深色与布局。`index.html` 使用自有 favicon 三件套；无新增 npm 依赖、字体文件或外部资源。剩余头像/纸徽章/未用图标/装饰仅资产可用，不声称全部上屏。
4. **主题由既有展示状态只读派生，不进入领域/存档**：新增 `src/ui/art/ArtShiftBanner.tsx`（`ArtTheme = 'day' | 'night' | 'review'`）及 `ArtShiftBannerProps { theme; departmentLabel; shiftLabel; showDayScene? }`。`CareerSliceView.tsx` 只读既有 `phase/activeReview/reviewingArchive/displayShift/ANCHOR_DEPARTMENT_ID` 计算：等待确认的复盘、归档复盘重开、`finished` → `review`；其余夜班 → `night`；其余 → `day`。只有 `day` 且 `phase==='decision'` 且 `kind==='day'` 且科室为急诊主轴时渲染 `<picture>` 白班场景（≤720px 用1280，否则1920）；夜班绝不套用/反相白班图或复用场景。外层保留 `data-slice-phase`，新增 `data-art-theme`/`data-art-scene` 仅给样式/验收观测。
5. **B 案与合成边界原封不动**：`src/career/**`、`src/persistence/**`、`src/engine/**`、`src/emergency/**`、`src/ui/slice/**` 与旧存档/槽不变，无 schema 迁移/新持久字段。复盘仍首次一次性非模态说明、可略过/收起、确认只记一次、归档重开不改数值/时钟且不重播提示；主题切换是同步纯展示。氛围带含“合成场景仅氛围、不承载分诊/诊断/结论”“复盘不催促/不替代临床判断”等声明，无患者数据、无正式医学文本、无新剧透/演出；不得借美术引入真实医院制度或医学断言。
6. **可访问性与响应式作为整合验收**：装饰图 `alt=""`；图标默认 `aria-hidden`，语义图标需文字标签走 `role="img"`；标题/主 CTA/旧入口与错误提示仍是原生/语义 DOM，色彩之外有文字和形状。作者 tokens/风格指南保留其对比度记录，本波不冒称独立无障碍认证。新增 `tests/ui/art-integration.test.tsx` 8 项覆盖白名单、标题 DOM/无字标背景、入口/字段/占位与错误提示、三态及场景边界、B 案不变、CSS 顺序/favicon，均不依赖网络/浏览器绘制。
7. **用新证据路径，不覆盖旧证据**：主流程冒烟脚本 `scripts/smoke-ui.mjs` 升到 v0.13，期望同步真实 data 契约和美术属性并增加夜晚/复盘/归档/移动标题检查；默认输出 `evidence/v0.13/`，支持 `NSHIFT_SHOT_PREFIX`。真实隔离 Edge headless + preview 生产构建最终通过 250 项检查/13 PNG/0 异常/0 console.error/0 Log error；`evidence/v0.10/` 的 239 项/10 图为历史 v0.11 记录不改写。冒烟覆盖视觉属性、主流程/存档/归档回归与 390px 无横向溢出，不等同全键盘/读屏/高对比/200%/人工美术或临床认证。`npm run check` 实测 21 文件 275 项通过，Vite 93 模块构建与 `verify:dist` 14 缓存项/入口6项同源 OK。

**理由**：美术交付已具备可审阅 tokens 与资产，但直接让装饰图进入业务状态会造成主题与存档/复盘行为耦合；把视觉映射集中在只读派生与局部面板，可兼顾统一品牌与既有 B 案、高对比工作台和确定性引擎。用无字标底图+真实 DOM 保留动态文案/可访问性；以作者证据与独立整合测试分层，能在不吞没贡献归属的情况下让 PR 可验证地进入正式入口。

**影响/迁移**：新增 `src/ui/art/{ArtIcon,ArtShiftBanner}.tsx`、`src/styles/art-integration.css`、`tests/ui/art-integration.test.tsx`、`evidence/v0.13/**`；修改 `src/main.tsx`、`src/ui/App.tsx`、`src/ui/CareerSliceView.tsx`、`index.html`、`scripts/smoke-ui.mjs`、版本/锁文件与 README/architecture §26/task-board §17/ownership §15。无旧存档、旧引擎、职业切片数据或 P1 语义变更；package/lock 版本 `0.13.0`。整合证据需项目方最终查看，作者 AI 素材的来源条款与人工终审仍未由本决定宣告完成。

**取代/关联**：承接 D-020（当前授权/白夜同权/急诊主轴——三卡与轨道只以现行口径呈现）、D-024/D-025（合成切片、B 案持久化）、D-026（仍不注入真实音频）、D-027（P1 内核继续独立未接主入口）。不改变 D-021 难度标签、D-022/D-023 科普占位边界或任何正式内容审批。后续正式惊悚演出、音效、全套资产上屏、真实内容接入须另立工作包/决定，不能以本决定宣称正式病例/医学科普或人工智能插画终审已批准。

## D-029 视频病例首切片：可玩闭环、结构化决策参数与独立存档【架构决策 · v0.15.0 已落盘】

**日期/背景**：2026-12-26。主人要求把首切片做成真正可玩的“视频病例”第一入口：先做决定、再看确定性结果、确认后推进，能跨病例延续长期状态，并以真实浏览器验收；在拿到正式病例、医学审校与合规素材前，只以全合成的两例占位夹具验证产品闭环。v0.13 的标题/美术与职业主线 16 班仍为有效基线，但不再承担第一主入口。

**决定**：

1. **新增独立首切片内核**：建立 `src/videoCases/**`（版本化包/状态/存档契约、严格静态校验、纯函数确定性内核、两例合成包），不复用或改造 `src/emergency/**`、旧夜班 `src/engine/**` 或 `src/career/**` 的业务语义。`videoCases` 不依赖 React、DOM 或存储；UI 只通过导出内核函数发出意图并读取投影状态。`src/index.ts` 仅追加公共出口。
2. **四阶段、两单位不同**：`VideoCasePhase = decision | feedback | case-review | finished`。病例 `caseIndex` 与步骤 `stepIndex` 分离；`selectVideoCaseOption` 仅在 `decision` 接受由内容包声明、且当前 `actor.grantedPermissionIds` 满足 `requiredPermissions` 的选项，结算后进入 `feedback` 并保留 `pending`；`confirmVideoCaseFeedback` 才清除待确认并前进到同病例下一步或 `case-review`；`continueAfterVideoCaseReview` 才进入下一例第一步或 `finished`。`finished` 是明确声明的开放原型终点，不是正式唯一结局。
3. **确定性结算与跨病例状态**：固定三项 0–100 整数占位统计 `safety`（场景 HUD 命名“处置安全”）、`trust`（“团队信任”）、`fatigue`（“疲劳”），`initialStats` 由包定义。选项的 `outcome.effects` 仅允许三项键、值为 −100..100 整数；结算 `clamp(before + delta, 0, 100)`，历史同时记录作者效果、实际 `delta`、前后值、逻辑分钟、选项/步骤/病例与作者结果。无 RNG、倍率、隐藏惩罚或自由文本公式。`elapsedMinutes` 只增加所选选项声明的非负整数 `timeCostMinutes`（上限 10080/次），不在选择、确认或读档时自行流逝。结算后不因确认/重开重复入账；确认不重置三项状态，下一例继承已确认状态与时钟。`countCompletedVideoCases` 只在已离开上一例后计数，`finished` 时按完整历史返回已结束病例数。
4. **结构化决策是可校验的数据，不是医学推理**：`src/decisions/types.ts` 为每个选项的 `decision: VideoCaseDecisionSpec` 定义 `intent`（用药医嘱/方案调整/阈值分支/复评/请示协作/其他）、`drugs[]`（占位药名/剂量/单位/途径/释放方式/从 1 起唯一顺序/相对逻辑分钟）、`thresholds[]`（指标/运算符/阈值/`between` 的上界/单位/作者分支）、可选 `timing`（逻辑时点/窗口/复评次数/间隔）与非空 `sequence[]`（连续序号、动作、相对分钟）。严格拒绝未知字段、重复/缺口序号、非有限数、非法范围与不成立时序；这些字段供显示/编辑与一致性校验，不翻译成临床指南、药代动力学或自动决策。当前合成选项只带结构化占位参数，没有真实药物、剂量或阈值。
5. **难度与来源只表达作者元数据**：复用既有 `standard | hard | expert` 为病例 `difficultyTier` 标签；两例合成夹具分别标 `standard`、`hard`，UI 只读展示，不启用 D-021 调度倍率/筛选，不改变结算。来源区分 `original | video-adaptation | synthetic-fixture`：改编包要求 `seriesId` 与 `episodeRef`，`approved` 要求可追溯 `reviewedBy`，合成夹具不得伪托系列/集数；这些只是数据完整性门槛，不等于权利已获授权或医学审核通过。本次两例均为 `synthetic-fixture` 与原创建模，不引用任何真实视频、真实患者、真实院规或正式 MED 批准内容；`reviewStatus` 均非正式批准，界面固定显示“开发占位 · 待医学审校”。
6. **独立自动存档与严格重放**：持久化只新增 `src/persistence/videoCaseSave.ts` 与槽 `video-case-slice-auto`（浏览器键 `night-shift-unfinished:save:video-case-slice-auto`）。`createVideoCaseSaveEnvelope` 带 `VIDEO_CASE_SAVE_SCHEMA_VERSION=1`、包 id/version、ISO 时间戳与状态副本；`readVideoCaseSave` 区分 `empty | loaded | invalid`，`invalid` 原档不得被新局静默覆盖。`parseVideoCaseSave` 先验证当前包与信封/状态结构，再从初始状态按 `history[].optionId` 与当前内容包逐条重放，要求每条历史（结果、差值、时钟、统计）完全一致，当前状态还必须是重放后的合法阶段快照（含已确认、复盘后继续等确定性阶段）；跨包、旧包版本、漏/多历史、权限越权、重复提交、篡改统计/阶段或陈旧包版本一律拒绝。本次不引入自动迁移，未来改夹具/包版本需显式版本升级/迁移 ADR。选择与确认（以及复盘继续/新开）由界面立即写入该槽；不改旧夜班或职业切片存档格式、键、校验与读取。
7. **UI 入口与主题边界**：`App.tsx` 增加 `video` 独立屏幕及会话，标题页第一 CTA/动态存档提示指向视频首切片；原职业主线仍是可玩的保留入口，旧夜班兼容入口不删。`VideoCaseView` 与 `video-case.css` 用原生按钮/标题/进度/禁用原因与真实 DOM，不使用强制模态或焦点圈禁；本地存储不可用/写入失败/读档无效须可见提示。视觉复用 D-028 A 档 tokens、暖纸/深墨/青绿/琥珀与 `?raw` 白名单图标：`day` 用于第一例决策与结果，`night` 用于第二例决策与结果，`review` 用于两例小结与 `finished`；主题仅由内核阶段/病例索引派生，不写入存档、不改结算。无媒体元素、无自动播放音频、无新增第三方资产；`src/emergency/**`、真实音频引擎/素材与正式病例仍未接。
8. **验收围绕可玩与可恢复**：`tests/videoCases.test.ts` 覆盖校验/权限/夹取/相位/纯函数/终态/严格重放/存档拒绝；`tests/decisions.test.ts` 覆盖结构化参数边界与显示 helper；保留既有 UI/职业切片/旧引擎/P1 回归。`scripts/smoke-video-case.mjs` 在隔离 Edge profile + 生产 `dist` 上跑完整真实流程与刷新/重进恢复、禁用选项、深浅/复盘主题、独立键、终点重进、390px 无横向溢出，截图与报告存 `evidence/v0.15/`，不改 `evidence/v0.10/`、`evidence/v0.13/`。

**理由**：视频病例的“一步决策→结果确认→病例小结→下一例”与职业主线按班、急诊 P1 双病例并行是不同状态机；独立纯内核与纯数据包便于后续 NAR/MED 替换内容、UI 只读投影和严格存档重放，也避免为了首切片把旧系统耦合成不可维护的大状态。把确定性效果、差值与价值边界显式化，可在没有正式医学结论时验证长流程文字决策的可玩性、跨病例记忆与可恢复性；用真实浏览器证据而非截图摆拍证明首切片不是静态样张。

**影响/迁移**：新增 `src/videoCases/{types,validate,kernel,demoPack}.ts`、`src/decisions/types.ts`、`src/persistence/videoCaseSave.ts`、`src/ui/videoCases/VideoCaseView.tsx`、`src/styles/video-case.css`、`scripts/smoke-video-case.mjs`、`tests/{videoCases,decisions}.test.ts`、`evidence/v0.15/**`；修改 `src/ui/App.tsx`、`src/main.tsx`、`src/index.ts`、`tests/ui/art-integration.test.tsx`（标题/入口断言随新主入口更新，旧职业/美术回归保留）、版本/锁到 `0.15.0` 及 README/architecture §27/task-board §18/ownership §16。旧存档键/schema/职业和旧引擎无迁移；新槽从空开始。v0.15 实测 `npm run check` = 23 测试文件 301 项通过，Vite 构建与 `verify:dist` 通过；Edge 冒烟 72 检查、26 截图、0 异常/console error/Log error。P1 仍只属 `src/emergency/**` 的独立参考内核，不能借本切片宣称 P1 产品化或已获医学批准。

**取代/关联**：部分取代 D-028 中“职业主线为唯一/第一主入口”的界面陈述，保留其全部美术来源、主题边界与 B 案约束；D-029 的 review 不是 D-022 科普复盘，也不解除 v0.9 科普/内容闸门。沿用 D-020 规培最后一周与授权内一线口径（仅作品位文本/权限标签）、D-021 的三档枚举（不启用动态调度）、D-024 的职业切片（降为保留入口）、D-025 的非模态/合成声明、D-026/D-028 的无声/美术边界；D-027 独立不变。正式病例/影片改编授权、剂量术语、难度预设、编辑/发布门禁与可访问性审评留待后续工作包，不由本决定自动批准。

---

## 变更模板（未来追加）

```text
## D-0xx 标题【主人决策 | 架构决策 | 待议 · 状态】

**日期/背景**：……
**决定**：……
**理由**：……
**影响/迁移**：……（涉及存档/内容 schema 时列出兼容策略和测试）
**取代/关联**：……
```
