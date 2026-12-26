"""Shared constants and measurement helpers for the slice-01 audio pack.

Dependencies: numpy, soundfile, scipy. ffmpeg is optional and only used by the
validator for an independent EBU R128 cross-check.

All authored sounds in this pack are synthesised from the code in
synth_slice01.py plus deterministic pseudo-random generators. No recordings,
sample libraries, third-party musical content, or external audio assets are
loaded by this module.
"""
from __future__ import annotations

import math
import re
import shutil
import subprocess
from pathlib import Path
from typing import Any

import numpy as np
import soundfile as sf
from scipy import signal

SR = 48000
PACK_VERSION = "1.0.0"
PACK_ID = "resident-doctor-audio-slice-01"

# ---------------------------------------------------------------------------
# Basic conversions
# ---------------------------------------------------------------------------

def db_to_lin(db: float) -> float:
    return float(10.0 ** (db / 20.0))


def lin_to_db(value: float) -> float:
    return float(20.0 * math.log10(max(float(value), 1e-15)))


def note_to_hz(name: str) -> float:
    """Equal-tempered pitch name -> Hz. A4 = 440 Hz; sharps use '#', flats 'b'."""
    if not name or name[0] not in "ABCDEFG":
        raise ValueError(f"bad note name: {name!r}")
    step = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}[name[0]]
    rest = name[1:]
    offset = 0
    while rest and rest[0] in "#b":
        offset += 1 if rest[0] == "#" else -1
        rest = rest[1:]
    octave = int(rest)
    midi = 12 * (octave + 1) + step + offset
    return 440.0 * 2.0 ** ((midi - 69) / 12.0)


def clamp(value: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, value))


# ---------------------------------------------------------------------------
# ITU-R BS.1770-4 loudness, true peak, basic level statistics
# ---------------------------------------------------------------------------

# K-weighting coefficients for 48 kHz as published in ITU-R BS.1770-4.
_K_SHELF_B = np.array([1.53512485958697, -2.69169618940638, 1.19839281085285], dtype=np.float64)
_K_SHELF_A = np.array([1.0, -1.69065929318241, 0.73248077421585], dtype=np.float64)
_K_HP_B = np.array([1.0, -2.0, 1.0], dtype=np.float64)
_K_HP_A = np.array([1.0, -1.99004745483398, 0.99007225036621], dtype=np.float64)


def _as_2d(audio: np.ndarray) -> np.ndarray:
    if audio.ndim == 1:
        return audio[:, None]
    return audio


def k_weight(audio: np.ndarray) -> np.ndarray:
    """Apply the 48 kHz K-weighting pre-filter and RLB high-pass filter."""
    x = _as_2d(audio).astype(np.float64, copy=False)
    y = signal.lfilter(_K_SHELF_B, _K_SHELF_A, x, axis=0)
    y = signal.lfilter(_K_HP_B, _K_HP_A, y, axis=0)
    return y


def _block_energies(z: np.ndarray, sr: int = SR, block_s: float = 0.4, hop_s: float = 0.1) -> np.ndarray:
    """Mean-square per gating block summed over channels (L/R weight 1.0)."""
    block = int(round(block_s * sr))
    hop = int(round(hop_s * sr))
    n = z.shape[0]
    if n < block:
        return np.empty(0, dtype=np.float64)
    sq = z * z
    # Prefix sums along time for each channel.
    cs = np.concatenate([np.zeros((1, z.shape[1])), np.cumsum(sq, axis=0)], axis=0)
    starts = np.arange(0, n - block + 1, hop)
    energies = (cs[starts + block] - cs[starts]) / block
    return energies.sum(axis=1)


def _lufs_from_energy(energy: np.ndarray | float) -> np.ndarray | float:
    return -0.691 + 10.0 * np.log10(np.maximum(energy, 1e-20))


def integrated_loudness(audio: np.ndarray, sr: int = SR) -> float:
    """BS.1770-4 integrated loudness with -70 LUFS absolute and -10 LU relative gates."""
    z = k_weight(audio)
    e = _block_energies(z, sr)
    if e.size == 0:
        raise ValueError("audio shorter than one 400 ms gating block")
    abs_keep = e > 10.0 ** ((-70.0 + 0.691) / 10.0)
    if not np.any(abs_keep):
        return -70.0
    rel_threshold = float(_lufs_from_energy(np.mean(e[abs_keep])) - 10.0)
    rel_keep = abs_keep & (_lufs_from_energy(e) > rel_threshold)
    if not np.any(rel_keep):
        return -70.0
    return float(_lufs_from_energy(np.mean(e[rel_keep])))


def ungated_loudness(audio: np.ndarray) -> float:
    """Ungated K-weighted level; defined for short SFX where 400 ms gating is unsuitable."""
    z = k_weight(audio)
    energy = np.mean(z * z)
    return float(_lufs_from_energy(energy))


def momentary_max_loudness(audio: np.ndarray, sr: int = SR) -> float | None:
    z = k_weight(audio)
    e = _block_energies(z, sr)
    if e.size == 0:
        return None
    return float(np.max(_lufs_from_energy(e)))


def true_peak(audio: np.ndarray, oversample: int = 4) -> tuple[float, float]:
    """Return (4x oversampled true peak dBTP, sample peak dBFS)."""
    x = _as_2d(audio).astype(np.float64, copy=False)
    sample_peak = float(np.max(np.abs(x)))
    up = signal.resample_poly(x, oversample, 1, axis=0)
    oversampled_peak = float(np.max(np.abs(up)))
    return lin_to_db(oversampled_peak), lin_to_db(sample_peak)


def measure_array(audio: np.ndarray, *, loop: bool, sr: int = SR) -> dict[str, Any]:
    """Measure a float audio array.

    For loops (all longer than 20 s), integrated loudness uses BS.1770-4 gating.
    For short SFX, ``integratedLufs`` is None because the 400 ms gating blocks are
    not meaningful; ``lufsUngated`` is reported as a level reference only.
    """
    x = _as_2d(audio).astype(np.float64, copy=False)
    if not np.all(np.isfinite(x)):
        raise ValueError("non-finite sample in audio")
    tp_db, sp_db = true_peak(x, 4)
    rms = float(np.sqrt(np.mean(x * x)))
    dc = float(np.max(np.abs(np.mean(x, axis=0))))
    result: dict[str, Any] = {
        "integratedLufs": None,
        "lufsUngated": round(ungated_loudness(x), 2),
        "momentaryMaxLufs": (round(momentary_max_loudness(x, sr), 2) if momentary_max_loudness(x, sr) is not None else None),
        "truePeakDbtp": round(tp_db, 2),
        "samplePeakDbfs": round(sp_db, 2),
        "rmsDbfs": round(lin_to_db(rms), 2),
        "dcOffset": round(dc, 8),
    }
    if loop:
        result["integratedLufs"] = round(integrated_loudness(x, sr), 2)
    return result


def measure_file(path: str | Path, *, loop: bool) -> dict[str, Any]:
    data, sr = sf.read(str(path), dtype="float64", always_2d=False)
    if sr != SR:
        raise ValueError(f"unexpected sample rate {sr} in {path}")
    out = measure_array(data, loop=loop, sr=sr)
    out["sampleRate"] = sr
    out["channels"] = 1 if data.ndim == 1 else int(data.shape[1])
    out["frames"] = int(data.shape[0])
    return out


def find_ffmpeg() -> str | None:
    """Locate an ffmpeg executable (PATH, FFMPEG_BIN, or imageio-ffmpeg wheel)."""
    import os

    env = os.environ.get("FFMPEG_BIN")
    if env and Path(env).exists():
        return env
    which = shutil.which("ffmpeg")
    if which:
        return which
    try:
        import imageio_ffmpeg  # type: ignore

        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return None


def ffmpeg_ebur128(path: str | Path, ffmpeg: str | None = None) -> dict[str, float | None]:
    """Independent EBU R128 / true-peak scan via ffmpeg's ebur128 filter."""
    exe = ffmpeg or find_ffmpeg()
    if not exe:
        return {"integratedLufs": None, "truePeakDbtp": None}
    try:
        proc = subprocess.run(
            [exe, "-hide_banner", "-nostats", "-i", str(path), "-filter_complex", "ebur128=peak=true", "-f", "null", "-"],
            check=False,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=180,
        )
    except Exception:
        return {"integratedLufs": None, "truePeakDbtp": None}
    text = (proc.stderr or "") + "\n" + (proc.stdout or "")
    # The final Summary block contains the overall numbers.
    summary_pos = text.rfind("Summary:")
    tail = text[summary_pos:] if summary_pos >= 0 else text
    i_match = re.search(r"Integrated loudness:\s*\n?\s*I:\s*(-?[0-9.]+)\s*LUFS", tail)
    if not i_match:
        i_match = re.search(r"I:\s*(-?[0-9.]+)\s*LUFS", tail)
    tp_match = re.search(r"True peak:\s*\n?\s*Peak:\s*(-?[0-9.]+)\s*dBFS", tail)
    if not tp_match:
        tp_match = re.search(r"Peak:\s*(-?[0-9.]+)\s*dBFS", tail)
    return {
        "integratedLufs": (round(float(i_match.group(1)), 2) if i_match else None),
        "truePeakDbtp": (round(float(tp_match.group(1)), 2) if tp_match else None),
    }


def sha256_file(path: str | Path) -> str:
    import hashlib

    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()
