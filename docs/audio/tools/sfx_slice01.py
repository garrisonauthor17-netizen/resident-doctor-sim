"""Slice-01 original short SFX definitions (16 cues, fully procedural, 48 kHz mono).

Each cue is built from additive/mallet-like tones and seeded band-limited noise,
then peak-normalised to a sample-peak target and edge-faded. No samples and no
recordings are used. The exported WAV files are 16-bit PCM mono @ 48 kHz.
"""
from __future__ import annotations

import math
import zlib
from typing import Any, Callable

import numpy as np

from audio_common import SR, db_to_lin, note_to_hz
import synth_core as sc

TWO_PI = 2.0 * math.pi


def seed_of(label: str) -> int:
    return int(zlib.crc32(label.encode("utf-8")) & 0x7FFFFFFF)


def hz(name: str) -> float:
    return note_to_hz(name)


# ---------------------------------------------------------------------------
# Cue sheet (semantics only; no clinical/story content is authored here)
# ---------------------------------------------------------------------------
SFX_SPECS: list[dict[str, Any]] = [
    {
        "id": "SFX-01", "slug": "sfx-01-select", "title": "选择/聚焦", "englishTitle": "Select / Focus",
        "durationMs": 60, "peakDb": -5.2, "fadeInMs": 1.5, "fadeOutMs": 8.0,
        "cue": "选择、聚焦或移动焦点：很短的柔和木质感轻触。",
        "designNotes": "单次圆润木槌轻触 (D5 + 弱 D4 体感)，约 4 ms 轻起音、快速自然衰减，无高频尖峰、无长尾。",
    },
    {
        "id": "SFX-02", "slug": "sfx-02-confirm", "title": "确认/提交", "englishTitle": "Confirm / Submit",
        "durationMs": 220, "peakDb": -4.2, "fadeInMs": 1.0, "fadeOutMs": 6.0,
        "cue": "确认、提交或接受当前操作：柔和木质音色的两音上行。",
        "designNotes": "圆润木槌 A4→D5（D 大调 5→1），间隔约 60 ms；音色偏暗、无铃声长尾，表达完成而非奖赏。",
    },
    {
        "id": "SFX-03", "slug": "sfx-03-cancel", "title": "取消/返回", "englishTitle": "Cancel / Back",
        "durationMs": 150, "peakDb": -5.4, "fadeInMs": 1.0, "fadeOutMs": 8.0,
        "cue": "取消、返回上一步或收起：更轻、更短的两音下行，不伪装失败。",
        "designNotes": "柔和木槌 D5→A4，较 SFX-02 更轻更短，无低音蜂鸣、无否定性粗糙音色。",
    },
    {
        "id": "SFX-04", "slug": "sfx-04-neutral-notice", "title": "中性提示", "englishTitle": "Neutral Notice",
        "durationMs": 260, "peakDb": -4.7, "fadeInMs": 1.0, "fadeOutMs": 8.0,
        "cue": "中性信息提示、一般状态更新：柔和、无方向性的两音提示。",
        "designNotes": "低亮度钢片琴合成音 A4→E5（上行纯五度），起音柔和、衰减短，无重复蜂鸣，区别于确认与告急。",
    },
    {
        "id": "SFX-05", "slug": "sfx-05-page-turn", "title": "翻页/纸卡", "englishTitle": "Page Turn / Paper Card",
        "durationMs": 300, "peakDb": -5.0, "fadeInMs": 2.0, "fadeOutMs": 24.0,
        "cue": "翻页、卡片切换或纸质感界面过渡：原创噪声合成的轻柔纸张摩擦。",
        "designNotes": "700–4000 Hz 带限噪声的三层软包络（主体、低频纸体、末端轻脆），带随机幅度纹理；非录音采样，无元音/人声。",
    },
    {
        "id": "SFX-06", "slug": "sfx-06-time-advance", "title": "时间推进", "englishTitle": "Time Advance",
        "durationMs": 150, "peakDb": -4.9, "fadeInMs": 1.5, "fadeOutMs": 8.0,
        "cue": "时间推进或轻量步进：低中频的柔和一步，而非嘀嗒钟声。",
        "designNotes": "D4 圆润低中频脉冲 + 弱 D3 体感正弦，无高频滴答、无每秒重复；单次短音。",
    },
    {
        "id": "SFX-07", "slug": "sfx-07-check-result", "title": "检查/结果回报", "englishTitle": "Check Result",
        "durationMs": 380, "peakDb": -4.2, "fadeInMs": 1.0, "fadeOutMs": 10.0,
        "cue": "检查动作完成或结果回报：三音上行的柔和小槌音，信息明确、不作好坏评判。",
        "designNotes": "圆润木槌 F#4→A4→D5（D 大调 3-5-1），间隔约 70 ms；最后一个音略长以表示信息落定。",
    },
    {
        "id": "SFX-08", "slug": "sfx-08-consult-request", "title": "发起会诊/求助", "englishTitle": "Consult Request",
        "durationMs": 360, "peakDb": -4.5, "fadeInMs": 1.0, "fadeOutMs": 10.0,
        "cue": "发起会诊或求助：温暖的开放五度触感，中性且被支持，不是弱者错误音。",
        "designNotes": "毡感键盘 D4 长触 + 其上轻柔 A4 木槌回响，开放五度；无上升警报、无呼叫铃音色，音量与普通回报相近。",
    },
    {
        "id": "SFX-09", "slug": "sfx-09-receipt-ack", "title": "接收确认回执", "englishTitle": "Receipt Acknowledged",
        "durationMs": 200, "peakDb": -4.8, "fadeInMs": 1.0, "fadeOutMs": 5.0,
        "cue": "收到、已递交或回执确认：短促、轻盈的两音回应。",
        "designNotes": "低亮度钢片琴 E5→A5，约 55 ms 间隔，短衰减，无长余音、无重复提示；与 SFX-08 的求助语义区分。",
    },
    {
        "id": "SFX-10", "slug": "sfx-10-handover-complete", "title": "交接完成/归档", "englishTitle": "Handover Complete / Filed",
        "durationMs": 480, "peakDb": -3.8, "fadeInMs": 1.0, "fadeOutMs": 10.0,
        "cue": "交接完成或归档：三音落定的小乐句，有完成感但不庆祝、不煽情。",
        "designNotes": "毡感键盘 G4→A4→D5（D 大调 4-5-1 延续到主音），底部轻叠 D4 木槌体感，末音延长自然衰减。",
    },
    {
        "id": "SFX-11", "slug": "sfx-11-clue-noticed", "title": "线索被注意", "englishTitle": "Clue Noticed",
        "durationMs": 420, "peakDb": -4.4, "fadeInMs": 1.0, "fadeOutMs": 10.0,
        "cue": "注意到细节、线索或可供追问的要点：轻轻亮起的主题动机片段与一丝纸张气息。",
        "designNotes": "钢片琴片段 A4→D5→E5（主题动机 5-1-2），低亮度、非持续高音；开头极轻的纸感噪声只做质地，不抢注意。",
    },
    {
        "id": "SFX-12", "slug": "sfx-12-reassess-reminder", "title": "需复评提示", "englishTitle": "Reassess Reminder",
        "durationMs": 480, "peakDb": -4.6, "fadeInMs": 1.0, "fadeOutMs": 10.0,
        "cue": "提示需要回看、复评或再次确认：柔和的来回两音，不催促、不制造焦虑。",
        "designNotes": "毡感键盘 A4→B4→A4，先上行再回落形成“回看”轮廓；无重复警报、无低频轰鸣，峰值低于一般确认音。",
    },
    {
        "id": "SFX-13", "slug": "sfx-13-unavailable", "title": "当前不可用", "englishTitle": "Unavailable",
        "durationMs": 200, "peakDb": -5.6, "fadeInMs": 1.5, "fadeOutMs": 8.0,
        "cue": "当前不可用或条件未满足：低中频、柔和的轻声“压住”，不是错误蜂鸣或惩罚音。",
        "designNotes": "E3→D3 两个极短、低亮度的圆润低中频触音；无蜂鸣、无粗糙方波、无突然增大；全套 SFX 中峰值最低。",
    },
    {
        "id": "SFX-14", "slug": "sfx-14-critical-time-window", "title": "危急升级/时间窗告急", "englishTitle": "Time Window Narrowing",
        "durationMs": 620, "peakDb": -3.3, "fadeInMs": 1.0, "fadeOutMs": 18.0,
        "cue": "时间窗收紧、需要优先关注：比普通提示更清晰、低中频更有分量，但仍圆润、不尖刺、不突然最大化。",
        "designNotes": "毡感键盘 G4→B4→D5（G 大三和弦分解，低中频支撑更足）+ 底部 D4/A4 软支撑；全套 SFX 中峰值最高 (-3.3 dBFS) 但仍在安全区，无高频报警尖峰、无重复抢救设备节奏。",
    },
    {
        "id": "SFX-15", "slug": "sfx-15-review-enter", "title": "科普/复盘进入", "englishTitle": "Enter Review",
        "durationMs": 420, "peakDb": -4.6, "fadeInMs": 1.0, "fadeOutMs": 10.0,
        "cue": "进入科普或复盘空间：与 MUS-03 同源的温暖毡感键盘动机片段，引导进入平静的回顾。",
        "designNotes": "毡感键盘 A4→D5→F#5（主题动机 5-1-3），柔和上行；音色与 MUS-03 主奏一致，速度自由无拍点。",
    },
    {
        "id": "SFX-16", "slug": "sfx-16-review-complete", "title": "完成/收束", "englishTitle": "Review Complete",
        "durationMs": 760, "peakDb": -3.7, "fadeInMs": 1.0, "fadeOutMs": 20.0,
        "cue": "完成回顾或结束一节内容：温暖、完整但不评判好坏的收束和弦；只确认内容闭环。",
        "designNotes": "毡感键盘 A4→D5→F#5 引出 D 大调加九和弦的柔和落定 (D4/A4/D5/F#5)，自然衰减约 0.7 s；无胜利号角、无奖赏音效或过度明亮高频。",
    },
]

SPEC_BY_ID: dict[str, dict[str, Any]] = {s["id"]: s for s in SFX_SPECS}


# ---------------------------------------------------------------------------
# Building blocks
# ---------------------------------------------------------------------------
def soft_tone(
    f0: float,
    dur: float,
    *,
    amp: float = 1.0,
    f1: float | None = None,
    attack: float = 0.012,
    release: float = 0.08,
    decay: float | None = None,
    partials: tuple[tuple[float, float], ...] = ((1.0, 1.0),),
    seed: int = 0,
    sr: int = SR,
) -> np.ndarray:
    """Smooth gated tone with optional exponential pitch glide and additive partials."""
    n = max(8, int(round(dur * sr)))
    t = np.arange(n, dtype=np.float64) / sr
    if f1 is not None and f1 != f0:
        k = math.log(f1 / f0)
        phase = TWO_PI * f0 * dur / k * (np.exp(k * t / dur) - 1.0)
    else:
        phase = TWO_PI * f0 * t
    rng = np.random.default_rng(seed)
    sig = np.zeros(n, dtype=np.float64)
    for ratio, weight in partials:
        if f0 * ratio > 0.44 * sr:
            continue
        sig += weight * np.sin(ratio * phase + rng.uniform(-0.25, 0.25))
    env = sc.sin2_in_out(n, attack, release)
    if decay is not None:
        env *= np.exp(-t / decay)
    return (sig * env * amp).astype(np.float64)


def noise_burst(
    dur: float,
    f_lo: float,
    f_hi: float,
    *,
    seed: int,
    amp: float = 1.0,
    slope_db_oct: float = -3.0,
    attack: float = 0.02,
    release: float = 0.05,
    decay: float | None = None,
    flutter: float = 0.0,
) -> np.ndarray:
    """Seeded band-limited noise burst with smooth edges and optional amplitude flutter."""
    n = max(16, int(round(dur * SR)))
    rng = np.random.default_rng(seed)
    x = sc.shaped_noise(n, rng, f_lo, f_hi, slope_db_oct=slope_db_oct, sr=SR)
    t = np.arange(n, dtype=np.float64) / SR
    env = sc.sin2_in_out(n, attack, release)
    if decay is not None:
        env *= np.exp(-t / decay)
    if flutter:
        slow = sc.shaped_noise(n, rng, 18.0, 70.0, normalize_rms=True, sr=SR)
        env *= np.clip(1.0 + flutter * slow, 0.10, 2.0)
    return (x * env * amp).astype(np.float64)


class SfxBuffer:
    def __init__(self, duration_ms: int):
        self.duration_ms = duration_ms
        self.n = int(round(duration_ms * SR / 1000.0))
        self.buf = np.zeros(self.n, dtype=np.float64)

    def add(self, sig: np.ndarray, start_ms: float = 0.0, gain: float = 1.0) -> None:
        if sig.ndim == 2:
            sig = sig.mean(axis=1)
        start = int(round(start_ms * SR / 1000.0))
        if start >= self.n:
            return
        m = min(len(sig), self.n - start)
        if m > 0:
            self.buf[start:start + m] += sig[:m] * gain

    def finish(self, spec: dict[str, Any]) -> np.ndarray:
        x = self.buf.copy()
        x -= float(np.mean(x))
        n = len(x)
        a = max(0, min(n, int(round(spec["fadeInMs"] * SR / 1000.0))))
        r = max(0, min(n, int(round(spec["fadeOutMs"] * SR / 1000.0))))
        if a > 0:
            x[:a] *= 0.5 - 0.5 * np.cos(np.linspace(0.0, math.pi, a))
        if r > 0:
            x[n - r:] *= 0.5 + 0.5 * np.cos(np.linspace(0.0, math.pi, r))
        peak = float(np.max(np.abs(x)))
        if peak <= 0.0:
            raise RuntimeError(f"empty SFX {spec['id']}")
        x *= db_to_lin(spec["peakDb"]) / peak
        return x.astype(np.float32)


# ---------------------------------------------------------------------------
# Individual cues
# ---------------------------------------------------------------------------
def render_01_select(spec: dict[str, Any]) -> np.ndarray:
    b = SfxBuffer(spec["durationMs"])
    b.add(sc.round_pluck(hz("D5"), 0.040, amp=1.0, bright=0.34, decay=0.036, attack=0.004,
                         release=0.017, mono=True, noise_amt=0.007, seed=seed_of("SFX-01-main")), 0.0)
    b.add(sc.round_pluck(hz("D4"), 0.035, amp=0.26, bright=0.22, decay=0.030, attack=0.004,
                         release=0.015, mono=True, noise_amt=0.006, seed=seed_of("SFX-01-body")), 0.0)
    return b.finish(spec)


def render_02_confirm(spec: dict[str, Any]) -> np.ndarray:
    b = SfxBuffer(spec["durationMs"])
    b.add(sc.round_pluck(hz("A4"), 0.052, amp=0.76, bright=0.32, decay=0.080, attack=0.004,
                         release=0.070, mono=True, noise_amt=0.011, seed=seed_of("SFX-02-a")), 0.0)
    b.add(sc.round_pluck(hz("D5"), 0.072, amp=1.0, bright=0.33, decay=0.092, attack=0.004,
                         release=0.074, mono=True, noise_amt=0.011, seed=seed_of("SFX-02-b")), 60.0)
    return b.finish(spec)


def render_03_cancel(spec: dict[str, Any]) -> np.ndarray:
    b = SfxBuffer(spec["durationMs"])
    b.add(sc.round_pluck(hz("D5"), 0.040, amp=0.82, bright=0.27, decay=0.060, attack=0.004,
                         release=0.058, mono=True, noise_amt=0.007, seed=seed_of("SFX-03-a")), 0.0)
    b.add(sc.round_pluck(hz("A4"), 0.050, amp=1.0, bright=0.25, decay=0.068, attack=0.005,
                         release=0.054, mono=True, noise_amt=0.007, seed=seed_of("SFX-03-b")), 38.0)
    return b.finish(spec)


def render_04_neutral_notice(spec: dict[str, Any]) -> np.ndarray:
    b = SfxBuffer(spec["durationMs"])
    b.add(sc.celesta_voice(hz("A4"), 0.095, amp=0.76, bright=0.28, decay=0.16, release=0.10,
                           mono=True, noise_amt=0.005, seed=seed_of("SFX-04-a")), 0.0)
    b.add(sc.celesta_voice(hz("E5"), 0.080, amp=0.92, bright=0.26, decay=0.16, release=0.080,
                           mono=True, noise_amt=0.005, seed=seed_of("SFX-04-b")), 95.0)
    return b.finish(spec)


def render_05_page_turn(spec: dict[str, Any]) -> np.ndarray:
    b = SfxBuffer(spec["durationMs"])
    b.add(noise_burst(0.100, 260.0, 800.0, seed=seed_of("SFX-05-body"), amp=0.28, slope_db_oct=-3.5,
                      attack=0.018, release=0.045, decay=0.08), 8.0)
    b.add(noise_burst(0.210, 850.0, 3400.0, seed=seed_of("SFX-05-main"), amp=0.90, slope_db_oct=-3.0,
                      attack=0.025, release=0.075, decay=0.09, flutter=0.55), 12.0)
    b.add(noise_burst(0.065, 1700.0, 4300.0, seed=seed_of("SFX-05-edge"), amp=0.24, slope_db_oct=-4.0,
                      attack=0.012, release=0.035, decay=0.06, flutter=0.4), 155.0)
    return b.finish(spec)


def render_06_time_advance(spec: dict[str, Any]) -> np.ndarray:
    b = SfxBuffer(spec["durationMs"])
    b.add(sc.round_pluck(hz("D4"), 0.080, amp=1.0, bright=0.22, decay=0.062, attack=0.008,
                         release=0.055, mono=True, noise_amt=0.005, seed=seed_of("SFX-06-main")), 0.0)
    b.add(soft_tone(hz("D3"), 0.105, amp=0.20, attack=0.018, release=0.045, decay=0.085,
                    partials=((1.0, 1.0), (2.0, 0.08)), seed=seed_of("SFX-06-body")), 0.0)
    return b.finish(spec)


def render_07_check_result(spec: dict[str, Any]) -> np.ndarray:
    b = SfxBuffer(spec["durationMs"])
    b.add(sc.round_pluck(hz("F#4"), 0.050, amp=0.78, bright=0.32, decay=0.085, attack=0.004,
                         release=0.068, mono=True, noise_amt=0.011, seed=seed_of("SFX-07-a")), 0.0)
    b.add(sc.round_pluck(hz("A4"), 0.052, amp=0.88, bright=0.32, decay=0.090, attack=0.004,
                         release=0.070, mono=True, noise_amt=0.011, seed=seed_of("SFX-07-b")), 68.0)
    b.add(sc.round_pluck(hz("D5"), 0.135, amp=1.0, bright=0.34, decay=0.165, attack=0.004,
                         release=0.085, mono=True, noise_amt=0.011, seed=seed_of("SFX-07-c")), 140.0)
    return b.finish(spec)


def render_08_consult_request(spec: dict[str, Any]) -> np.ndarray:
    b = SfxBuffer(spec["durationMs"])
    b.add(sc.felt_keys(hz("D4"), 0.230, amp=0.90, bright=0.44, decay=0.34, release=0.110,
                       mono=True, noise_amt=0.020, seed=seed_of("SFX-08-d4")), 0.0)
    b.add(sc.round_pluck(hz("A4"), 0.080, amp=0.38, bright=0.28, decay=0.125, attack=0.008,
                         release=0.100, mono=True, noise_amt=0.008, seed=seed_of("SFX-08-a4")), 115.0)
    return b.finish(spec)


def render_09_receipt_ack(spec: dict[str, Any]) -> np.ndarray:
    b = SfxBuffer(spec["durationMs"])
    b.add(sc.celesta_voice(hz("E5"), 0.050, amp=0.80, bright=0.33, decay=0.11, release=0.070,
                           mono=True, noise_amt=0.005, seed=seed_of("SFX-09-a")), 0.0)
    b.add(sc.celesta_voice(hz("A5"), 0.065, amp=0.92, bright=0.30, decay=0.145, release=0.070,
                           mono=True, noise_amt=0.005, seed=seed_of("SFX-09-b")), 55.0)
    return b.finish(spec)


def render_10_handover_complete(spec: dict[str, Any]) -> np.ndarray:
    b = SfxBuffer(spec["durationMs"])
    b.add(sc.felt_keys(hz("G4"), 0.095, amp=0.78, bright=0.45, decay=0.24, release=0.085,
                       mono=True, noise_amt=0.022, seed=seed_of("SFX-10-g4")), 0.0)
    b.add(sc.felt_keys(hz("A4"), 0.095, amp=0.86, bright=0.45, decay=0.25, release=0.085,
                       mono=True, noise_amt=0.022, seed=seed_of("SFX-10-a4")), 70.0)
    b.add(sc.round_pluck(hz("D4"), 0.220, amp=0.26, bright=0.24, decay=0.30, attack=0.012,
                         release=0.100, mono=True, noise_amt=0.008, seed=seed_of("SFX-10-d4")), 145.0)
    b.add(sc.felt_keys(hz("D5"), 0.220, amp=1.0, bright=0.48, decay=0.34, release=0.105,
                       mono=True, noise_amt=0.022, seed=seed_of("SFX-10-d5")), 145.0)
    return b.finish(spec)


def render_11_clue_noticed(spec: dict[str, Any]) -> np.ndarray:
    b = SfxBuffer(spec["durationMs"])
    b.add(noise_burst(0.035, 1300.0, 3600.0, seed=seed_of("SFX-11-paper"), amp=0.05, slope_db_oct=-4.0,
                      attack=0.004, release=0.020, decay=0.025), 3.0)
    b.add(sc.celesta_voice(hz("A4"), 0.080, amp=0.75, bright=0.42, decay=0.20, release=0.072,
                           mono=True, noise_amt=0.006, seed=seed_of("SFX-11-a4")), 0.0)
    b.add(sc.celesta_voice(hz("D5"), 0.080, amp=0.86, bright=0.42, decay=0.22, release=0.072,
                           mono=True, noise_amt=0.006, seed=seed_of("SFX-11-d5")), 75.0)
    b.add(sc.celesta_voice(hz("E5"), 0.140, amp=1.0, bright=0.40, decay=0.30, release=0.080,
                           mono=True, noise_amt=0.006, seed=seed_of("SFX-11-e5")), 145.0)
    return b.finish(spec)


def render_12_reassess_reminder(spec: dict[str, Any]) -> np.ndarray:
    b = SfxBuffer(spec["durationMs"])
    b.add(sc.felt_keys(hz("A4"), 0.078, amp=0.74, bright=0.44, decay=0.28, release=0.078,
                       mono=True, noise_amt=0.020, seed=seed_of("SFX-12-a1")), 0.0)
    b.add(sc.felt_keys(hz("B4"), 0.080, amp=0.82, bright=0.44, decay=0.30, release=0.078,
                       mono=True, noise_amt=0.020, seed=seed_of("SFX-12-b4")), 85.0)
    b.add(sc.felt_keys(hz("A4"), 0.160, amp=1.0, bright=0.44, decay=0.40, release=0.090,
                       mono=True, noise_amt=0.020, seed=seed_of("SFX-12-a2")), 200.0)
    return b.finish(spec)


def render_13_unavailable(spec: dict[str, Any]) -> np.ndarray:
    b = SfxBuffer(spec["durationMs"])
    b.add(sc.round_pluck(hz("E3"), 0.070, amp=0.82, bright=0.16, decay=0.075, attack=0.012,
                         release=0.055, mono=True, noise_amt=0.006, seed=seed_of("SFX-13-e3")), 0.0)
    b.add(sc.round_pluck(hz("D3"), 0.070, amp=0.96, bright=0.14, decay=0.080, attack=0.012,
                         release=0.060, mono=True, noise_amt=0.006, seed=seed_of("SFX-13-d3")), 55.0)
    return b.finish(spec)


def render_14_critical_time_window(spec: dict[str, Any]) -> np.ndarray:
    b = SfxBuffer(spec["durationMs"])
    b.add(sc.round_pluck(hz("D4"), 0.155, amp=0.42, bright=0.24, decay=0.20, attack=0.012,
                         release=0.120, mono=True, noise_amt=0.010, seed=seed_of("SFX-14-d4")), 0.0)
    b.add(sc.felt_keys(hz("G4"), 0.092, amp=0.85, bright=0.48, decay=0.30, release=0.080,
                       mono=True, noise_amt=0.024, seed=seed_of("SFX-14-g4")), 0.0)
    b.add(sc.felt_keys(hz("B4"), 0.090, amp=0.92, bright=0.48, decay=0.32, release=0.080,
                       mono=True, noise_amt=0.024, seed=seed_of("SFX-14-b4")), 105.0)
    b.add(sc.felt_keys(hz("A4"), 0.232, amp=0.46, bright=0.46, decay=0.42, release=0.133,
                       mono=True, noise_amt=0.022, seed=seed_of("SFX-14-a4")), 215.0)
    b.add(sc.felt_keys(hz("D5"), 0.232, amp=1.0, bright=0.50, decay=0.42, release=0.133,
                       mono=True, noise_amt=0.024, seed=seed_of("SFX-14-d5")), 215.0)
    return b.finish(spec)


def render_15_review_enter(spec: dict[str, Any]) -> np.ndarray:
    b = SfxBuffer(spec["durationMs"])
    b.add(sc.felt_keys(hz("A4"), 0.082, amp=0.76, bright=0.49, decay=0.25, release=0.074,
                       mono=True, noise_amt=0.021, seed=seed_of("SFX-15-a4")), 0.0)
    b.add(sc.felt_keys(hz("D5"), 0.082, amp=0.88, bright=0.49, decay=0.27, release=0.074,
                       mono=True, noise_amt=0.021, seed=seed_of("SFX-15-d5")), 75.0)
    b.add(sc.felt_keys(hz("F#5"), 0.158, amp=1.0, bright=0.50, decay=0.40, release=0.080,
                       mono=True, noise_amt=0.021, seed=seed_of("SFX-15-fs5")), 155.0)
    return b.finish(spec)


def render_16_review_complete(spec: dict[str, Any]) -> np.ndarray:
    b = SfxBuffer(spec["durationMs"])
    # gentle lead-in quoting the motif (5-1-3)
    b.add(sc.felt_keys(hz("A4"), 0.092, amp=0.70, bright=0.48, decay=0.32, release=0.074,
                       mono=True, noise_amt=0.021, seed=seed_of("SFX-16-a4")), 0.0)
    b.add(sc.felt_keys(hz("D5"), 0.092, amp=0.82, bright=0.48, decay=0.34, release=0.074,
                       mono=True, noise_amt=0.021, seed=seed_of("SFX-16-d5")), 85.0)
    b.add(sc.felt_keys(hz("F#5"), 0.096, amp=0.74, bright=0.48, decay=0.36, release=0.074,
                       mono=True, noise_amt=0.021, seed=seed_of("SFX-16-fs5")), 170.0)
    # warm Dadd9-ish resolution, no bright upper add-ons
    for i, (pitch, amp, decay) in enumerate([("D4", 0.62, 0.55), ("A4", 0.46, 0.55), ("D5", 0.66, 0.52), ("F#5", 0.32, 0.50)]):
        b.add(sc.felt_keys(hz(pitch), 0.295, amp=amp, bright=0.47, decay=decay, release=0.138,
                           mono=True, noise_amt=0.022, seed=seed_of(f"SFX-16-chord-{i}")), 260.0)
    return b.finish(spec)


_RENDERERS: dict[str, Callable[[dict[str, Any]], np.ndarray]] = {
    "SFX-01": render_01_select,
    "SFX-02": render_02_confirm,
    "SFX-03": render_03_cancel,
    "SFX-04": render_04_neutral_notice,
    "SFX-05": render_05_page_turn,
    "SFX-06": render_06_time_advance,
    "SFX-07": render_07_check_result,
    "SFX-08": render_08_consult_request,
    "SFX-09": render_09_receipt_ack,
    "SFX-10": render_10_handover_complete,
    "SFX-11": render_11_clue_noticed,
    "SFX-12": render_12_reassess_reminder,
    "SFX-13": render_13_unavailable,
    "SFX-14": render_14_critical_time_window,
    "SFX-15": render_15_review_enter,
    "SFX-16": render_16_review_complete,
}


def render_sfx(sfx_id: str) -> np.ndarray:
    """Return final peak-normalised mono float32 buffer for a cue id (e.g. 'SFX-01')."""
    if sfx_id not in _RENDERERS:
        raise KeyError(sfx_id)
    return _RENDERERS[sfx_id](SPEC_BY_ID[sfx_id])


if __name__ == "__main__":
    # Quick solo audition helper: write all SFX to a directory without touching manifest.
    import argparse
    import sys
    from pathlib import Path
    import soundfile as sf

    parser = argparse.ArgumentParser()
    parser.add_argument("--out-dir", type=Path, default=Path("sfx-preview"))
    args = parser.parse_args()
    args.out_dir.mkdir(parents=True, exist_ok=True)
    for s in SFX_SPECS:
        sig = render_sfx(s["id"])
        sf.write(str(args.out_dir / f"{s['slug']}.wav"), sig, SR, subtype="PCM_16", format="WAV")
        print(s["id"], s["slug"], f"{len(sig) / SR * 1000:.0f} ms", s["peakDb"], "dBFS target")
