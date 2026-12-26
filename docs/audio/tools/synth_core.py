"""Pure-Python synthesis voices and circular DSP helpers for slice-01 audio.

Everything here is deterministic and generated from math + seeded PRNG noise.
No sample playback, no recordings, no external media.
"""
from __future__ import annotations

import math
from typing import Iterable, Sequence

import numpy as np
from scipy import signal

from audio_common import SR, note_to_hz

TWO_PI = 2.0 * math.pi
F32 = np.float64


# ---------------------------------------------------------------------------
# Small helpers
# ---------------------------------------------------------------------------

def pan_gains(pan: float) -> tuple[float, float]:
    pan = float(np.clip(pan, -1.0, 1.0))
    theta = (pan + 1.0) * math.pi / 4.0
    return math.cos(theta), math.sin(theta)


def sin2_in_out(n: int, attack_s: float, release_s: float, sr: int = SR) -> np.ndarray:
    """Smooth raised-cosine envelope that is exactly zero at both ends."""
    env = np.ones(n, dtype=F32)
    a = int(round(attack_s * sr))
    r = int(round(release_s * sr))
    a = max(0, min(a, n))
    r = max(0, min(r, n))
    if a > 0:
        env[:a] *= 0.5 - 0.5 * np.cos(np.linspace(0.0, math.pi, a, dtype=F32))
    if r > 0:
        env[n - r:] *= 0.5 + 0.5 * np.cos(np.linspace(0.0, math.pi, r, dtype=F32))
    return env


def add_circular(dst: np.ndarray, sig: np.ndarray, start_sample: int, gain: float = 1.0) -> None:
    """Wrap-add a finite event into a circular stereo loop buffer (N, 2)."""
    n_loop = dst.shape[0]
    if sig.ndim == 1:
        sig = np.stack([sig, sig], axis=1)
    if sig.shape[0] > n_loop:
        raise ValueError("event longer than loop; use circular_convolution for beds")
    idx = (int(start_sample) + np.arange(sig.shape[0])) % n_loop
    # Events are shorter than the loop, so modulo indices are unique.
    dst[idx] += sig * gain


def add_linear(dst: np.ndarray, sig: np.ndarray, start_sample: int, gain: float = 1.0) -> None:
    """Clip-add a finite event into a linear buffer (mono or stereo)."""
    if start_sample >= len(dst):
        return
    if sig.ndim == 2 and dst.ndim == 1:
        sig = sig.mean(axis=1)
    n = min(len(sig), len(dst) - max(0, start_sample))
    if n <= 0:
        return
    dst[start_sample:start_sample + n] += sig[:n] * gain


# ---------------------------------------------------------------------------
# Noise & circular frequency-domain processing
# ---------------------------------------------------------------------------

def shaped_noise(
    n: int,
    rng: np.random.Generator,
    f_lo: float,
    f_hi: float,
    *,
    slope_db_oct: float = 0.0,
    order_lo: int = 2,
    order_hi: int = 2,
    normalize_rms: bool = True,
    sr: int = SR,
) -> np.ndarray:
    """Band-limited, slope-shaped noise generated in the frequency domain.

    Because the random spectrum is transformed with an n-point inverse FFT,
    the result is periodic over n samples (wrap-friendly for seamless beds).
    """
    if n <= 0:
        raise ValueError("n must be positive")
    w = rng.standard_normal(n).astype(F32)
    spec = np.fft.rfft(w)
    f = np.fft.rfftfreq(n, 1.0 / sr)
    mag = np.zeros_like(f)
    m = f > 0
    ff = f[m]
    shape = np.ones_like(ff)
    if slope_db_oct != 0.0:
        shape *= (ff / 1000.0) ** (slope_db_oct / 6.020599913279624)
    if f_lo and f_lo > 0:
        shape *= 1.0 / np.sqrt(1.0 + (f_lo / ff) ** (2 * order_lo))
    if f_hi and f_hi > 0:
        shape *= 1.0 / np.sqrt(1.0 + (ff / f_hi) ** (2 * order_hi))
    mag[m] = shape
    x = np.fft.irfft(spec * mag, n=n)
    if normalize_rms:
        rms = float(np.sqrt(np.mean(x * x)))
        if rms > 0:
            x = x / rms
    return x.astype(F32)


def circular_stereo_air(
    n_loop: int,
    seed: int,
    f_lo: float,
    f_hi: float,
    *,
    slope_db_oct: float = -3.0,
    side_mix: float = 0.6,
    sr: int = SR,
) -> np.ndarray:
    """Normalised stereo noise bed, periodic over n_loop, bass kept near-mono."""
    rng = np.random.default_rng(seed)
    mid = shaped_noise(n_loop, rng, f_lo, f_hi, slope_db_oct=slope_db_oct, sr=sr)
    side_lo = max(f_lo, 140.0) if f_lo < 140.0 else f_lo
    side = shaped_noise(n_loop, rng, side_lo, f_hi, slope_db_oct=slope_db_oct, sr=sr)
    left = mid + side_mix * side
    right = mid - side_mix * side
    out = np.stack([left, right], axis=1)
    rms = float(np.sqrt(np.mean(out * out)))
    return out / max(rms, 1e-12)


def fft_eq(x: np.ndarray, *, hp_hz: float | None = None, lp_hz: float | None = None, order: int = 2) -> np.ndarray:
    """Zero-phase circular high/low-pass, preserving loop seam continuity."""
    n = x.shape[0]
    f = np.fft.rfftfreq(n, 1.0 / SR)
    response = np.ones_like(f)
    if hp_hz:
        response *= 1.0 / np.sqrt(1.0 + (hp_hz / np.maximum(f, 1e-9)) ** (2 * order))
        response[0] = 0.0
    if lp_hz:
        response *= 1.0 / np.sqrt(1.0 + (f / lp_hz) ** (2 * order))
    spec = np.fft.rfft(x, axis=0)
    if x.ndim == 2:
        spec = spec * response[:, None]
    else:
        spec = spec * response
    return np.fft.irfft(spec, n=n, axis=0).astype(F32)


def circular_convolve(src: np.ndarray, ir: np.ndarray) -> np.ndarray:
    """Circular convolution of stereo loop src (N,2) with stereo IR (M,2)."""
    n = src.shape[0]
    if ir.ndim == 1:
        ir = np.stack([ir, ir], axis=1)
    ir_spec = np.fft.rfft(ir, n=n, axis=0)
    src_spec = np.fft.rfft(src, axis=0)
    return np.fft.irfft(src_spec * ir_spec, n=n, axis=0).astype(F32)


def linear_convolve(src: np.ndarray, ir: np.ndarray) -> np.ndarray:
    """Non-circular stereo convolution for one-shot SFX tails."""
    if src.ndim == 1:
        src = np.stack([src, src], axis=1)
    if ir.ndim == 1:
        ir = np.stack([ir, ir], axis=1)
    return np.stack(
        [signal.fftconvolve(src[:, c], ir[:, c], mode="full") for c in range(src.shape[1])],
        axis=1,
    )


def make_reverb_ir(
    *,
    t60_s: float = 2.2,
    predelay_ms: float = 22.0,
    lowpass_hz: float = 4800.0,
    highpass_hz: float = 140.0,
    seed: int = 1,
    width: float = 1.0,
    sr: int = SR,
) -> np.ndarray:
    """Synthetic diffuse reverb impulse response (decaying shaped noise).

    Energy-normalised per channel so that ``wet`` behaves like an RMS ratio.
    """
    rng = np.random.default_rng(seed)
    n_decay = int(round(t60_s * sr))
    t = np.arange(n_decay, dtype=F32) / sr
    env = 10.0 ** (-3.0 * t / t60_s)  # -60 dB at t60
    out = np.zeros((n_decay, 2), dtype=F32)
    for c in range(2):
        x = shaped_noise(n_decay, rng, highpass_hz, lowpass_hz, slope_db_oct=-0.8, sr=sr)
        x *= env
        # tiny fade-in avoids a hard front edge; predelay gives diffusion onset
        fade = int(0.004 * sr)
        x[:fade] *= np.linspace(0.0, 1.0, fade, dtype=F32)
        out[:, c] = x
    # width < 1 folds a little of the opposite channel for a narrower image
    if width < 1.0:
        mid = (out[:, 0] + out[:, 1]) * 0.5
        out = mid[:, None] + (out - mid[:, None]) * width
    pd = int(round(predelay_ms / 1000.0 * sr))
    if pd > 0:
        out = np.concatenate([np.zeros((pd, 2), dtype=F32), out], axis=0)
    for c in range(2):
        e = float(np.sqrt(np.sum(out[:, c] ** 2)))
        out[:, c] /= max(e, 1e-12)
    return out


def add_reverb_circular(dry: np.ndarray, ir: np.ndarray, wet: float) -> np.ndarray:
    return dry + wet * circular_convolve(dry, ir)


# ---------------------------------------------------------------------------
# Additive pad / bass / reed
# ---------------------------------------------------------------------------

def soft_pad(
    freq: float,
    dur: float,
    amp: float = 1.0,
    *,
    attack: float = 1.2,
    release: float = 2.0,
    bright: float = 0.48,
    detune_cents: float = 4.0,
    pan: float = 0.0,
    seed: int = 0,
    lfo_depth: float = 0.04,
    sr: int = SR,
) -> np.ndarray:
    """Warm additive pad. Returns stereo (n,2) with smooth zero ends."""
    n = int(round(dur * sr))
    if attack + release >= dur:
        raise ValueError("pad attack+release must be shorter than duration")
    t = np.arange(n, dtype=F32) / sr
    rng = np.random.default_rng(seed)
    env = sin2_in_out(n, attack, release, sr)
    out = np.zeros((n, 2), dtype=F32)
    sub_weights = (0.34, 0.32, 0.34)
    sub_offsets = (-detune_cents, 0.0, detune_cents)
    sub_pans = (-0.32, 0.0, 0.32)
    for vi in range(3):
        fv = freq * 2.0 ** (sub_offsets[vi] / 1200.0)
        g_l, g_r = pan_gains(float(np.clip(pan + sub_pans[vi], -1.0, 1.0)))
        sig = np.zeros(n, dtype=F32)
        phase0 = rng.uniform(0.0, TWO_PI)
        for h in range(1, 7):
            ah = (1.0 / h) * (bright ** (h - 1))
            if ah < 0.0035:
                break
            lfo_rate = rng.uniform(0.06, 0.22)
            lfo_phase = rng.uniform(0.0, TWO_PI)
            phase = phase0 * h + rng.uniform(-0.6, 0.6)
            lfo = 1.0 + lfo_depth * np.cos(TWO_PI * lfo_rate * t + lfo_phase)
            sig += ah * np.sin(TWO_PI * fv * h * t + phase) * lfo
        sig *= env * (amp * sub_weights[vi])
        out[:, 0] += sig * g_l
        out[:, 1] += sig * g_r
    return out


def soft_bass(
    freq: float,
    gate: float,
    amp: float = 1.0,
    *,
    attack: float = 0.04,
    release: float = 0.25,
    bright: float = 0.28,
    pan: float = 0.0,
    seed: int = 0,
    sr: int = SR,
) -> np.ndarray:
    """Sustained round low tone with soft edges (stereo)."""
    total = gate + release
    n = int(round(total * sr))
    t = np.arange(n, dtype=F32) / sr
    rng = np.random.default_rng(seed)
    env = np.ones(n, dtype=F32)
    a = max(1, int(round(attack * sr)))
    env[:a] = 0.5 - 0.5 * np.cos(np.linspace(0.0, math.pi, a, dtype=F32))
    r = max(1, int(round(release * sr)))
    r = min(r, n)
    env[n - r:] *= 0.5 + 0.5 * np.cos(np.linspace(0.0, math.pi, r, dtype=F32))
    # slow amplitude breathing, low depth
    env *= 1.0 + 0.05 * np.sin(TWO_PI * 0.17 * t + rng.uniform(0.0, TWO_PI))
    out = np.zeros((n, 2), dtype=F32)
    weights = [1.0, 0.24 * bright / 0.28, 0.07 * (bright / 0.28) ** 2, 0.025 * (bright / 0.28) ** 3]
    for cents, pan_off, w in [(-1.7, -0.16, 0.5), (1.7, 0.16, 0.5)]:
        fv = freq * 2.0 ** (cents / 1200.0)
        sig = np.zeros(n, dtype=F32)
        for h, wh in enumerate(weights, start=1):
            if wh < 0.002 or fv * h > 0.45 * sr:
                continue
            sig += wh * np.sin(TWO_PI * fv * h * t * (1.0 + 0.0002 * (h - 1)) + rng.uniform(0.0, TWO_PI))
            if h > 1:
                sig += 0.25 * wh * np.sin(TWO_PI * 2.0 * fv * h * t + rng.uniform(0.0, TWO_PI))
        g_l, g_r = pan_gains(float(np.clip(pan + pan_off, -1.0, 1.0)))
        out[:, 0] += sig * env * amp * w * g_l
        out[:, 1] += sig * env * amp * w * g_r
    return out


def soft_reed(
    freq: float,
    gate: float,
    amp: float = 1.0,
    *,
    bright: float = 0.52,
    pan: float = 0.0,
    seed: int = 0,
    attack: float = 0.09,
    release: float = 0.22,
    vib_cents: float = 3.2,
    vib_rate: float = 4.4,
    breath: float = 0.012,
    sr: int = SR,
) -> np.ndarray:
    """Hollow, clarinet-ish soft reed used sparingly for counter-lines (stereo)."""
    total = gate + release
    n = int(round(total * sr))
    t = np.arange(n, dtype=F32) / sr
    rng = np.random.default_rng(seed)
    env = np.ones(n, dtype=F32)
    a = max(1, int(round(attack * sr)))
    env[:a] = 0.5 - 0.5 * np.cos(np.linspace(0.0, math.pi, a, dtype=F32))
    r = max(1, int(round(release * sr)))
    env[n - r:] *= 0.5 + 0.5 * np.cos(np.linspace(0.0, math.pi, r, dtype=F32))
    env *= 1.0 + 0.07 * np.sin(math.pi * np.clip(t / max(gate, 1e-6), 0.0, 1.0))
    vib_index = freq * (2.0 ** (vib_cents / 1200.0) - 1.0) / vib_rate
    base_weights = [1.0, 0.22, 0.38, 0.08, 0.16, 0.04, 0.075, 0.022]
    out = np.zeros((n, 2), dtype=F32)
    for osc_i, (cents, pan_off, w) in enumerate([(-1.6, -0.18, 0.52), (1.6, 0.18, 0.48)]):
        fv = freq * 2.0 ** (cents / 1200.0)
        phase_mod = vib_index * np.sin(TWO_PI * vib_rate * t + rng.uniform(0.0, TWO_PI))
        sig = np.zeros(n, dtype=F32)
        for h in range(1, len(base_weights) + 1):
            fh = fv * h
            if fh > 0.42 * sr:
                break
            if h == 1:
                wh = base_weights[0]
            else:
                wh = base_weights[h - 1] * (bright ** (h - 2))
            if wh < 0.002:
                continue
            sig += wh * np.sin(h * (TWO_PI * fv * t + phase_mod) + rng.uniform(0.0, TWO_PI))
        g_l, g_r = pan_gains(float(np.clip(pan + pan_off, -1.0, 1.0)))
        out[:, 0] += sig * env * amp * w * g_l
        out[:, 1] += sig * env * amp * w * g_r
    if breath > 0:
        # smooth breath noise with the same long envelope
        bn = shaped_noise(n, rng, 500.0, 2400.0, slope_db_oct=-3.0, sr=sr)
        edge = sin2_in_out(n, max(attack, 0.02), max(release, 0.05), sr)
        g_l, g_r = pan_gains(pan)
        out[:, 0] += bn * edge * amp * breath * g_l
        out[:, 1] += bn * edge * amp * breath * g_r
    return out


# ---------------------------------------------------------------------------
# Struck / plucked additive voices
# ---------------------------------------------------------------------------

def _struck(
    freq: float,
    gate: float,
    amp: float,
    *,
    partials: Sequence[tuple[float, float, float]],
    release: float,
    pan: float,
    seed: int,
    mono: bool,
    detune_cents: float,
    fade_in_s: float,
    noise_spec: tuple[float, float, float, float] | None = None,
    sr: int = SR,
) -> np.ndarray:
    """Generic two-string additive struck voice.

    partials: (frequency ratio, amplitude weight, decay tau seconds).
    noise_spec: (f_lo, f_hi, noise_amt, tau_s) or None.
    """
    total = gate + release
    n = int(round(total * sr))
    t = np.arange(n, dtype=F32) / sr
    rng = np.random.default_rng(seed)
    # zero-start fade + note-off release envelope
    env = np.clip(t / max(fade_in_s, 1e-5), 0.0, 1.0).astype(F32)
    gate = min(gate, total)
    rel_idx = t - gate
    rel_env = np.where(rel_idx <= 0.0, 1.0, 0.5 + 0.5 * np.cos(math.pi * np.clip(rel_idx / max(release, 1e-5), 0.0, 1.0)))
    env = env * rel_env

    if mono:
        strings = [(-detune_cents, 0.5, 0.0), (detune_cents, 0.5, 0.0)]
    else:
        strings = [(-detune_cents, 0.5, -0.16), (detune_cents, 0.5, 0.16)]
    if mono:
        out = np.zeros(n, dtype=F32)
    else:
        out = np.zeros((n, 2), dtype=F32)
    for cents, weight, pan_off in strings:
        fv = freq * 2.0 ** (cents / 1200.0)
        sig = np.zeros(n, dtype=F32)
        for ratio, pweight, tau in partials:
            fh = fv * ratio
            if fh > 0.44 * sr or fh <= 0.0:
                continue
            phase = rng.uniform(0.0, TWO_PI)
            sig += pweight * np.exp(-t / tau) * np.sin(TWO_PI * fh * t + phase)
        if mono:
            out += sig * weight * env
        else:
            g_l, g_r = pan_gains(float(np.clip(pan + pan_off, -1.0, 1.0)))
            out[:, 0] += sig * weight * env * g_l
            out[:, 1] += sig * weight * env * g_r
    if noise_spec is not None:
        n_lo, n_hi, n_amt, n_tau = noise_spec
        if n_amt > 0:
            burst = shaped_noise(n, rng, n_lo, n_hi, slope_db_oct=-2.0, sr=sr)
            burst *= np.exp(-t / n_tau) * np.clip(t / 0.0006, 0.0, 1.0) * env
            if mono:
                out += burst * n_amt
            else:
                g_l, g_r = pan_gains(pan)
                out[:, 0] += burst * n_amt * g_l
                out[:, 1] += burst * n_amt * g_r
    return (out * amp).astype(F32)


def felt_keys(
    freq: float,
    gate: float,
    amp: float = 1.0,
    *,
    bright: float = 0.54,
    pan: float = 0.0,
    seed: int = 0,
    decay: float = 1.6,
    release: float = 0.2,
    mono: bool = False,
    noise_amt: float = 0.035,
    detune_cents: float = 1.5,
    sr: int = SR,
) -> np.ndarray:
    """Soft felt-piano-like additive tone. Mono or stereo."""
    base_tau = float(np.clip(decay * (220.0 / freq) ** 0.25, 0.35, 5.0))
    partials: list[tuple[float, float, float]] = []
    inharm = 0.00022
    for h in range(1, 11):
        wh = (1.0 / h ** 1.35) * (bright ** (h - 1))
        if wh < 0.0025:
            break
        ratio = h * math.sqrt(1.0 + inharm * h * h)
        tau = base_tau / (1.0 + 0.32 * (h - 1))
        partials.append((ratio, wh, tau))
    return _struck(
        freq, gate, amp, partials=partials, release=release, pan=pan, seed=seed, mono=mono,
        detune_cents=detune_cents, fade_in_s=0.004,
        noise_spec=(520.0, 1900.0, amp * noise_amt, 0.007), sr=sr,
    )


def pluck_wood(
    freq: float,
    gate: float,
    amp: float = 1.0,
    *,
    bright: float = 0.5,
    pan: float = 0.0,
    seed: int = 0,
    decay: float = 0.8,
    release: float = 0.14,
    mono: bool = False,
    noise_amt: float = 0.022,
    detune_cents: float = 1.3,
    sr: int = SR,
) -> np.ndarray:
    """Soft wooden/plucked additive voice used for MUS-01 lead and comping."""
    base_tau = float(np.clip(decay * (220.0 / freq) ** 0.2, 0.2, 4.0))
    weights = [1.0, 0.58 * bright, 0.26 * bright ** 2, 0.12 * bright ** 3, 0.06 * bright ** 4, 0.03 * bright ** 5]
    partials: list[tuple[float, float, float]] = []
    for h, wh in enumerate(weights, start=1):
        if wh < 0.003:
            break
        ratio = h * math.sqrt(1.0 + 0.00018 * h * h)
        tau = base_tau / (1.0 + 0.42 * (h - 1))
        partials.append((ratio, wh, tau))
    return _struck(
        freq, gate, amp, partials=partials, release=release, pan=pan, seed=seed, mono=mono,
        detune_cents=detune_cents, fade_in_s=0.003,
        noise_spec=(600.0, 1700.0, amp * noise_amt, 0.005), sr=sr,
    )


def celesta_voice(
    freq: float,
    gate: float,
    amp: float = 1.0,
    *,
    bright: float = 0.5,
    pan: float = 0.0,
    seed: int = 0,
    decay: float = 1.15,
    release: float = 0.22,
    mono: bool = False,
    noise_amt: float = 0.012,
    sr: int = SR,
) -> np.ndarray:
    """Glassy-but-soft additive bell/celesta voice for MUS-02 and the review motif."""
    base_tau = float(np.clip(decay * (440.0 / freq) ** 0.28, 0.35, 3.5))
    # ratio, weight, tau multiplier
    spec = [
        (1.0, 1.0, 1.0),
        (2.0, 0.28 * bright, 0.62),
        (3.0, 0.09 * bright, 0.42),
        (4.02, 0.035 * bright, 0.30),
        (5.04, 0.028 * bright, 0.22),
        (6.20, 0.012 * bright, 0.16),
    ]
    partials = [(ratio, wh, base_tau * tau_mul) for ratio, wh, tau_mul in spec if wh >= 0.002]
    return _struck(
        freq, gate, amp, partials=partials, release=release, pan=pan, seed=seed, mono=mono,
        detune_cents=0.7, fade_in_s=0.002,
        noise_spec=(1800.0, 4200.0, amp * noise_amt, 0.004), sr=sr,
    )


def round_pluck(
    freq: float,
    gate: float,
    amp: float = 1.0,
    *,
    bright: float = 0.32,
    decay: float = 0.22,
    attack: float = 0.01,
    release: float = 0.08,
    pan: float = 0.0,
    seed: int = 0,
    mono: bool = False,
    noise_amt: float = 0.01,
    sr: int = SR,
) -> np.ndarray:
    """Low-mid rounded pulse / muted bass. No sharp clicks, no buzz."""
    base_tau = float(np.clip(decay * (180.0 / freq) ** 0.15, 0.08, 3.0))
    weights = [1.0, 0.62 * bright, 0.32 * bright ** 2, 0.15 * bright ** 3, 0.07 * bright ** 4, 0.035 * bright ** 5]
    partials: list[tuple[float, float, float]] = []
    for h, wh in enumerate(weights, start=1):
        if wh < 0.003 or freq * h > 0.42 * sr:
            break
        partials.append((float(h), wh, base_tau / (1.0 + 0.55 * (h - 1))))
    return _struck(
        freq, gate, amp, partials=partials, release=release, pan=pan, seed=seed, mono=mono,
        detune_cents=0.9, fade_in_s=max(0.004, attack),
        noise_spec=(260.0, 1100.0, amp * noise_amt, 0.010), sr=sr,
    )
