# slice-01 音频接入说明（给 UI / 架构 Worker）

本包交付独立模块 `src/audio/slice/` 与静态资源 `public/audio/slice-01/`，**没有改 App、EducationView、base.css、`src/ui/slice/**` 或 content/engine/domain**。下面的宿主接线是建议，需由 UI/架构 Worker 在自己的范围内落地；本模块不定义剧情、医学内容、路由或界面结构。

## 1. 最小结论

- **默认静音**：每次页面加载 `enabled = false`，模块 import 和 hook 初次渲染不创建 `Audio`，不预加载、不自动播放。`enabled` 是总开关/硬静音，**不持久化**；刷新后必须重新由用户手势开启。
- **首次手势启动**：在按钮 `onClick`、`onPointerUp` 或键盘激活的同步调用栈中调用 `enable()` / `toggle()` / `enableFromUserGesture()` / `toggleFromUserGesture()`。不要放进 `useEffect`、`onLoad`、定时器或异步回调；浏览器以 `NotAllowedError` 拒绝时控制器自动停声并报 `playback-blocked`。
- **独立音量**：`music`（BGM）、`ambience`（环境）、`sfx`（短音）三条线性增益通道，独立 0–1 slider，步进 0.01。默认 `{ music: 0.6, ambience: 0.5, sfx: 0.75 }`。音量持久化，静音/启用状态和场景不持久化。
- **减少动效独立**：`prefers-reduced-motion` 不静音、不延迟、不改变声音长度、循环或是否启用。音频控制器不读取也不设置该偏好；UI 仅按需关闭装饰动效/音效脉冲动画，音频开关与动效开关互不改写。
- **场景只是表现预设**：宿主由当前界面/展示状态推导 `scene` 传给 `setScene`；音频不根据医学数值、评分或剧情自动决定声音。
- **可靠降级**：SFX 只是附加反馈，任何情况下 UI 文字/状态/可操作性都不能依赖音效。播放失败仅显示非焦虑的中性状态提示，不阻塞流程。

## 2. 模块与静态资源

| 位置 | 作用 |
|---|---|
| `public/audio/slice-01/bgm/*.ogg` | 3 条可循环 BGM |
| `public/audio/slice-01/ambience/*.ogg` | 2 条可循环环境底噪 |
| `public/audio/slice-01/sfx/*.wav` | 16 条单次 SFX |
| `src/audio/slice/index.ts` | 唯一公共入口：导出 catalog、controller、默认单例、React hook |
| `src/audio/slice/catalog.ts` | 资源路径、标题、时长、SFX id、场景预设、`resolveSliceAudioUrl()`；纯数据 |
| `src/audio/slice/SliceAudioController.ts` | 无 React 依赖的播放控制器，类型含 `SliceAudioScene`、`SliceSfxId`、`SliceAudioChannel`、`SliceVolumeMap`、`SliceAudioSnapshot`、`SliceAudioErrorCode` |
| `src/audio/slice/defaultController.ts` | `getSliceAudioController()`：懒初始化的浏览器单例，读取 `import.meta.env.BASE_URL` |
| `src/audio/slice/useSliceAudio.ts` | `useSliceAudio(controller?)`：`useSyncExternalStore` 适配，不需要 Provider |
| `src/audio/slice/__tests__/SliceAudioController.test.ts` | 19 条控制器契约测试（fake Audio、可控 storage、fake visibility） |

Vite 会把 `public/audio/slice-01/**` 原样复制到 `dist/audio/slice-01/**`。默认单例在运行时解析为 `{BASE_URL}audio/slice-01/{relative}`：根部署 `/` 与相对构建 `./` 均支持；不要硬编码站点 origin 或 `/public/` 前缀。资产导入路径为 `'../audio/slice'` 或项目约定的 alias，取决于接入文件位置。

## 3. 场景预设

`SliceAudioScene` 只有以下 5 个表现状态：

| `scene` | BGM | 环境循环 | 建议用途（仅表现语义） |
|---|---|---|---|
| `day-shift` | MUS-01 `bgm-day-shift` | AMB-01 `day-clinic-roomtone` | 白班/常规阅读底乐与诊室底噪 |
| `risk-tightening` | MUS-02 `bgm-risk-tightening` | AMB-02 `waiting-time-bed` | 需要更专注的急诊/风险节奏层与轻量时间感；不催促、不警报 |
| `debrief` | MUS-03 `bgm-review-warmth` | 无 | 复盘空间 |
| `ending` | MUS-03 `bgm-review-warmth` | 无 | 结束/结局空间 |
| `night-quiet` | MUS-03 `bgm-review-warmth` | 无 | 夜间安静备用 |

`debrief → ending → night-quiet` 若 MUS-03 正在播放会**复用同一元素、不重启**；不存在的环境会被停掉。`day-shift ↔ risk-tightening` 换曲时先停旧背景，再创建新背景并以 200 ms 线性增益淡入（`HTMLAudioElement.volume`），**没有播放端叠加交叉淡化**。默认不持久化场景、不按日期/时间自动切场景；宿主只在语义场景真正变化时调用 `setScene`，不要每帧/每次音量变化重设。

## 4. 已实现的控制器 API

```ts
import {
  SliceAudioController,
  getSliceAudioController,
  DEFAULT_SLICE_VOLUMES,
  DEFAULT_FADE_IN_MS,
  SLICE_AUDIO_CHANNELS,
  useSliceAudio,
} from './src/audio/slice';
```

`getSliceAudioController()` 返回 `useSliceAudio()` 默认使用的同一实例。

| 成员 | 契约 |
|---|---|
| `enabled` | 只读快照；默认 `false`。模块加载/构造不创建媒体；首次 `enable()` 时才创建当前场景背景与所需 SFX |
| `scene` | 当前表现预设，默认 `'day-shift'`；启用前也可以 `setScene` 记住选择 |
| `volumes` | 冻结的 `{ music, ambience, sfx }`，每个值 0–1 |
| `error` | `'audio-unavailable' \| 'playback-blocked' \| 'playback-failed' \| 'sfx-playback-failed' \| null`；成功关闭/重新启用清掉最近错误 |
| `async enable(): Promise<boolean>` | 在用户手势内调用；同步发起当前场景 `play()` 后等待结果，返回最终是否 enabled。已在 enabled 且只有 SFX 错误时清 error 并返回 `true` |
| `disable(): void` | 硬静音：立即暂停背景与 SFX 元素、定时器与淡入、清 error；保留 scene 和三条音量设置，不销毁已创建元素 |
| `toggle(): boolean` | 已启用则 `disable()` 返回 `false`；否则调用 `enable()` 并返回同步的启用态。按钮便利入口 |
| `setScene(scene): void` | 仅接受 `SliceAudioScene`；未知或同值 no-op；启用且未隐藏时切到新预设 |
| `setVolume(channel, value): void` | `channel` 仅 `music/ambience/sfx`；有限数 clamp 到 0–1、四舍五入到 0.01；非法值忽略；立即应用并持久化音量 |
| `playSfx(sfxId): boolean` | 仅接受 `SliceSfxId`；返回是否发起播放请求。未启用、页面隐藏、SFX 音量为 0、未知 id 返回 `false` |
| `subscribe(listener)` | 返回退订函数，供外部 store（React hook 已包装） |
| `dispose(): void` | 测试/HMR/宿主卸载时停声、释放监听与引用；不要每次渲染调用 |
| `useSliceAudio(controller?)` | 返回 `{ enabled, scene, volumes, error, controller, enableFromUserGesture, disable, toggleFromUserGesture, setScene, setVolume, playSfx }`；`enableFromUserGesture` 是同步 `void controller.enable()` 包装；`toggleFromUserGesture` 返回布尔 |

`SliceAudioController` 构造参数可供测试/平台 shim 注入：`createElement(url, usage: 'background' | 'sfx')`、`storage`（默认 `window.localStorage`；`null` 禁用持久化）、`storageKey`、`baseUrl`、`fadeInMs`（默认 200，非正数即 0）、`initialScene`。浏览器默认元素工厂是 `createHtmlAudioElement`：背景 `loop=true`，全部 `preload='auto'`。

## 5. 建议宿主接线

### 5.1 音频设置面板受控组件（UI 层）

UI Worker 可把 `AudioControls` 做成纯受控展示组件，不直接 import 控制器：

```tsx
// 建议的纯 UI props；类型由 UI 侧自行声明或从音频模块仅导入类型。
type AudioControlsProps = {
  enabled: boolean;
  volumes: Readonly<Record<'music' | 'ambience' | 'sfx', number>>;
  error: string | null;
  /** 必须由按钮点击/键盘激活等直接用户手势调用。 */
  onToggleAudio: () => void;
  onVolumeChange: (channel: 'music' | 'ambience' | 'sfx', value: number) => void;
};
```

建议 UI 约定（仅建议，未改 UI 源码）：

- 总按钮初始文案“开启声音”（`aria-pressed={false}`），启用后“关闭声音”（`aria-pressed={true}`）；默认不显示“已播放”或假装在播。
- 三条 slider 独立标签“音乐”“环境”“提示音”，`min=0 max=1 step=0.01`，值来自 props。即使用户尚未开启总开关也可预调音量；不会因此启动播放。
- 一个独立“减少动态效果”开关/系统偏好状态不放进 `AudioControlsProps` 的音频状态中，不与音频总开关互斥。若同一设置面板展示两者，各自 `onChange`、各自可访问名称。
- 错误只显示非焦虑短句，例如“声音暂时未能播放，可稍后重新开启。”不要把 `playback-blocked` 等技术码当正文；不要每次点击弹模态框。音效从不作为唯一反馈。

由宿主容器接线（示例；import 路径按接入位置调整）：

```tsx
import {
  SLICE_AUDIO_CHANNELS,
  useSliceAudio,
  type SliceAudioChannel,
  type SliceAudioScene,
} from '../audio/slice';

const LABEL: Record<SliceAudioChannel, string> = {
  music: '音乐',
  ambience: '环境',
  sfx: '提示音',
};

export function AudioSettings() {
  const audio = useSliceAudio();
  return (
    <section aria-label="音频设置">
      <button
        type="button"
        aria-pressed={audio.enabled}
        onClick={() => audio.toggleFromUserGesture()}
      >
        {audio.enabled ? '关闭声音' : '开启声音'}
      </button>
      {SLICE_AUDIO_CHANNELS.map((channel) => (
        <label key={channel}>
          {LABEL[channel]}
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={audio.volumes[channel]}
            onChange={(event) => audio.setVolume(channel, event.currentTarget.valueAsNumber)}
          />
        </label>
      ))}
      {audio.error && <p role="status">声音暂时未能播放，可稍后重新开启。</p>}
    </section>
  );
}
```

若总开关是纯受控组件，由容器传 props：`enabled={audio.enabled}`、`volumes={audio.volumes}`、`error={audio.error}`、`onToggleAudio={audio.toggleFromUserGesture}`、`onVolumeChange={audio.setVolume}`。同一页面多个组件都调用 `useSliceAudio()` 时共享默认单例，无须新建 context；状态通过 `useSyncExternalStore` 一致更新。

### 5.2 首次手势与“开始”入口

```tsx
<button
  type="button"
  onClick={() => {
    audio.enableFromUserGesture(); // 同步调用栈内触发 play()
    onStartRequested();           // 宿主自己的导航/界面逻辑
  }}
>
  开启声音并继续
</button>
```

也可把“开启声音”独立做总开关，之后在用户点击开始/选择/确认时播放 SFX。**不要**在首屏挂载时自动调用 `enable()` 或 `playSfx()`；不要为了“绕开自动播放限制”在不可见按钮/定时器里尝试有声播放。`enable()` 在首次手势内同步调用 `play()`，但启用后若后续一段 SFX 因 `NotAllowedError` 被拒，控制器只记录 `error`，背景继续；下一次真实点击 `playSfx()` 可重试，或者关闭后重新开启。

### 5.3 场景同步

```tsx
import { useEffect } from 'react';

function SliceAudioBinding({ scene }: { scene: SliceAudioScene }) {
  const { controller } = useSliceAudio();
  useEffect(() => {
    controller.setScene(scene);
  }, [controller, scene]);
  return null;
}
```

`scene` 由宿主按当前展示空间映射到上表；不必为音效/音量重渲染整个页面。推荐把绑定组件放在稳定位置；避免同一页面多个绑定互相覆盖。禁用期间切换场景合法，下次 `enable()` 播最新场景。页面被隐藏时控制器暂停但不改 `enabled`，恢复可见后按最新场景继续。

### 5.4 SFX 触发

```tsx
<button
  type="button"
  onClick={() => {
    applyChoice();               // 先执行真实交互/状态更新
    if (audio.enabled) audio.playSfx('confirm');
  }}
>
  确认
</button>
```

`playSfx()` 在静音/隐藏/SFX 音量 0 时自行返回 `false`，无需先判断 `enabled`；保留 `audio.enabled &&` 便于宿主表达意图。它在已启用后同步创建/重置并调用该 id 的 `Audio.play()`，可直接放在点击回调中；音效播放与否不影响 `applyChoice()`。

建议宿主事件映射（不是内容/评分逻辑）：

| 触发事件（表现层） | 推荐 `SliceSfxId` | 文件时长 |
|---|---|---:|
| 方向键/卡片焦点选择、轻量点选 | `select` | 60 ms |
| 普通确认、提交成功 | `confirm` | 220 ms |
| 返回、收起、取消（非惩罚） | `cancel` | 150 ms |
| 不表达好坏的中性信息/状态更新 | `notice` | 260 ms |
| 翻页、切卡、纸质感过渡 | `page-turn` | 300 ms |
| 轻量时间推进（非钟表/设备） | `time-advance` | 150 ms |
| 检查动作完成/结果已返回（不评价好坏） | `check-result` | 380 ms |
| 发起会诊/求助动作被接受 | `consult-request` | 360 ms |
| 收到/已递交回执 | `receipt-ack` | 200 ms |
| 交接/归档动作完成 | `handover-complete` | 480 ms |
| 发现可供注意/追问的线索状态变化 | `clue-noticed` | 420 ms |
| 内容提示需要回看/复评（非催促） | `reassess-reminder` | 480 ms |
| 当前条件暂不满足/操作不可用 | `unavailable` | 200 ms |
| 时间窗收紧、需要优先关注；仍克制圆润 | `time-window` | 620 ms |
| 进入科普/复盘空间 | `review-enter` | 420 ms |
| 完成回顾/结束一节 | `review-complete` | 760 ms |

触发策略由 UI 决定：只在有语义的离散事件触发，不对 hover、每次焦点移动的高频循环、打字每个键、同一状态重复渲染或全局每次点击一律加音效；节流/去重由宿主做，控制器不内置队列或复音池。同一 id 元素复用：快速再次 `playSfx(id)` 会 `currentTime=0` 打断重播自身，不同 id 可各自同时开始。`time-window` 和 `unavailable` 也不是强制操作或警报；不要让声音成为唯一提示通道。

### 5.5 减少动态效果

```tsx
const prefersReducedMotion =
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
```

宿主可监听媒体查询变化 + 自己的用户覆盖偏好，用来禁用非必要位移/脉冲/抖动/自动过渡动画。**不要**把该值传给 `enabled`、`setVolume`、`setScene` 或 SFX 选择，也不要因为 `prefers-reduced-motion` 延迟必须由用户阅读的交互/等待。本模块无 CSS、无动画、无 WebAudio 视觉化，完全不读该媒体查询，故自然满足分离。音频首次必须由手势启动，不能因减少动效自动播放。两种偏好的 2×2 组合都应可操作：静音+减动效、静音+全动效、有声+减动效、有声+全动效。若有声音的 UI 图标有脉动装饰，只关闭脉动装饰，保留开关状态和音频；播放 SFX 不触发闪屏/页面抖动。

## 6. 状态、持久化与可访问性细节

- **音量 0 vs 总开关**：`setVolume('music', 0)` 只让音乐静音，环境仍可能响且后台元素继续播放；`setVolume('sfx', 0)` 拒绝新 SFX；`setVolume('ambience', 0)` 环境静声。三者都 0 虽无可听输出，但不等于 `enabled=false`；要硬停与释放声音请用 `disable()`。总开关操作绑定用户手势；slider `onChange` 调 `setVolume` 不需要手势授权。
- **持久化**：`localStorage['resident-doctor.audio.slice01.v1'] = {"version":1,"volumes":{"music":0.6,"ambience":0.5,"sfx":0.75}}` 形态，仅音量。不会存 enabled、静音偏好、scene、患者/内容数据、错误或时间。storage 被禁用/抛异常/内容损坏时容错为默认音量或忽略写入，不阻断播放。跨标签页 `storage` 事件不自动同步（不在本包范围）。
- **自动播放失败**：`NotAllowedError` 表现为背景 `playback-blocked`，自动 `disable()`；其他背景失败为 `playback-failed`；`NotSupportedError`/文件缺失等也走失败并硬停。SFX 失败只置 `sfx-playback-failed` 或 `playback-blocked`，不清背景。`audio-unavailable` 表示无可用 `Audio`/元素构造失败。可让用户稍后再次点击“开启声音”重试；宿主如需更细错误展示可直接读 `error`，不要静默重试循环或通过定时器再 autoplay。
- **隐藏/恢复**：启用时挂 `document.visibilitychange`；页面 `hidden` 立即暂停所有背景/单次音与淡入定时器，`hiddenSuspended=true` 但 `enabled` 仍为 `true`；恢复 `visible` 用当时最新场景重建/重新启动。`hidden` 状态首次开启只启用不建媒体，回到可见再尝试；若被拒走失败错误码。`disable()` 摘除监听，不会在恢复可见时重新响；`window.blur` 不处理。`playSfx()` 在隐藏状态返回 `false`。
- **生命周期**：浏览器单例懒创建，只创建一次；不要在会话热更新或测试之间泄漏状态。测试可 `new SliceAudioController({ createElement: fakeFactory, storage: fakeStorage })` 并传给 `useSliceAudio(controller)`；宿主热替换若需要可 `dispose()` 旧实例，但下次 `getSliceAudioController()` **不会**知道外部 dispose 而自动重建，这是现有契约；正常生产无需卸载全局控制器。控制器没有音频引擎后台线程或网络请求，只有元素加载静态文件。
- **可访问性**：按钮/滑块用原生语义 + 可见文本 + `aria-pressed`；不要只靠图标或声音区别成功/失败/可用性。音效应是可选增强，状态变化须同时有文本或 ARIA live（由 UI 实现）。避免用声音的唯一差异传达关键内容。减动效与静音分离，不让用户为了少动画而被迫静音。
- **浏览器/格式**：成品循环为 OGG Vorbis 48 kHz stereo，SFX 为 PCM WAV 16-bit 48 kHz mono。现代 Chromium/Firefox/Edge 通常支持；部分 Safari/iOS/旧嵌入 WebView 的 OGG Vorbis 支持依赖版本，加载失败会报 `playback-failed`，本包未附第二容器回退。发布前须在目标浏览器/手机实际确认解码、首手势、`loop` 无缝感与音量；若平台不支持，由宿主/后续版本决定是否重编码同等内容的替代容器并扩展 catalog，而不是假装 WAV 母带已随包交付。未使用 Web Audio、Service Worker、自动下载或 Flash。
- **首次首帧**：首次打开无淡入提示音、无倒计时滴答；只有用户手势后才出现音乐/环境。首次背景从 `volume=0` 经 200 ms 线性淡入到设定通道音量；`disable()` 立即停不等待淡出。资源在首次启用时才加载，网络慢可能延迟；UI 应立即反映 `enabled`，不要阻塞主交互等音频 onLoad。

## 7. 验收清单（集成后）

1. 新开页面不点任何按钮：DevTools Network 无 `/audio/slice-01/` 请求，无 `Audio` 播放，OS 音量表不动，UI 总开关为未开启。刷新后依旧静音。
2. 首次点击“开启声音”：同一点击调用栈内发起播放；无控制台 `NotAllowedError` 未处理拒绝；有声音且按钮状态更新。浏览器阻止时 `enabled=false, error='playback-blocked'`，再次手势可恢复。
3. 调音乐为 0：环境仍在、SFX 仍可响；调环境为 0：BGM/SFX 不变；调 SFX 为 0：新 SFX 请求返回 `false`、BGM 不变。刷新后三条音量保留；总开关仍为关闭，需重新手势。
4. 切 `day-shift ↔ risk-tightening`：各播对应预设；`debrief/ending/night-quiet` 共享 MUS-03 不重启；不出现自动切场景或音频决定流程。
5. 系统开“减少动态效果”：装饰动画停止，音频不被迫静音、不延迟；音频开关也不改变动效偏好。强制静音立即停所有背景与 SFX，已安排的单次音不会随后漏响。
6. 切换标签页/最小化：暂停；返回按最新场景继续（除非已手动关闭）。关闭声音后返回不自动恢复。
7. 从相对子路径部署（GitHub Pages 项目页）：`./audio/slice-01/...` 实际 200 加载且无 404；若站点配置不同 base，以 `import.meta.env.BASE_URL` 构建结果为准。
8. 真正浏览器/设备听审：整体不抢阅读、各事件可辨但不刺耳、循环接缝听不出、不似真实医疗设备报警、不引起催促/惊吓感；音量滑杆的主观响度梯度可用。客观离线验收结果见 [slice01-checks.md](slice01-checks.md)。

## 8. 本包边界与后续责任

- 本包修改范围仅为 `src/audio/slice/**`、`public/audio/slice-01/**`、`docs/audio/**`；App/UI/架构/内容仍归相应 Worker。**控制器的 19 条单元测试与离线校验不能证明宿主 UI 已接线或真实浏览器通过验收**。
- 建议 UI/架构采用的接口就是上面的 `useSliceAudio()` 或 `SliceAudioController`；如需要全局设置抽屉、持久化用户减少动效、路由场景推导、更细的埋点/多标签同步，由宿主在其范围内决定，不改本模块默认静音/手势/独立音量契约即可。
- 无医学、教育、剧情文案；SFX 语义仅作界面表现映射。音频首包完成后如需替换音色/时长，重跑生成器与校验器并同步 catalog/文档；不要手改 OGG/WAV 后保留旧哈希。
