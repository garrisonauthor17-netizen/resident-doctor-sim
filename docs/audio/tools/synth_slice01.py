#!/usr/bin/env python3
"""Slice-01 original audio pack generator for 《规培医生》.

Zero-budget, fully procedural audio:
  * 3 seamlessly looping ambient BGM cues (delivered as OGG Vorbis)
  * 2 seamlessly looping ambience beds (delivered as OGG Vorbis)
  * 16 short SFX one-shots (delivered as 48 kHz / 16-bit mono WAV)
  * docs/audio/slice01-manifest.json with provenance, timing, loop points,
    measured loudness / true peak and SHA-256 for every delivered file.

All musical material is original, generated in code. No samples, no recordings,
no external audio assets, no paid tools. Expected Python packages: numpy,
scipy, soundfile (with libsndfile >= 1.2 for OGG Vorbis writing).

Usage (from repository root):
  python docs/audio/tools/synth_slice01.py
  python docs/audio/tools/synth_slice01.py --masters-dir dist/audio-masters
  python docs/audio/tools/validate_slice01.py
"""
from __future__ import annotations

import argparse
import json
import math
import sys
import time
import zlib
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
import soundfile as sf

TOOLS_DIR = Path(__file__).resolve().parent
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from audio_common import (  # noqa: E402
    PACK_ID,
    PACK_VERSION,
    SR,
    db_to_lin,
    integrated_loudness,
    lin_to_db,
    measure_array,
    measure_file,
    note_to_hz,
    sha256_file,
    true_peak,
)
import synth_core as sc  # noqa: E402
import sfx_slice01  # noqa: E402

REPO_ROOT = TOOLS_DIR.parents[2]
DEFAULT_OUT_DIR = REPO_ROOT / "public" / "audio" / "slice-01"
DEFAULT_DOCS_DIR = REPO_ROOT / "docs" / "audio"
LICENSE_ID = "CC BY-NC-SA 4.0"
LICENSE_URL = "https://creativecommons.org/licenses/by-nc-sa/4.0/"
PROJECT_REPO_URL = "https://github.com/garrisonauthor17-netizen/resident-doctor-sim"
TWO_PI = 2.0 * math.pi


def seed_of(label: str) -> int:
    return int(zlib.crc32(label.encode("utf-8")) & 0x7FFFFFFF)


def rms_db(x: np.ndarray) -> float:
    return lin_to_db(float(np.sqrt(np.mean(x.astype(np.float64) ** 2))))


def log_stems(name: str, stems: dict[str, np.ndarray]) -> None:
    parts = [f"{k}={rms_db(v):.1f}dB" for k, v in stems.items() if v is not None]
    print(f"  [{name}] pre-master stem RMS: " + ", ".join(parts))


# ===========================================================================
# Shared theme
# ===========================================================================
# Original "ward-round" motif: scale degrees 5-1-2-3-2-1-6-5 in D major,
# followed by a rising 5-1-2-3 response and a gentle 6-5-4-3 turn toward home.
# Tuple: (bar within 8-bar phrase, beat, pitch, duration in beats).
THEME_MAJOR: list[tuple[int, float, str, float]] = [
    (0, 0.0, "A4", 1.0), (0, 1.0, "D5", 1.0), (0, 2.0, "E5", 1.5), (0, 3.5, "F#5", 0.5),
    (1, 0.0, "E5", 1.0), (1, 1.0, "D5", 1.0), (1, 2.0, "B4", 1.5), (1, 3.5, "A4", 0.5),
    (2, 0.0, "A4", 1.0), (2, 1.0, "D5", 1.0), (2, 2.0, "E5", 1.0), (2, 3.0, "F#5", 1.0),
    (3, 0.0, "E5", 2.0), (3, 2.0, "D5", 1.0), (3, 3.0, "B4", 1.0),
    (4, 0.0, "B4", 1.0), (4, 1.0, "D5", 1.0), (4, 2.0, "E5", 1.5), (4, 3.5, "F#5", 0.5),
    (5, 0.0, "E5", 1.0), (5, 1.0, "D5", 1.0), (5, 2.0, "B4", 1.5), (5, 3.5, "A4", 0.5),
    (6, 0.0, "A4", 1.0), (6, 1.0, "D5", 1.0), (6, 2.0, "E5", 1.5), (6, 3.5, "G5", 0.5),
    (7, 0.0, "E5", 1.5), (7, 1.5, "C#5", 0.5), (7, 2.0, "D5", 1.0), (7, 3.0, "B4", 1.0),
]

# "Risk tightening" variant: A natural-minor colour over the same contour
# (F5 instead of F#5, Bb4 instead of B4, C#5 leading tone at the cadence).
THEME_MINOR: list[tuple[int, float, str, float]] = [
    (0, 0.0, "A4", 1.0), (0, 1.0, "D5", 1.0), (0, 2.0, "E5", 1.5), (0, 3.5, "F5", 0.5),
    (1, 0.0, "E5", 1.0), (1, 1.0, "D5", 1.0), (1, 2.0, "Bb4", 1.5), (1, 3.5, "A4", 0.5),
    (2, 0.0, "A4", 1.0), (2, 1.0, "D5", 1.0), (2, 2.0, "E5", 1.0), (2, 3.0, "F5", 1.0),
    (3, 0.0, "E5", 2.0), (3, 2.0, "D5", 1.0), (3, 3.0, "C5", 1.0),
    (4, 0.0, "Bb4", 1.0), (4, 1.0, "D5", 1.0), (4, 2.0, "F5", 1.5), (4, 3.5, "D5", 0.5),
    (5, 0.0, "C5", 2.0), (5, 2.0, "Bb4", 1.0), (5, 3.0, "A4", 1.0),
    (6, 0.0, "A4", 1.0), (6, 1.0, "D5", 1.0), (6, 2.0, "E5", 1.5), (6, 3.5, "D5", 0.5),
    (7, 0.0, "C#5", 2.0), (7, 2.0, "Bb4", 1.0), (7, 3.0, "A4", 1.0),
]


# ===========================================================================
# MUS-01 · 白班·日常底色  (108 s, 80 BPM, 36 bars, D major)
# ===========================================================================
CHORDS_MUS01: list[tuple[int, str, str, str, list[str], list[str]]] = [
    (2, "Dadd9", "D2", "D major", ["D3", "A3", "D4", "E4", "F#4"], ["D4", "F#4", "A4", "E5"]),
    (2, "Bm9", "B2", "B minor 9", ["B2", "F#3", "A3", "C#4", "D4"], ["B3", "D4", "F#4", "A4"]),
    (2, "Gmaj9", "G2", "G major 9", ["G2", "D3", "F#3", "A3", "B3"], ["G3", "B3", "D4", "F#4"]),
    (1, "A7sus4", "A2", "A sus4", ["A2", "E3", "G3", "D4"], ["A3", "D4", "E4", "G4"]),
    (1, "A7", "A2", "A dominant 7", ["A2", "E3", "G3", "C#4"], ["A3", "C#4", "E4", "G4"]),
    (2, "Em9", "E2", "E minor 9", ["E2", "B2", "G3", "D4", "F#4"], ["E3", "G3", "B3", "D4"]),
    (1, "A7sus4", "A2", "A sus4", ["A2", "E3", "G3", "D4"], ["A3", "D4", "E4", "G4"]),
    (1, "A7", "A2", "A dominant 7", ["A2", "E3", "G3", "C#4"], ["A3", "C#4", "E4", "G4"]),
]

MUS01_LEAD_HARMONY: list[tuple[int, str, int]] = [
    (0, "F#4", 2), (2, "D4", 2), (4, "B3", 2), (6, "E4", 2), (8, "G4", 2), (10, "E4", 2),
]


def compose_mus01() -> tuple[np.ndarray, dict[str, Any]]:
    """Return (normalised stereo master buffer, composition metadata)."""
    bpm = 80.0
    beat = 60.0 / bpm
    bar = 4.0 * beat
    bars = 36
    total_sec = bars * bar  # 108.0 s
    n = int(round(total_sec * SR))
    stems: dict[str, np.ndarray] = {k: np.zeros((n, 2), dtype=np.float64) for k in
                                    ("pad", "bass", "comp", "pulse", "lead", "harmony", "paper")}
    rng = np.random.default_rng(seed_of("MUS-01-paper"))

    def add(stem: str, sig: np.ndarray, t_sec: float, gain: float = 1.0) -> None:
        sc.add_circular(stems[stem], sig, int(round(t_sec * SR)), gain)

    for cyc in range(3):
        cycle_start_bar = cyc * 12
        cycle_gain = (0.94, 1.0, 0.95)[cyc]
        bar_cursor = 0
        for ci, (n_bars, cname, bass_note, _quality, pad_notes, arp_notes) in enumerate(CHORDS_MUS01):
            cbar = cycle_start_bar + bar_cursor
            start_sec = cbar * bar
            # --- warm evolving pad ------------------------------------------------
            if n_bars == 2:
                dur, atk, rel, off = 2 * bar + 1.3, 1.5, 2.4, -0.45
            else:
                dur, atk, rel, off = bar + 0.95, 0.9, 1.85, -0.25
            for pi, pn in enumerate(pad_notes):
                sig = sc.soft_pad(
                    note_to_hz(pn), dur, amp=0.058, attack=atk, release=rel, bright=0.455,
                    detune_cents=4.2, pan=(-0.32, 0.28, -0.12, 0.38, -0.24)[pi % 5],
                    seed=seed_of(f"MUS-01-pad-{cyc}-{ci}-{pi}"), lfo_depth=0.045,
                )
                add("pad", sig, start_sec + off)
            # --- round sustained bass ---------------------------------------------
            sig = sc.soft_bass(
                note_to_hz(bass_note), n_bars * bar - 0.28, amp=0.108, attack=0.05, release=0.38,
                bright=0.28, seed=seed_of(f"MUS-01-bass-{cyc}-{ci}"),
            )
            add("bass", sig, start_sec)
            # A quiet pickup on second bars keeps forward motion without hurry.
            if n_bars == 2 and cyc >= 1:
                pick = sc.round_pluck(
                    note_to_hz(bass_note) * 2.0, 0.36, amp=0.05, bright=0.26, decay=0.34,
                    attack=0.012, release=0.18, seed=seed_of(f"MUS-01-basspick-{cyc}-{ci}"),
                )
                add("bass", pick, start_sec + bar + 2.5 * beat)
            # --- soft wooden comping ----------------------------------------------
            if n_bars == 2:
                if cyc == 2:
                    pattern = [(0.0, 0, 0.55), (2.0, 2, 0.45), (5.5, 2, 0.42), (6.75, 3, 0.5)]
                else:
                    pattern = [(0.0, 0, 0.55), (1.5, 1, 0.46), (2.5, 2, 0.5),
                               (4.25, 1, 0.44), (5.5, 2, 0.46), (6.75, 3, 0.54)]
            else:
                pattern = [(0.0, 0, 0.52), (2.0, 2, 0.45)] if cyc == 2 else [(0.0, 0, 0.52), (1.5, 1, 0.45), (2.5, 2, 0.49)]
            for ai, (b, idx, acc) in enumerate(pattern):
                note = arp_notes[idx % len(arp_notes)]
                sig = sc.pluck_wood(
                    note_to_hz(note), 0.55 * beat + 0.12, amp=0.078 * acc * cycle_gain,
                    bright=0.42, decay=0.62, release=0.2,
                    pan=(-0.22 if ai % 2 == 0 else 0.22), seed=seed_of(f"MUS-01-comp-{cyc}-{ci}-{ai}"),
                )
                add("comp", sig, start_sec + b * beat)
            # --- light two-feel pulse (beats 2 and 4, never every beat) -----------
            for bi in range(n_bars):
                for si, (bt, acc) in enumerate(((1.0, 0.82), (3.0, 0.58))):
                    sig = sc.round_pluck(
                        note_to_hz(arp_notes[0]), 0.22, amp=0.058 * acc * cycle_gain,
                        bright=0.30, decay=0.34, attack=0.012, release=0.2,
                        pan=(-0.1 if si == 0 else 0.12), seed=seed_of(f"MUS-01-pulse-{cyc}-{ci}-{bi}-{si}"),
                    )
                    add("pulse", sig, start_sec + bi * bar + bt * beat)
            bar_cursor += n_bars

        # --- principal theme: soft wooden pluck --------------------------------
        lead_amp = 0.245 * (0.94, 1.0, 0.93)[cyc]
        for ni, (b, bt, pitch, dur_beats) in enumerate(THEME_MAJOR):
            t_sec = (cycle_start_bar + b) * bar + bt * beat
            gate = dur_beats * beat * 0.96 + 0.12
            sig = sc.pluck_wood(
                note_to_hz(pitch), gate, amp=lead_amp, bright=0.50, decay=0.86, release=0.24,
                pan=(-0.13, 0.10, -0.06, 0.14)[ni % 4], seed=seed_of(f"MUS-01-lead-{cyc}-{ni}"),
            )
            add("lead", sig, t_sec)
        # --- cycle B only: soft reed counter-line, long tones --------------------
        if cyc == 1:
            for hi, (b, pitch, n_bars) in enumerate(MUS01_LEAD_HARMONY):
                t_sec = (cycle_start_bar + b) * bar
                sig = sc.soft_reed(
                    note_to_hz(pitch), n_bars * bar - 0.55, amp=0.054, bright=0.44, pan=-0.08,
                    seed=seed_of(f"MUS-01-harm-{hi}"), attack=0.7, release=1.0, vib_cents=2.8,
                    vib_rate=4.3, breath=0.010,
                )
                add("harmony", sig, t_sec)

    # --- paper / sleeve rustles, rare and quiet -------------------------------
    for ei, (t_sec, dur, pan, amp) in enumerate([
        (7.4, 0.32, 0.35, 0.020), (22.1, 0.24, -0.30, 0.016), (33.8, 0.38, 0.15, 0.018),
        (50.5, 0.28, -0.38, 0.019), (64.2, 0.36, 0.28, 0.017), (77.9, 0.26, -0.20, 0.016),
        (91.3, 0.40, 0.40, 0.019), (101.8, 0.28, -0.25, 0.015),
    ]):
        sig = make_rustle(dur, seed_of(f"MUS-01-paper-{ei}"), amp=amp, pan=pan)
        add("paper", sig, t_sec)

    # --- ping-pong echo on the lead, wrapped circularly ------------------------
    lead_dry = stems["lead"]
    delay1 = int(round(0.75 * beat * SR))
    echo1 = np.roll(lead_dry[:, ::-1], delay1, axis=0) * 0.130
    echo2 = np.roll(lead_dry, 2 * delay1, axis=0) * 0.055
    dry = sum(stems[k] for k in ("pad", "bass", "comp", "pulse", "lead", "harmony", "paper")) + echo1 + echo2
    log_stems("MUS-01", {**stems, "echo": echo1 + echo2})

    ir = sc.make_reverb_ir(t60_s=2.2, predelay_ms=24.0, lowpass_hz=5000.0, highpass_hz=150.0,
                           seed=seed_of("MUS-01-reverb"), width=1.0)
    wet = sc.circular_convolve(dry, ir) * 0.21
    air = sc.circular_stereo_air(n, seed_of("MUS-01-air"), 140.0, 2400.0, slope_db_oct=-4.2, side_mix=0.62) * 0.0078
    mix = dry + wet + air
    mix = sc.fft_eq(mix, hp_hz=34.0, lp_hz=7600.0, order=2)
    mix = mix - np.mean(mix, axis=0, keepdims=True)
    mastered = master_loop(mix, target_lufs=-19.4, tp_ceiling_db=-1.8, label="MUS-01")
    meta = {
        "key": "D major (major pentatonic colour in theme, add9 / maj9 / m9 pad voicings)",
        "tempoBpm": 80, "bars": 36, "beatsPerBar": 4, "musicalForm": "A-B-A' within one seamless loop",
        "theme": "head motif then development; same 8-bar phrase sounded three times with changing texture",
        "instrumentation": "additive pad, soft bass, wooden pluck theme, muted round pulse, soft reed counter-line, seeded noise air and paper-like rustles, synthetic reverb",
        "seed": seed_of("MUS-01"),
    }
    return mastered, meta


# ===========================================================================
# MUS-02 · 风险收紧  (60 s, 96 BPM, 24 bars, D minor / modal tension)
# ===========================================================================
CHORDS_MUS02: list[tuple[int, str, str, list[str], list[str]]] = [
    (2, "Dm9", "D2", ["D3", "A3", "C4", "E4", "F4"], ["D3", "A3", "F3"]),
    (2, "Bbmaj9", "Bb2", ["Bb2", "F3", "A3", "C4", "D4"], ["Bb2", "F3", "D3"]),
    (2, "Gm11", "G2", ["G2", "D3", "F3", "Bb3", "C4"], ["G2", "D3", "Bb2"]),
    (1, "A7sus4b9", "A2", ["A2", "E3", "G3", "Bb3", "D4"], ["A2", "E3", "D3"]),
    (1, "A7b9", "A2", ["A2", "E3", "G3", "Bb3", "C#4"], ["A2", "E3", "C#3"]),
]

MUS02_HARMONY: list[tuple[int, str, int]] = [(0, "F4", 2), (2, "D4", 2), (4, "Bb3", 2), (6, "E4", 2)]


def compose_mus02() -> tuple[np.ndarray, dict[str, Any]]:
    bpm = 96.0
    beat = 60.0 / bpm
    bar = 4.0 * beat
    bars = 24
    total_sec = bars * bar  # 60.0 s
    n = int(round(total_sec * SR))
    stems: dict[str, np.ndarray] = {k: np.zeros((n, 2), dtype=np.float64) for k in
                                    ("pad", "bass", "pulse", "brush", "lead", "harmony")}
    pulse_patterns = {
        "A": [(0, 0, 0.96), (2, 1, 0.60), (3, 2, 0.40), (5, 0, 0.78), (6, 1, 0.52)],
        "B": [(0, 0, 0.90), (2, 1, 0.60), (4, 0, 0.72), (5, 2, 0.40), (7, 1, 0.48)],
    }

    def add(stem: str, sig: np.ndarray, t_sec: float, gain: float = 1.0) -> None:
        sc.add_circular(stems[stem], sig, int(round(t_sec * SR)), gain)

    for cyc in range(3):
        cycle_start_bar = cyc * 8
        cycle_gain = (0.88, 1.0, 0.94)[cyc]
        bar_cursor = 0
        for ci, (n_bars, cname, bass_note, pad_notes, pulse_notes) in enumerate(CHORDS_MUS02):
            cbar = cycle_start_bar + bar_cursor
            start_sec = cbar * bar
            # --- cooler pad with gentle low-pass in master ---------------------
            if n_bars == 2:
                dur, atk, rel, off = 2 * bar + 1.1, 0.95, 1.85, -0.3
            else:
                dur, atk, rel, off = bar + 0.85, 0.48, 1.35, -0.15
            for pi, pn in enumerate(pad_notes):
                sig = sc.soft_pad(
                    note_to_hz(pn), dur, amp=0.055, attack=atk, release=rel, bright=0.40,
                    detune_cents=2.2, pan=(-0.28, 0.26, -0.10, 0.34, -0.20)[pi % 5],
                    seed=seed_of(f"MUS-02-pad-{cyc}-{ci}-{pi}"), lfo_depth=0.03,
                )
                add("pad", sig, start_sec + off)
            root_hz = note_to_hz(bass_note)
            fifth_hz = root_hz * 1.5
            # --- soft bass: root, brief fifth pickup at beat 3.5 ---------------
            for bi in range(n_bars):
                bstart = start_sec + bi * bar
                sig = sc.round_pluck(
                    root_hz, 1.25 * beat, amp=0.165 * cycle_gain, bright=0.30, decay=0.60,
                    attack=0.015, release=0.10, seed=seed_of(f"MUS-02-bass-{cyc}-{ci}-{bi}"),
                )
                add("bass", sig, bstart, 0.86 if bi > 0 else 1.0)
                sig = sc.round_pluck(
                    fifth_hz, 0.50 * beat, amp=0.072 * cycle_gain, bright=0.27, decay=0.42,
                    attack=0.015, release=0.09, seed=seed_of(f"MUS-02-basspick-{cyc}-{ci}-{bi}"),
                )
                add("bass", sig, bstart + 2.5 * beat)
            # --- muted eighth-note pulse ostinato (not on every beat) ----------
            for bi in range(n_bars):
                bstart = start_sec + bi * bar
                pat_name = "A" if (bi % 2 == 0) else "B"
                if cyc == 2 and bar_cursor + bi >= 6:
                    pat_name = "A"
                for si, (step, note_idx, acc) in enumerate(pulse_patterns[pat_name]):
                    f = note_to_hz(pulse_notes[note_idx])
                    sig = sc.round_pluck(
                        f, 0.20, amp=0.056 * acc * cycle_gain, bright=0.34, decay=0.20,
                        attack=0.010, release=0.085, pan=(-0.16, 0.12, -0.04, 0.16)[si % 4],
                        seed=seed_of(f"MUS-02-pulse-{cyc}-{ci}-{bi}-{si}"),
                    )
                    add("pulse", sig, bstart + step * 0.5 * beat)
                # --- very soft off-beat brush "air" (no cymbals, no ticks) -----
                brush_gain = (0.50, 0.95, 0.68)[cyc]
                for si, step in enumerate((1, 3, 5, 7)):
                    sig = make_brush(seed_of(f"MUS-02-brush-{cyc}-{ci}-{bi}-{si}"),
                                     amp=0.012 * (1.0 if step in (3, 7) else 0.72) * brush_gain,
                                     pan=(0.32 if si % 2 == 0 else -0.32))
                    add("brush", sig, bstart + step * 0.5 * beat)
            bar_cursor += n_bars

        # --- celesta theme -----------------------------------------------------
        lead_amp = 0.175 * (0.92, 1.0, 0.94)[cyc]
        for ni, (b, bt, pitch, dur_beats) in enumerate(THEME_MINOR):
            t_sec = (cycle_start_bar + b) * bar + bt * beat
            gate = dur_beats * beat * 0.92 + 0.04
            sig = sc.celesta_voice(
                note_to_hz(pitch), gate, amp=lead_amp, bright=0.50, decay=1.08, release=0.22,
                pan=(-0.16, 0.12, -0.05, 0.18)[ni % 4], seed=seed_of(f"MUS-02-lead-{cyc}-{ni}"),
            )
            add("lead", sig, t_sec)
        # --- cycle B: soft reed sustains a cool inner line --------------------
        if cyc == 1:
            for hi, (b, pitch, n_bars) in enumerate(MUS02_HARMONY):
                t_sec = (cycle_start_bar + b) * bar
                sig = sc.soft_reed(
                    note_to_hz(pitch), n_bars * bar - 0.45, amp=0.052, bright=0.42, pan=0.08,
                    seed=seed_of(f"MUS-02-harm-{hi}"), attack=0.5, release=0.95, vib_cents=2.4,
                    vib_rate=4.4, breath=0.010,
                )
                add("harmony", sig, t_sec)

    # --- cool dotted-eighth echo on celesta --------------------------------
    lead_dry = stems["lead"]
    delay1 = int(round(0.75 * beat * SR))  # 0.46875 s = 22500 samples
    echo1 = np.roll(lead_dry[:, ::-1], delay1, axis=0) * 0.13
    echo2 = np.roll(lead_dry, 2 * delay1, axis=0) * 0.05
    dry = sum(stems[k] for k in ("pad", "bass", "pulse", "brush", "lead", "harmony")) + echo1 + echo2
    log_stems("MUS-02", {**stems, "echo": echo1 + echo2})

    ir = sc.make_reverb_ir(t60_s=2.8, predelay_ms=27.0, lowpass_hz=4300.0, highpass_hz=170.0,
                           seed=seed_of("MUS-02-reverb"), width=0.82)
    wet = sc.circular_convolve(dry, ir) * 0.185
    air = sc.circular_stereo_air(n, seed_of("MUS-02-air"), 100.0, 1700.0, slope_db_oct=-4.5, side_mix=0.55) * 0.0062
    mix = dry + wet + air
    mix = sc.fft_eq(mix, hp_hz=36.0, lp_hz=6600.0, order=2)
    mix = mix - np.mean(mix, axis=0, keepdims=True)
    mastered = master_loop(mix, target_lufs=-19.0, tp_ceiling_db=-1.8, label="MUS-02")
    meta = {
        "key": "D natural minor / Aeolian with Phrygian bII colour (Bbmaj9, A7b9)",
        "tempoBpm": 96, "bars": 24, "beatsPerBar": 4, "musicalForm": "A-B-A' within one seamless loop",
        "theme": "minor-colour variant of the same 8-bar head motif, celesta lead, cool inner reed line in cycle B",
        "instrumentation": "lower-brightness additive pad, muted round pulse ostinato, soft bass, celesta additive voice, soft reed inner line, seeded brush-like noise, synthetic dark reverb",
        "seed": seed_of("MUS-02"),
    }
    return mastered, meta


# ===========================================================================
# MUS-03 · 复盘·余温  (80 s, 72 BPM, 24 bars, D major)
# ===========================================================================
CHORDS_MUS03: list[tuple[int, str, str, list[str], list[str]]] = [
    (2, "Dadd9", "D2", ["D3", "A3", "D4", "E4", "F#4"], ["D3", "A3", "D4", "E4", "F#4", "A4"]),
    (2, "Bm9", "B2", ["B2", "F#3", "A3", "C#4", "D4"], ["B2", "F#3", "A3", "C#4", "D4", "F#4"]),
    (2, "Gmaj9", "G2", ["G2", "D3", "F#3", "A3", "B3"], ["G2", "D3", "A3", "B3", "D4", "F#4"]),
    (1, "A7sus4", "A2", ["A2", "E3", "G3", "D4"], ["A2", "E3", "G3", "D4", "E4", "G4"]),
    (1, "A7", "A2", ["A2", "E3", "G3", "C#4"], ["A2", "E3", "G3", "C#4", "E4", "G4"]),
]

MUS03_HARMONY: list[tuple[int, str, int]] = [(0, "F#4", 2), (2, "D4", 2), (4, "B3", 2), (6, "E4", 2)]


def compose_mus03() -> tuple[np.ndarray, dict[str, Any]]:
    bpm = 72.0
    beat = 60.0 / bpm
    bar = 4.0 * beat
    bars = 24
    total_sec = bars * bar  # 80.0 s
    n = int(round(total_sec * SR))
    stems: dict[str, np.ndarray] = {k: np.zeros((n, 2), dtype=np.float64) for k in
                                    ("pad", "bass", "arp", "lead", "harmony")}

    def add(stem: str, sig: np.ndarray, t_sec: float, gain: float = 1.0) -> None:
        sc.add_circular(stems[stem], sig, int(round(t_sec * SR)), gain)

    for cyc in range(3):
        cycle_start_bar = cyc * 8
        cycle_gain = (0.95, 1.0, 0.94)[cyc]
        bar_cursor = 0
        for ci, (n_bars, cname, bass_note, pad_notes, arp_notes) in enumerate(CHORDS_MUS03):
            cbar = cycle_start_bar + bar_cursor
            start_sec = cbar * bar
            # --- warm, slow pad -------------------------------------------------
            if n_bars == 2:
                dur, atk, rel, off = 2 * bar + 1.5, 1.7, 2.5, -0.5
            else:
                dur, atk, rel, off = bar + 1.05, 1.0, 1.95, -0.3
            for pi, pn in enumerate(pad_notes):
                sig = sc.soft_pad(
                    note_to_hz(pn), dur, amp=0.056, attack=atk, release=rel, bright=0.50,
                    detune_cents=3.4, pan=(-0.30, 0.27, -0.10, 0.36, -0.22)[pi % 5],
                    seed=seed_of(f"MUS-03-pad-{cyc}-{ci}-{pi}"), lfo_depth=0.04,
                )
                add("pad", sig, start_sec + off)
            # --- soft bass foundation ------------------------------------------
            sig = sc.soft_bass(
                note_to_hz(bass_note), n_bars * bar - 0.32, amp=0.105, attack=0.06, release=0.40,
                bright=0.28, seed=seed_of(f"MUS-03-bass-{cyc}-{ci}"),
            )
            add("bass", sig, start_sec)
            if n_bars == 2:
                pick = sc.round_pluck(
                    note_to_hz(bass_note) * 1.5, 0.42, amp=0.045, bright=0.25, decay=0.46,
                    attack=0.018, release=0.16, seed=seed_of(f"MUS-03-basspick-{cyc}-{ci}"),
                )
                add("bass", pick, start_sec + bar + 2.0 * beat)
            # --- felt-key broken figures ---------------------------------------
            if n_bars == 2:
                figure = [(0.0, 0, 0.80), (0.5, 1, 0.55), (1.0, 2, 0.62), (2.0, 3, 0.60), (3.0, 4, 0.56),
                          (4.5, 1, 0.60), (5.0, 2, 0.50), (6.0, 3, 0.60), (7.0, 4, 0.50), (7.5, 5, 0.58)]
            else:
                figure = [(0.0, 0, 0.78), (0.5, 1, 0.55), (1.0, 2, 0.62), (2.0, 3, 0.60), (3.0, 4, 0.56)]
            for ai, (bt, idx, acc) in enumerate(figure):
                sig = sc.felt_keys(
                    note_to_hz(arp_notes[idx % len(arp_notes)]), 0.9 * beat + 0.04,
                    amp=0.082 * acc * cycle_gain, bright=0.43, decay=0.62, release=0.22,
                    pan=(-0.24 if ai % 2 == 0 else 0.24), seed=seed_of(f"MUS-03-arp-{cyc}-{ci}-{ai}"),
                    mono=False,
                )
                add("arp", sig, start_sec + bt * beat)
            bar_cursor += n_bars

        # --- warm felt-key theme -----------------------------------------------
        lead_amp = 0.250 * (0.95, 1.0, 0.95)[cyc]
        for ni, (b, bt, pitch, dur_beats) in enumerate(THEME_MAJOR):
            t_sec = (cycle_start_bar + b) * bar + bt * beat
            gate = dur_beats * beat * 0.95 + 0.10
            sig = sc.felt_keys(
                note_to_hz(pitch), gate, amp=lead_amp, bright=0.52, decay=1.7, release=0.26,
                pan=(-0.12, 0.10, -0.08, 0.14)[ni % 4], seed=seed_of(f"MUS-03-lead-{cyc}-{ni}"),
            )
            add("lead", sig, t_sec)
        # --- cycle B: close-harmony soft reed, low and gentle -------------------
        if cyc == 1:
            for hi, (b, pitch, n_bars) in enumerate(MUS03_HARMONY):
                t_sec = (cycle_start_bar + b) * bar
                sig = sc.soft_reed(
                    note_to_hz(pitch), n_bars * bar - 0.75, amp=0.048, bright=0.44, pan=-0.06,
                    seed=seed_of(f"MUS-03-harm-{hi}"), attack=0.75, release=1.05, vib_cents=2.6,
                    vib_rate=4.2, breath=0.012,
                )
                add("harmony", sig, t_sec)

    dry = sum(stems[k] for k in ("pad", "bass", "arp", "lead", "harmony"))
    log_stems("MUS-03", stems)
    ir = sc.make_reverb_ir(t60_s=2.5, predelay_ms=25.0, lowpass_hz=5300.0, highpass_hz=150.0,
                           seed=seed_of("MUS-03-reverb"), width=1.0)
    wet = sc.circular_convolve(dry, ir) * 0.245
    air = sc.circular_stereo_air(n, seed_of("MUS-03-air"), 120.0, 2200.0, slope_db_oct=-4.5, side_mix=0.6) * 0.0058
    mix = dry + wet + air
    mix = sc.fft_eq(mix, hp_hz=32.0, lp_hz=7400.0, order=2)
    mix = mix - np.mean(mix, axis=0, keepdims=True)
    mastered = master_loop(mix, target_lufs=-19.5, tp_ceiling_db=-1.8, label="MUS-03")
    meta = {
        "key": "D major (warm add9 / maj9 colour)",
        "tempoBpm": 72, "bars": 24, "beatsPerBar": 4, "musicalForm": "A-B-A' within one seamless loop",
        "theme": "full major head motif presented warmly; felt-key lead and broken figures; soft reed inner harmony only in cycle B",
        "instrumentation": "warm additive pad, soft bass, felt-key additive lead/arpeggios, soft reed inner line, seeded noise air, synthetic reverb",
        "seed": seed_of("MUS-03"),
    }
    return mastered, meta


# ===========================================================================
# Noise-based textures shared by BGM / ambience
# ===========================================================================

def make_rustle(dur: float, seed: int, *, amp: float = 0.02, pan: float = 0.0) -> np.ndarray:
    """Short, soft paper/cloth-like rustle. Returns stereo (n, 2)."""
    n = int(round(dur * SR))
    rng = np.random.default_rng(seed)
    t = np.arange(n, dtype=np.float64) / n
    body = sc.shaped_noise(n, rng, 750.0, 3200.0, slope_db_oct=-2.6, sr=SR)
    crinkle = sc.shaped_noise(n, rng, 6.0, 26.0, normalize_rms=True, sr=SR)
    env = np.sin(np.pi * t) ** 0.85 * np.exp(-1.1 * t)
    env *= np.clip(0.48 + 0.34 * crinkle, 0.06, 1.15)
    # feather the first and last 2% so events always start/end at zero
    edge = max(2, int(n * 0.02))
    env[:edge] *= np.linspace(0.0, 1.0, edge)
    env[-edge:] *= np.linspace(1.0, 0.0, edge)
    sig = body * env * amp
    g_l, g_r = sc.pan_gains(pan)
    return np.stack([sig * g_l, sig * g_r], axis=1)


def make_brush(seed: int, *, amp: float = 0.012, pan: float = 0.0) -> np.ndarray:
    """A very quiet short grey-noise brush stroke (no bright cymbal transient)."""
    dur = 0.085
    n = int(round(dur * SR))
    rng = np.random.default_rng(seed)
    x = sc.shaped_noise(n, rng, 1300.0, 3600.0, slope_db_oct=-4.0, sr=SR)
    env = sc.sin2_in_out(n, 0.018, 0.045)
    sig = x * env * amp
    g_l, g_r = sc.pan_gains(pan)
    return np.stack([sig * g_l, sig * g_r], axis=1)


def make_soft_bump(freq: float, dur: float, seed: int, *, amp: float, pan: float = 0.0) -> np.ndarray:
    """Distant soft furniture/fabric bump: low rounded sine thud + short cloth noise."""
    n = int(round(dur * SR))
    rng = np.random.default_rng(seed)
    t = np.arange(n, dtype=np.float64) / SR
    f_env = freq * (1.0 + 0.10 * np.exp(-t / 0.035))  # tiny downward settle
    phase = TWO_PI * np.cumsum(f_env) / SR
    thud = np.sin(phase) * np.exp(-t / 0.085) * (1.0 - np.exp(-t / 0.012))
    cloth = sc.shaped_noise(n, rng, 220.0, 950.0, slope_db_oct=-4.0, sr=SR)
    cloth *= np.exp(-t / 0.055) * (1.0 - np.exp(-t / 0.008)) * 0.32
    env = sc.sin2_in_out(n, 0.012, 0.08)
    sig = (thud * 0.8 + cloth) * env * amp
    g_l, g_r = sc.pan_gains(pan)
    return np.stack([sig * g_l, sig * g_r], axis=1)


# ===========================================================================
# AMB-01 · 白班诊室底噪  (40 s)
# ===========================================================================
def compose_amb01() -> tuple[np.ndarray, dict[str, Any]]:
    total_sec = 40.0
    n = int(round(total_sec * SR))
    t = np.arange(n, dtype=np.float64) / SR
    stems: dict[str, np.ndarray] = {}
    # Low-frequency room rumble (kept gently mono in the bass).
    low = sc.circular_stereo_air(n, seed_of("AMB-01-low"), 34.0, 240.0, slope_db_oct=-4.2, side_mix=0.25) * 0.050
    stems["roomLow"] = low
    # Mid airflow with slow periodic breathing (integer cycles per loop).
    mid = sc.circular_stereo_air(n, seed_of("AMB-01-mid"), 180.0, 1600.0, slope_db_oct=-3.6, side_mix=0.72)
    mid_mod = 1.0 + 0.20 * np.sin(TWO_PI * 2.0 * t / total_sec + 0.4) + 0.07 * np.sin(TWO_PI * 5.0 * t / total_sec + 1.9)
    stems["airflow"] = mid * mid_mod[:, None] * 0.018
    # Faint upper air, strongly rolled off; no hiss band emphasis.
    high = sc.circular_stereo_air(n, seed_of("AMB-01-high"), 1700.0, 5200.0, slope_db_oct=-6.0, side_mix=0.85) * 0.0026
    stems["airHigh"] = high
    # Very quiet ventilation-like hum at 55 Hz and harmonics, integer cycles.
    hum = np.zeros((n, 2), dtype=np.float64)
    for hi, (freq, amp, pan, mod_cycles, depth) in enumerate([
        (55.0, 0.0090, 0.0, 3, 0.24), (55.6, 0.0040, 0.05, 4, 0.22),
        (110.0, 0.0034, -0.05, 5, 0.20), (110.7, 0.0014, 0.05, 7, 0.24),
        (164.9, 0.0007, 0.0, 4, 0.30),
    ]):
        phase = 2.0 * np.pi * freq * t + 0.37 * hi
        sig = np.sin(phase) * amp * (1.0 + depth * np.sin(TWO_PI * mod_cycles * t / total_sec + 0.6 * hi))
        g_l, g_r = sc.pan_gains(pan)
        hum[:, 0] += sig * g_l
        hum[:, 1] += sig * g_r
    stems["hum"] = hum
    # Rare, soft, non-semantic events: paper-like rustles + distant soft bumps.
    ev = np.zeros((n, 2), dtype=np.float64)
    for ei, (t_sec, dur, pan, amp) in enumerate([
        (8.2, 0.52, 0.32, 0.021), (12.9, 0.30, -0.42, 0.011), (24.8, 0.46, 0.18, 0.018),
        (30.1, 0.34, -0.33, 0.013), (36.4, 0.40, 0.36, 0.015),
    ]):
        sc.add_circular(ev, make_rustle(dur, seed_of(f"AMB-01-rustle-{ei}"), amp=amp, pan=pan), int(round(t_sec * SR)))
    for bi, (t_sec, freq, dur, pan, amp) in enumerate([
        (19.6, 82.0, 0.46, -0.24, 0.024), (34.6, 72.0, 0.40, 0.28, 0.018),
    ]):
        sc.add_circular(ev, make_soft_bump(freq, dur, seed_of(f"AMB-01-bump-{bi}"), amp=amp, pan=pan), int(round(t_sec * SR)))
    stems["eventsDry"] = ev
    ir = sc.make_reverb_ir(t60_s=1.5, predelay_ms=16.0, lowpass_hz=3300.0, highpass_hz=200.0,
                           seed=seed_of("AMB-01-reverb"), width=0.95)
    ev_wet = sc.circular_convolve(ev, ir) * 0.36
    stems["eventsWet"] = ev_wet
    mix = low + stems["airflow"] + high + hum + ev + ev_wet
    mix = sc.fft_eq(mix, hp_hz=26.0, lp_hz=6800.0, order=2)
    mix = mix - np.mean(mix, axis=0, keepdims=True)
    mastered = master_loop(mix, target_lufs=-26.0, tp_ceiling_db=-3.5, label="AMB-01")
    meta = {
        "tempoBpm": None, "bars": None,
        "soundSources": [
            "seeded band-limited noise: low room rumble, slow modulated mid airflow, faint rolled-off upper air",
            "synthetic 55 Hz ventilation-like hum with gentle periodic amplitude drift (no alarm pattern)",
            "5 soft paper/cloth-like noise rustles and 2 distant low furniture/fabric bumps, all reverb-wrapped circularly",
        ],
        "constraints": "no speech, no real recording, no equipment alarm tones, no periodic every-second tick",
        "seed": seed_of("AMB-01"),
    }
    return mastered, meta


# ===========================================================================
# AMB-02 · 等待 / 时间层  (24 s, 80 BPM, 8 bars, Dsus2 → A7sus4)
# ===========================================================================
def compose_amb02() -> tuple[np.ndarray, dict[str, Any]]:
    bpm = 80.0
    beat = 60.0 / bpm
    bar = 4.0 * beat
    bars = 8
    total_sec = bars * bar  # 24.0 s
    n = int(round(total_sec * SR))
    t = np.arange(n, dtype=np.float64) / SR
    stems: dict[str, np.ndarray] = {k: np.zeros((n, 2), dtype=np.float64) for k in ("pad", "pulseDry", "airLow", "airMid")}
    # --- slowly breathing two-chord pad, circular crossfades ----------------
    sections = [
        (0, ["D3", "A3", "E4", "A4"], "D2"),
        (4, ["A2", "E3", "G3", "D4", "E4"], None),
    ]
    for si, (start_bar, notes, sub_note) in enumerate(sections):
        start_sec = start_bar * bar
        dur = 4 * bar + 1.8
        if sub_note:
            sig = sc.soft_pad(
                note_to_hz(sub_note), dur, amp=0.044, attack=3.3, release=3.9, bright=0.30,
                detune_cents=2.5, pan=0.0, seed=seed_of(f"AMB-02-sub-{si}"), lfo_depth=0.05,
            )
            sc.add_circular(stems["pad"], sig, int(round((start_sec - 0.9) * SR)))
        for pi, pn in enumerate(notes):
            sig = sc.soft_pad(
                note_to_hz(pn), dur, amp=0.048, attack=2.9, release=3.9, bright=0.38,
                detune_cents=3.4, pan=(-0.32, 0.28, -0.14, 0.34, -0.22)[pi % 5],
                seed=seed_of(f"AMB-02-pad-{si}-{pi}"), lfo_depth=0.05,
            )
            sc.add_circular(stems["pad"], sig, int(round((start_sec - 0.9) * SR)))
    # --- airy bed with slow periodic breath ---------------------------------
    air_low = sc.circular_stereo_air(n, seed_of("AMB-02-airlow"), 70.0, 500.0, slope_db_oct=-4.5, side_mix=0.35) * 0.013
    breath = 1.0 + 0.24 * np.sin(TWO_PI * 3.0 * t / total_sec + 0.4) + 0.06 * np.sin(TWO_PI * 7.0 * t / total_sec + 1.1)
    air_mid = sc.circular_stereo_air(n, seed_of("AMB-02-airmid"), 260.0, 1800.0, slope_db_oct=-4.3, side_mix=0.70)
    stems["airLow"] = air_low
    stems["airMid"] = air_mid * breath[:, None] * 0.0070
    # --- sparse soft pulses, irregular spacing, never every second ----------
    pulse_events = [
        (0, 0.0, "D3", 1.00), (0, 1.5, "A3", 0.55),
        (1, 0.0, "D3", 0.85), (1, 2.5, "E3", 0.38),
        (2, 0.0, "D3", 0.95), (2, 1.5, "A3", 0.52),
        (3, 0.0, "D3", 0.88), (3, 2.0, "A3", 0.50),
        (4, 0.0, "A2", 0.92), (4, 1.5, "E3", 0.55),
        (5, 0.0, "A2", 0.84), (5, 2.5, "D3", 0.36),
        (6, 0.0, "A2", 0.90), (6, 1.5, "E3", 0.52),
        (7, 0.0, "A2", 0.86), (7, 1.75, "E3", 0.48),
    ]
    for ei, (b, bt, pitch, acc) in enumerate(pulse_events):
        sig = sc.round_pluck(
            note_to_hz(pitch), 0.36, amp=0.088 * acc, bright=0.26, decay=0.30,
            attack=0.018, release=0.20, pan=(-0.12 if ei % 2 == 0 else 0.10),
            seed=seed_of(f"AMB-02-pulse-{ei}"),
        )
        sc.add_circular(stems["pulseDry"], sig, int(round((b * bar + bt * beat) * SR)))
    delay1 = int(round(0.75 * beat * SR))
    pulse_echo = np.roll(stems["pulseDry"][:, ::-1], delay1, axis=0) * 0.16 + np.roll(stems["pulseDry"], 2 * delay1, axis=0) * 0.06
    dry = stems["pad"] + stems["pulseDry"] + pulse_echo
    log_stems("AMB-02", {**stems, "pulseEcho": pulse_echo})
    ir = sc.make_reverb_ir(t60_s=2.2, predelay_ms=25.0, lowpass_hz=4000.0, highpass_hz=140.0,
                           seed=seed_of("AMB-02-reverb"), width=0.95)
    wet = sc.circular_convolve(dry, ir) * 0.22
    mix = dry + wet + stems["airLow"] + stems["airMid"]
    mix = sc.fft_eq(mix, hp_hz=30.0, lp_hz=6800.0, order=2)
    mix = mix - np.mean(mix, axis=0, keepdims=True)
    mastered = master_loop(mix, target_lufs=-26.3, tp_ceiling_db=-3.5, label="AMB-02")
    meta = {
        "tempoBpm": 80, "bars": 8, "beatsPerBar": 4,
        "key": "Dsus2 → A7sus4, calmly unresolved to loop back into Dsus2",
        "harmony": "two sustained pad chords (3 s each bar; chords change at 0 s and 12 s), slow crossfading pad attacks/releases",
        "pulsePattern": "1–2 soft low-mid pulses per bar, irregular spacing (0.75–1.875 s), circular dotted-eighth echo, no per-second tick and no real monitor tones",
        "soundSources": ["additive pad", "seeded low/mid airflow noise with slow periodic breath", "muted additive round pulses", "synthetic reverb"],
        "seed": seed_of("AMB-02"),
    }
    return mastered, meta


# ===========================================================================
# Master normalisation + export
# ===========================================================================
def master_loop(mix: np.ndarray, *, target_lufs: float, tp_ceiling_db: float, label: str) -> np.ndarray:
    """Normalise a circular stereo buffer to target integrated LUFS with a true-peak guard."""
    x = np.asarray(mix, dtype=np.float64)
    l0 = integrated_loudness(x)
    x = x * db_to_lin(target_lufs - l0)
    tp_db, _ = true_peak(x, 4)
    if tp_db > tp_ceiling_db:
        cut = tp_ceiling_db - tp_db
        x = x * db_to_lin(cut)
        print(f"  [{label}] true-peak guard applied: {cut:.2f} dB gain reduction to hit {tp_ceiling_db:.1f} dBTP")
    l1 = integrated_loudness(x)
    tp1, sp1 = true_peak(x, 4)
    print(f"  [{label}] mastered: integrated={l1:.2f} LUFS, truePeak={tp1:.2f} dBTP, samplePeak={sp1:.2f} dBFS, duration={len(x) / SR:.3f}s")
    if abs(l1 - target_lufs) > 0.8:
        print(f"  [{label}] WARNING: loudness deviates from target by {l1 - target_lufs:+.2f} LU")
    return x.astype(np.float32)


CHUNK_FRAMES = 16384  # chunked I/O avoids libsndfile's stack overflow on multi-million-frame buffers


def _write_chunked_audio(path: Path, data: np.ndarray, *, format: str, subtype: str, compression_level: float | None = None) -> None:
    """Write PCM/OGG in small contiguous chunks (soundfile 0.14 + libsndfile 1.2.2 on Windows).

    A single sf.write() of a multi-million-frame loop crashes with a native stack
    overflow on this platform; writing bounded chunks through SoundFile uses the
    same libsndfile encoder and yields a normal, gapless Vorbis stream.
    """
    path.parent.mkdir(parents=True, exist_ok=True)
    arr = np.ascontiguousarray(data, dtype=np.float32)
    channels = 1 if arr.ndim == 1 else int(arr.shape[1])
    with sf.SoundFile(
        str(path), mode="w", samplerate=SR, channels=channels,
        format=format, subtype=subtype, compression_level=compression_level,
    ) as handle:
        for start in range(0, arr.shape[0], CHUNK_FRAMES):
            handle.write(arr[start:start + CHUNK_FRAMES])


def encode_ogg(path: Path, stereo: np.ndarray, title: str) -> None:
    """Encode stereo float buffer (N,2) as OGG Vorbis q≈4 via libsndfile, in safe chunks.

    ``title`` is accepted for call-site documentation; OGG tags are intentionally
    omitted to keep container output deterministic across libsndfile builds.
    """
    del title
    _write_chunked_audio(path, stereo, format="OGG", subtype="VORBIS", compression_level=0.4)


def write_wav24(path: Path, stereo: np.ndarray) -> None:
    _write_chunked_audio(path, stereo, format="WAV", subtype="PCM_24")


LOOP_SPECS: list[dict[str, Any]] = [
    {
        "id": "MUS-01", "category": "bgm", "slug": "bgm-day-shift", "folder": "bgm",
        "title": "白班·日常底色", "englishTitle": "Day Shift · Everyday Ground",
        "targetLufs": -19.4, "compose": compose_mus01, "deliveryDurationSec": 108.0,
        "loopMethod": "circular synthesis: every pad note, pluck, pulse, rustle, echo and reverb tail is wrap-added/convolved modulo the 108.000 s buffer length; zero crossfade editing; OGG Vorbis granulepos preserves the exact decoded length.",
        "cue": "白班/常规阅读底乐：暖木拨奏主题、轻微电声脉冲、纸与空气；不抢阅读。",
        "suggestedScene": "day-shift / routine reading",
    },
    {
        "id": "MUS-02", "category": "bgm", "slug": "bgm-risk-tightening", "folder": "bgm",
        "title": "风险收紧", "englishTitle": "Tightening Thread",
        "targetLufs": -19.0, "compose": compose_mus02, "deliveryDurationSec": 60.0,
        "loopMethod": "circular synthesis modulo the 60.000 s buffer length (every event, echo and reverb tail wrapped); zero crossfade editing; OGG Vorbis granulepos preserves the exact decoded length.",
        "cue": "风险/急诊节奏层（调研原名“白班·风险收紧”）：同一动机的小调变体，钢片琴音色，低音张力与更清晰但不急促的八分脉冲；非警笛、非警报。",
        "suggestedScene": "risk-tightening / emergency-acuity rhythm layer (not a siren or alarm)",
    },
    {
        "id": "MUS-03", "category": "bgm", "slug": "bgm-review-warmth", "folder": "bgm",
        "title": "复盘·余温", "englishTitle": "Afterglow · Review",
        "targetLufs": -19.5, "compose": compose_mus03, "deliveryDurationSec": 80.0,
        "loopMethod": "circular synthesis modulo the 80.000 s buffer length (every event, echo and reverb tail wrapped); zero crossfade editing; OGG Vorbis granulepos preserves the exact decoded length.",
        "cue": "复盘/结局/夜班安静备用：主题的温暖简化重述，毡感键盘与长音铺底，平和收束但不煽情。",
        "suggestedScene": "debrief / ending / quiet night-shift fallback",
    },
    {
        "id": "AMB-01", "category": "ambience", "slug": "amb-day-clinic-roomtone", "folder": "ambience",
        "title": "白班诊室底噪", "englishTitle": "Day Clinic Room Tone",
        "targetLufs": -26.0, "compose": compose_amb01, "deliveryDurationSec": 40.0,
        "loopMethod": "periodic shaped-noise beds (generated via inverse FFT over the full 40.000 s loop), integer-cycle sinusoidal hum and LFOs, wrap-added rustles/bumps, circular reverb convolution; no seam; OGG Vorbis granulepos preserves the exact decoded length.",
        "cue": "白班非语言环境底噪：低房间底噪、缓慢通风感与极少量纸张/家具质感；不含人声、不克隆真实设备报警。",
        "suggestedScene": "day-shift clinic/workbench ambience",
    },
    {
        "id": "AMB-02", "category": "ambience", "slug": "amb-waiting-time-bed", "folder": "ambience",
        "title": "等待/时间层", "englishTitle": "Waiting Room · Time Passing",
        "targetLufs": -26.3, "compose": compose_amb02, "deliveryDurationSec": 24.0,
        "loopMethod": "circular synthesis modulo the 24.000 s buffer: pad crossfades, sparse pulses, dotted-eighth echo, noise beds and reverb are all wrapped; no seam; OGG Vorbis granulepos preserves the exact decoded length.",
        "cue": "等待/时间流逝的轻量底层：极慢呼吸铺底与每小节 1–2 个不规则间隔的柔和低脉冲，暗示等待在走但不催促；非监护仪滴答。",
        "suggestedScene": "waiting / time-pressure layer underneath BGM or dialogue-free UI",
    },
]


def build_manifest(out_dir: Path, docs_dir: Path, loop_results: dict[str, dict[str, Any]], sfx_results: dict[str, dict[str, Any]]) -> dict[str, Any]:
    assets: list[dict[str, Any]] = []
    generator_rel = "docs/audio/tools/synth_slice01.py"
    for spec in LOOP_SPECS:
        res = loop_results[spec["id"]]
        path: Path = res["path"]
        m = res["measured"]
        rel_pack = path.relative_to(out_dir).as_posix()
        try:
            rel_repo = path.resolve().relative_to(REPO_ROOT.resolve()).as_posix()
        except ValueError:
            rel_repo = path.as_posix()
        item: dict[str, Any] = {
            "id": spec["id"],
            "slug": spec["slug"],
            "category": spec["category"],
            "title": spec["title"],
            "englishTitle": spec["englishTitle"],
            "file": rel_repo,
            "fileRelativeToPack": rel_pack,
            "sha256": sha256_file(path),
            "bytes": path.stat().st_size,
            "format": "OGG Vorbis",
            "codec": "vorbis",
            "encoding": "libsndfile 1.2.2 / libvorbis VBR, compression_level=0.4 (~q4)",
            "sampleRate": SR,
            "channels": 2,
            "bitDepth": None,
            "durationMs": int(round(m["frames"] * 1000.0 / SR)),
            "durationSeconds": round(m["frames"] / SR, 6),
            "loop": {
                "isLoop": True,
                "loopStartMs": 0,
                "loopEndMs": int(round(m["frames"] * 1000.0 / SR)),
                "seamless": True,
                "seamlessScope": "Measured continuity of the circular master/decoded OGG buffer; no crossfade is applied at playback. Target-browser loop audition is still recommended.",
                "method": spec["loopMethod"],
                "fadeInMs": 0,
                "fadeOutMs": 0,
            },
            "loudness": {
                **m,
                "targetIntegratedLufs": spec["targetLufs"],
                "integratedLufsDelta": round(m["integratedLufs"] - spec["targetLufs"], 2),
                "measurementMethod": "Delivered OGG decoded to float; ITU-R BS.1770-4 integrated loudness (48 kHz K-weighting, 400 ms blocks / 100 ms hop, -70 LUFS absolute and -10 LU relative gates); 4x oversampled true peak.",
            },
            "masterReference": {
                "delivery": "not stored in git; regenerate 48 kHz / 24-bit stereo WAV from source with --masters-dir",
                "targetIntegratedLufs": spec["targetLufs"],
                "truePeakCeilingDbtp": -1.8,
            },
            "source": {
                "origin": "original-procedural-synthesis",
                "author": "Resident Doctor audio worker (AI-assisted code authored for this repository)",
                "date": PACK_DATE,
                "method": "Python/numpy additive synthesis, seeded PRNG noise, synthetic convolution reverb; no recordings, no sample libraries, no third-party audio assets.",
                "externalInputs": [],
                "generator": generator_rel,
                "synthCore": "docs/audio/tools/synth_core.py",
                "entry": f"render_loop('{spec['id']}')",
                "seed": res["meta"]["seed"],
            },
            "license": LICENSE_ID,
            "cue": spec["cue"],
            "suggestedScene": spec["suggestedScene"],
            "composition": {k: v for k, v in res["meta"].items()},
        }
        assets.append(item)

    for sid in sfx_results:
        res = sfx_results[sid]
        path: Path = res["path"]
        m = res["measured"]
        rel_pack = path.relative_to(out_dir).as_posix()
        try:
            rel_repo = path.resolve().relative_to(REPO_ROOT.resolve()).as_posix()
        except ValueError:
            rel_repo = path.as_posix()
        spec = res["spec"]
        item = {
            "id": spec["id"],
            "slug": spec["slug"],
            "category": "sfx",
            "title": spec["title"],
            "englishTitle": spec["englishTitle"],
            "file": rel_repo,
            "fileRelativeToPack": rel_pack,
            "sha256": sha256_file(path),
            "bytes": path.stat().st_size,
            "format": "WAV PCM",
            "codec": "pcm_s16le",
            "sampleRate": SR,
            "channels": 1,
            "bitDepth": 16,
            "durationMs": spec["durationMs"],
            "durationSeconds": round(spec["durationMs"] / 1000.0, 3),
            "loop": {"isLoop": False, "loopStartMs": None, "loopEndMs": None, "seamless": None, "fadeInMs": spec["fadeInMs"], "fadeOutMs": spec["fadeOutMs"]},
            "loudness": {
                **m,
                "targetSamplePeakDbfs": spec["peakDb"],
                "measurementMethod": "Delivered WAV decoded to float; sample peak = max |x| in dBFS; true peak = 4x oversampled (dBTP); lufsUngated = K-weighted ungated level reference only (too short for BS.1770 integrated gating); rmsDbfs across full file.",
                "integratedGateNote": "integratedLufs intentionally null: 400 ms gating blocks are not meaningful for 60–760 ms one-shots",
            },
            "source": {
                "origin": "original-procedural-synthesis",
                "author": "Resident Doctor audio worker (AI-assisted code authored for this repository)",
                "date": PACK_DATE,
                "method": "Python/numpy additive struck/mallet tones, soft sine sweeps and seeded band-limited noise; no recordings, no sample libraries, no third-party audio assets.",
                "externalInputs": [],
                "generator": generator_rel,
                "sfxDefinitions": "docs/audio/tools/sfx_slice01.py",
                "synthCore": "docs/audio/tools/synth_core.py",
                "entry": f"render_sfx('{spec['id']}')",
            },
            "license": LICENSE_ID,
            "cue": spec["cue"],
            "designNotes": spec["designNotes"],
        }
        assets.append(item)

    loop_assets = [a for a in assets if a["loop"]["isLoop"]]
    bgm = [a for a in assets if a["category"] == "bgm"]
    amb = [a for a in assets if a["category"] == "ambience"]
    sfx = [a for a in assets if a["category"] == "sfx"]
    manifest = {
        "schemaVersion": "1.0.0",
        "packId": PACK_ID,
        "packVersion": PACK_VERSION,
        "slice": "slice-01",
        "title": "《规培医生》A档首切片音频首包（零预算原创/程序化合成）",
        "projectRepo": PROJECT_REPO_URL,
        "branch": "feat/audio-slice-01",
        "generatedAt": datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
        "artDate": PACK_DATE,
        "license": {
            "spdx": "CC-BY-NC-SA-4.0",
            "name": LICENSE_ID,
            "url": LICENSE_URL,
            "scope": "original audio recordings (synthesised outputs), synthesis scripts and audio documentation in this pack; code portions are also available under the repository's MIT license at the recipient's option",
            "attribution": "《规培医生》音频 Worker / Resident Doctor audio worker — original procedural synthesis, " + PACK_DATE,
            "commercialUse": "Not permitted without separate permission (NC); derivatives share alike (SA); attribution required (BY).",
        },
        "provenance": {
            "origin": "100% original procedural synthesis in Python (numpy/scipy/soundfile); zero budget; no samples, recordings, third-party music/sound effects, subscriptions, or AI audio generators used",
            "externalAudioAssets": [],
            "recordingsUsed": [],
            "purchasedOrLicensedSamples": [],
            "cc0FallbackMaterialsUsed": [],
            "tools": "Python 3.12, numpy, scipy, soundfile/libsndfile 1.2.2 (OGG Vorbis writer, WAV writer), ffmpeg optional for independent EBU R128 verification only",
            "aiInvolvement": "All music, sound design, synthesis code, documentation and checks were authored in an AI-assisted coding session for this repository; no generative audio model was used.",
            "safetyNotes": [
                "No real medical device alarm recordings or clones; synthetic cues only.",
                "No high-frequency alarm spikes, sudden sirens, subliminal content or repeating flash-like audio patterns.",
                "MUS-02 uses a softer minor variation and muted low-mid pulses, not an alarm or siren.",
                "AMB-02 pulses are irregular (0.75–1.875 s) and never every second; no real monitor ticks.",
            ],
        },
        "formats": {
            "loops": "48 kHz stereo OGG Vorbis (libsndfile/libvorbis VBR, compression_level=0.4, ~q4); circular master with no added endpoint fade and exact decoded loop frame count; playback adds no crossfade.",
            "sfx": "48 kHz 16-bit mono WAV PCM (little-endian).",
            "masters": "24-bit WAV intermediate masters are not shipped. Regenerate 48 kHz / 24-bit stereo WAV masters for all five loops with: python docs/audio/tools/synth_slice01.py --masters-dir <MASTERS_DIR>",
        },
        "loudnessPolicy": {
            "loops": "BS.1770-4 integrated loudness measured on delivered OGG; BGM target -19.4 / -19.0 / -19.5 LUFS (within planned -20 to -18); ambience -26.0 / -26.3 LUFS (within planned -28 to -24).",
            "sfx": "Sample peak targets -5.6 to -3.3 dBFS (all files verified between -6 and -3 dBFS by design checks), true peak ceiling -1.0 dBTP.",
            "gainPolicy": "No dynamics compression or limiting in synthesis; master normalisation only. Master-normaliser has a true-peak guard at -1.8 dBTP (BGM) or -3.5 dBTP (ambience).",
            "measurement": "audio_common.py implements BS.1770-4 K-weighting, gated integrated loudness, momentary maximum and 4x oversampled true peak for 48 kHz. validate_slice01.py independently re-measures delivered files and cross-checks loops against ffmpeg ebur128.",
        },
        "integration": {
            "module": "src/audio/slice/index.ts",
            "reactHook": "src/audio/slice/useSliceAudio.ts",
            "controllerClass": "SliceAudioController",
            "defaultController": "getSliceAudioController()",
            "defaultMuted": True,
            "requiresFirstGesture": True,
            "gestureApi": ["enable()", "toggle()", "useSliceAudio().enableFromUserGesture()", "useSliceAudio().toggleFromUserGesture()"],
            "defaultVolumes": {"music": 0.6, "ambience": 0.5, "sfx": 0.75},
            "independentVolumeChannels": ["music", "ambience", "sfx"],
            "volumeRange": "Linear 0..1, rounded to 0.01; channels map directly to HTMLMediaElement.volume. sfx=0 refuses new one-shots.",
            "persistence": "Only the three volumes are stored under localStorage key resident-doctor.audio.slice01.v1 as {version:1,volumes}. enabled/muted and scene are never persisted: every page load starts silent and needs a fresh user gesture.",
            "scenePresets": {
                "day-shift": {"music": "MUS-01", "ambience": "AMB-01"},
                "risk-tightening": {"music": "MUS-02", "ambience": "AMB-02"},
                "debrief": {"music": "MUS-03", "ambience": None},
                "ending": {"music": "MUS-03", "ambience": None},
                "night-quiet": {"music": "MUS-03", "ambience": None},
            },
            "reducedMotion": "Separate preference, never read by the controller: prefers-reduced-motion does not mute, resume, delay or lengthen any wait and the controller never drives motion. The UI may disable only decorative motion/cue animation under that media query; audio, enabled state and timing stay unchanged. Reduced motion is not muted state.",
            "loopPlayback": "HTMLAudioElement with loop=true on two lazy background elements (music, ambience), created only in enable()/toggle() during a user gesture; background gain = channel linear volume x 200 ms linear fade-in via element.volume. Scene changes reuse an identical still-playing track (debrief/ending/night-quiet share MUS-03), otherwise pause old + start new with fade-in. No WebAudio graph and no playback crossfade: the circular master has zero added endpoint fade. Native loop is authoritative; an ended listener resets and replays only as fallback. Browser media loop is an HTMLAudioElement behavior, not JS beat scheduling.",
            "sfxPlayback": "Up to 16 lazy per-cue HTMLAudioElement one-shots, loop=false, currentTime reset to 0 on replay, volume = sfx channel. A rapid repeat restarts the same element; no overlapping polyphony or pooling.",
            "visibility": "On visibilitychange: hidden pauses all loops and SFX while keeping enabled=true; visible restarts the latest selected scene only if still enabled. disable() while hidden removes the visibility listener, so returning never restarts audio. window blur is not used.",
            "failureHandling": "Background NotAllowedError -> enabled=false, error='playback-blocked'; other background failures -> enabled=false, error='playback-failed'; missing Audio/factory -> enabled=false, error='audio-unavailable'. An SFX rejection leaves background playing and sets error ('playback-blocked' or 'sfx-playback-failed'). The next enable() call clears an informational error.",
            "propsSuggestion": "Host/UI only: call useSliceAudio() inside the UI settings panel or a dedicated audio component. Render a real <button> 开启声音/静音 that calls toggleFromUserGesture() (or enableFromUserGesture()) from onClick; never autoplay from useEffect/onLoad. Pass an explicit scene prop or derive presentation scene in the host and call setScene(scene). Render three range inputs (0..100) mapped to setVolume(channel, value/100), with displayed values from volumes. Call playSfx(id) only for the matching UI event after enabled. Keep reduced-motion handling in visual CSS/UI code only; never gate the controller on it.",
            "notHandledHere": ["No App.tsx/EducationView.tsx/UI file changed", "No visible UI or CSS injected", "No automatic narrative/clinical triggers", "No service worker/audio caching changes", "No Safari/iOS device test in this slice"],
        },
        "summary": {
            "assetCount": len(assets),
            "bgmCount": len(bgm), "ambienceCount": len(amb), "sfxCount": len(sfx),
            "bgmTotalDurationSeconds": round(sum(a["durationSeconds"] for a in bgm), 3),
            "ambienceTotalDurationSeconds": round(sum(a["durationSeconds"] for a in amb), 3),
            "sfxTotalDurationSeconds": round(sum(a["durationSeconds"] for a in sfx), 3),
            "loopTotalDurationSeconds": round(sum(a["durationSeconds"] for a in loop_assets), 3),
            "bgmTotalDurationDisplay": "4:08",
            "allFilesInsideAuthorizedAudioDocsDirs": True,
        },
        "theme": {
            "motiveName": "ward-round motif (original)",
            "scaleDegreesMajor": "5-1-2-3-2-1-6-5 | 5-1-2-3 | 3-2-1-6-5 | 6-5-4-3",
            "contourNotesMajor": "A4 D5 E5 F#5 / E5 D5 B4 A4 / A4 D5 E5 F#5 / E5 D5 B4 A4 / B4 D5 E5 F#5 / E5 D5 B4 A4 / A4 D5 E5 G5 / E5 C#5 D5 B4",
            "contourNotesMinorVariation": "A4 D5 E5 F5 / E5 D5 Bb4 A4 / A4 D5 E5 F5 / E5 D5 C5 / Bb4 D5 F5 D5 / C5 Bb4 A4 / A4 D5 E5 D5 / C#5 Bb4 A4",
            "usage": "MUS-01 wooden pluck, MUS-02 celesta minor-colour variation at 96 BPM, MUS-03 felt-key warm restatement at 72 BPM; SFX-11/SFX-15/SFX-16 quote fragments; SFX-02/03/07/10/12/14 use D-major / G-major functional degrees for a coherent tonal family.",
        },
        "assets": assets,
        "checks": {
            "validationScript": "docs/audio/tools/validate_slice01.py",
            "validationReport": "docs/audio/slice01-validation.json",
            "checkSummaryDoc": "docs/audio/slice01-checks.md",
            "integrationDoc": "docs/audio/slice01-integration.md",
            "sourcesAndLicenseDoc": "docs/audio/slice01-sources.md",
        },
        "generator": {
            "primaryScript": generator_rel,
            "modules": ["docs/audio/tools/audio_common.py", "docs/audio/tools/synth_core.py", "docs/audio/tools/sfx_slice01.py"],
            "reproduce": "python docs/audio/tools/synth_slice01.py && python docs/audio/tools/validate_slice01.py",
            "determinism": "All synthesis uses fixed seeds and deterministic math. Manifest generatedAt varies by run; audio content is deterministic for the same library versions.",
            "masterCommand": "python docs/audio/tools/synth_slice01.py --masters-dir <MASTERS_DIR>",
        },
    }
    return manifest


PACK_DATE = "2026-12-26"


def write_loops_and_sfx(out_dir: Path, docs_dir: Path, masters_dir: Path | None) -> None:
    t_start = time.time()
    out_dir.mkdir(parents=True, exist_ok=True)
    docs_dir.mkdir(parents=True, exist_ok=True)
    loop_results: dict[str, dict[str, Any]] = {}
    print("== Rendering circular loops ==")
    for spec in LOOP_SPECS:
        t0 = time.time()
        print(f"[{spec['id']}] {spec['title']} ({spec['deliveryDurationSec']:.1f}s) ...")
        mastered, meta = spec["compose"]()
        expected_n = int(round(spec["deliveryDurationSec"] * SR))
        if mastered.shape != (expected_n, 2):
            raise RuntimeError(f"{spec['id']} shape {mastered.shape} expected {(expected_n, 2)}")
        path = out_dir / spec["folder"] / f"{spec['slug']}.ogg"
        encode_ogg(path, mastered, spec["title"].encode("ascii", "ignore").decode() or spec["slug"])
        if masters_dir is not None:
            write_wav24(masters_dir / spec["folder"] / f"{spec['slug']}.master.wav", mastered)
        measured = measure_file(path, loop=True)
        loop_results[spec["id"]] = {"path": path, "measured": measured, "meta": meta}
        print(f"  -> {path.relative_to(out_dir).as_posix()} | {path.stat().st_size / 1024:.0f} KiB | {measured['frames'] / SR:.3f}s | I={measured['integratedLufs']:.2f} LUFS | TP={measured['truePeakDbtp']:.2f} dBTP | {time.time() - t0:.1f}s")
    print("== Rendering 16 SFX ==")
    sfx_results: dict[str, dict[str, Any]] = {}
    for spec in sfx_slice01.SFX_SPECS:
        t0 = time.time()
        sig = sfx_slice01.render_sfx(spec["id"])
        path = out_dir / "sfx" / f"{spec['slug']}.wav"
        path.parent.mkdir(parents=True, exist_ok=True)
        sf.write(str(path), np.ascontiguousarray(sig, dtype=np.float32), SR, subtype="PCM_16", format="WAV")
        measured = measure_file(path, loop=False)
        sfx_results[spec["id"]] = {"path": path, "measured": measured, "spec": spec}
        print(f"  [{spec['id']}] {spec['slug']}.wav | {spec['durationMs']}ms | peak={measured['samplePeakDbfs']:.2f} dBFS | TP={measured['truePeakDbtp']:.2f} dBTP | Iung={measured['lufsUngated']:.2f} LUFS | {time.time() - t0:.2f}s")
    manifest = build_manifest(out_dir, docs_dir, loop_results, sfx_results)
    manifest_path = docs_dir / "slice01-manifest.json"
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n"
    )
    print(f"== Wrote {manifest_path} ({manifest_path.stat().st_size} bytes) ==")
    print(f"== Done in {time.time() - t_start:.1f}s ==")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Generate slice-01 original procedural audio pack.")
    parser.add_argument("--out-dir", type=Path, default=DEFAULT_OUT_DIR, help="audio output directory (default public/audio/slice-01)")
    parser.add_argument("--docs-dir", type=Path, default=DEFAULT_DOCS_DIR, help="directory for slice01-manifest.json (default docs/audio)")
    parser.add_argument("--masters-dir", type=Path, default=None, help="optional directory to write 48 kHz / 24-bit WAV loop masters")
    args = parser.parse_args(argv)
    write_loops_and_sfx(args.out_dir.resolve(), args.docs_dir.resolve(), args.masters_dir.resolve() if args.masters_dir else None)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
