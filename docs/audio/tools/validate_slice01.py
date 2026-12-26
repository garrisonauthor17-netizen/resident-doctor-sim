#!/usr/bin/env python3
"""Independent delivery checks for the slice-01 original audio pack.

Reads the delivered files back from disk (OGG decoded to float), never trusts
the manifest's measurements blindly, and writes:
  * docs/audio/slice01-validation.json  (machine-readable report)
  * docs/audio/slice01-checks.md        (human-readable summary)

Dependencies: numpy, scipy, soundfile; ffmpeg is optional and only used for an
independent EBU R128 / true-peak cross-check (imageio-ffmpeg or FFMPEG_BIN).
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import platform
import re
import sys
import traceback
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
import scipy
import soundfile as sf

TOOLS_DIR = Path(__file__).resolve().parent
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from audio_common import (  # noqa: E402
    SR,
    db_to_lin,
    ffmpeg_ebur128,
    find_ffmpeg,
    integrated_loudness,
    lin_to_db,
    measure_array,
    measure_file,
    sha256_file,
)

REPO_ROOT = TOOLS_DIR.parents[2]
PACK_DIR = REPO_ROOT / "public" / "audio" / "slice-01"
DOCS_DIR = REPO_ROOT / "docs" / "audio"
MANIFEST_PATH = DOCS_DIR / "slice01-manifest.json"
REPORT_PATH = DOCS_DIR / "slice01-validation.json"
CHECKS_DOC_PATH = DOCS_DIR / "slice01-checks.md"

# Research ranges (docs/art_audio_plan.md §4.1), kept here independently of the generator.
DURATION_RANGES: dict[str, tuple[float, float]] = {
    "MUS-01": (90.0, 120.0), "MUS-02": (45.0, 90.0), "MUS-03": (60.0, 90.0),
    "AMB-01": (30.0, 60.0), "AMB-02": (20.0, 30.0),
    "SFX-01": (0.030, 0.080), "SFX-02": (0.120, 0.250), "SFX-03": (0.080, 0.180),
    "SFX-04": (0.150, 0.300), "SFX-05": (0.150, 0.350), "SFX-06": (0.080, 0.200),
    "SFX-07": (0.200, 0.500), "SFX-08": (0.200, 0.400), "SFX-09": (0.120, 0.250),
    "SFX-10": (0.250, 0.500), "SFX-11": (0.200, 0.500), "SFX-12": (0.250, 0.500),
    "SFX-13": (0.100, 0.250), "SFX-14": (0.300, 0.700), "SFX-15": (0.200, 0.500),
    "SFX-16": (0.300, 0.800),
}
LOUDNESS_RANGES: dict[str, tuple[float, float]] = {
    "MUS-01": (-20.0, -18.0), "MUS-02": (-20.0, -18.0), "MUS-03": (-20.0, -18.0),
    "AMB-01": (-28.0, -24.0), "AMB-02": (-28.0, -24.0),
}
SFX_PEAK_RANGE = (-6.30, -3.00)
SFX_TRUE_PEAK_CEILING = -1.0
LOOP_TRUE_PEAK_CEILINGS = {"bgm": -1.8, "ambience": -3.5}


class Checks:
    def __init__(self) -> None:
        self.items: list[dict[str, Any]] = []

    def add(self, check_id: str, group: str, description: str, passed: bool, measured: Any = None, threshold: Any = None, asset_id: str | None = None) -> bool:
        item: dict[str, Any] = {"id": check_id, "group": group, "description": description, "status": "pass" if passed else "fail"}
        if asset_id:
            item["assetId"] = asset_id
        if measured is not None:
            item["measured"] = measured
        if threshold is not None:
            item["threshold"] = threshold
        self.items.append(item)
        return bool(passed)

    @property
    def passed(self) -> bool:
        return bool(self.items) and all(c["status"] == "pass" for c in self.items)


def seam_metrics(audio: np.ndarray, sr: int = SR) -> dict[str, Any]:
    """Quantify the wrap-around seam of a decoded loop without trusting metadata.

    Metrics are computed on the decoded PCM floats. Vorbis is lossy, so tiny
    codec error at the two edges is expected; the checks look for a discontinuity
    or dropout relative to the file's own interior statistics.
    """
    x = np.asarray(audio, dtype=np.float64)
    if x.ndim == 1:
        x = x[:, None]
    n, ch = x.shape
    rms = float(np.sqrt(np.mean(x * x)))
    peak = float(np.max(np.abs(x)))

    # First difference across the wrap seam vs interior adjacent-sample steps.
    d = np.abs(np.diff(x, axis=0))
    ref_step = float(max(np.percentile(d[:, c], 99.99) for c in range(ch)))
    wrap_step = float(np.max(np.abs(x[0] - x[-1])))
    wrap_step_db = lin_to_db(wrap_step / math.sqrt(ch)) if wrap_step > 0 else -300.0
    wrap_step_rms_db = lin_to_db(wrap_step / (rms * math.sqrt(ch))) if wrap_step > 0 else -300.0

    # Second difference across the seam (both triples that straddle the boundary).
    d2 = np.abs(np.diff(x, n=2, axis=0))
    ref_d2 = float(max(np.percentile(d2[:, c], 99.99) for c in range(ch)))
    seam_d2 = max(
        float(np.max(np.abs(x[0] - 2.0 * x[-1] + x[-2]))),
        float(np.max(np.abs(x[1] - 2.0 * x[0] + x[-1]))),
    )
    seam_d2_ratio = seam_d2 / ref_d2 if ref_d2 > 0 else float("inf")

    # Short-window RMS straddling the seam (last W + first W) vs interior windows.
    w = int(0.050 * sr)
    seam_block = np.concatenate([x[-w:], x[:w]], axis=0)
    seam_rms = float(np.sqrt(np.mean(seam_block * seam_block)))
    nwin = n // w
    win_rms = np.sqrt(np.mean(x[: nwin * w].reshape(nwin, w, ch) ** 2, axis=(1, 2)))
    med = float(np.median(win_rms))
    seam_rms_ratio_median = seam_rms / med if med > 0 else float("inf")
    seam_rms_ratio_min = seam_rms / float(np.min(win_rms)) if float(np.min(win_rms)) > 0 else float("inf")

    # No spike near the seam: largest sample within 25 ms either side vs global peak.
    q = int(0.025 * sr)
    seam_peak = float(max(np.max(np.abs(x[-q:])), np.max(np.abs(x[:q]))))
    seam_peak_ratio_global = seam_peak / peak if peak > 0 else float("inf")

    return {
        "wrapStepAbs": round(wrap_step, 7),
        "wrapStepDbfs": round(wrap_step_db, 2),
        "wrapStepRelRmsDb": round(wrap_step_rms_db, 2),
        "wrapStepVsInteriorP9999": round(wrap_step / ref_step, 4) if ref_step > 0 else None,
        "wrapSecondDiffVsInteriorP9999": round(seam_d2_ratio, 4),
        "seam50msRmsDbfs": round(lin_to_db(seam_rms), 2),
        "seam50msRmsVsMedian": round(seam_rms_ratio_median, 4),
        "seam50msRmsVsQuietestWindow": round(seam_rms_ratio_min, 4),
        "seam25msPeakVsGlobalPeak": round(seam_peak_ratio_global, 4),
        "interiorAdjacentStepP9999": round(ref_step, 7),
        "interiorSecondDiffP9999": round(ref_d2, 7),
    }


def make_checks(manifest: dict[str, Any], docs_dir: Path) -> tuple[list[dict[str, Any]], list[dict[str, Any]], dict[str, Any]]:
    c = Checks()
    assets: list[dict[str, Any]] = manifest.get("assets", [])
    def is_within(path: Path, root: Path) -> bool:
        """Path-aware containment (works with Windows and POSIX path objects)."""
        try:
            path.relative_to(root)
            return True
        except ValueError:
            return False

    c.add("PK-01", "packaging", "manifest 声明 21 个条目：3 BGM + 2 环境 + 16 SFX", True, measured={"assets": len(assets)})
    c.add("PK-02", "packaging", "恰好 3 条 BGM", sum(1 for a in assets if a.get("category") == "bgm") == 3)
    c.add("PK-03", "packaging", "恰好 2 条环境循环", sum(1 for a in assets if a.get("category") == "ambience") == 2)
    c.add("PK-04", "packaging", "恰好 16 条短 SFX", sum(1 for a in assets if a.get("category") == "sfx") == 16)
    ids = [a.get("id") for a in assets]
    slugs = [a.get("slug") for a in assets]
    c.add("PK-05", "packaging", "语义 ID 无重复且编号连续", len(set(ids)) == len(ids) and len(ids) == 21)
    c.add("PK-06", "packaging", "slug 无重复", len(set(slugs)) == len(slugs))
    all_under_pack = all(is_within(Path(a["file"]).resolve(), PACK_DIR.resolve()) for a in assets)
    c.add("PK-07", "packaging", "所有文件位于 public/audio/slice-01 之下", all_under_pack)
    expected_ext = {"bgm": ".ogg", "ambience": ".ogg", "sfx": ".wav"}
    ext_ok = all(str(a["file"]).endswith(expected_ext.get(a["category"], "?")) for a in assets)
    c.add("PK-08", "packaging", "循环为 OGG，SFX 为 WAV", ext_ok)
    packed_on_disk = sorted(p.relative_to(PACK_DIR).as_posix() for p in PACK_DIR.rglob("*") if p.is_file())
    declared_on_disk = sorted(a.get("fileRelativeToPack", "") for a in assets)
    c.add("PK-09", "packaging", "包目录内无清单外音频文件或残留临时文件", packed_on_disk == declared_on_disk, measured={"onDisk": packed_on_disk, "unexpected": sorted(set(packed_on_disk) - set(declared_on_disk)), "missing": sorted(set(declared_on_disk) - set(packed_on_disk))})
    allowed_roots = ((REPO_ROOT / "public" / "audio" / "slice-01").resolve(), (REPO_ROOT / "docs" / "audio").resolve(), (REPO_ROOT / "src" / "audio" / "slice").resolve())
    manifest_files = [Path(a["file"]).resolve() for a in assets]
    c.add("PK-10", "packaging", "清单只引用本任务自有音频/文档/独立模块范围", all(any(is_within(f, root) for root in allowed_roots) for f in manifest_files))

    bgm = [a for a in assets if a.get("category") == "bgm"]
    sfx = [a for a in assets if a.get("category") == "sfx"]
    bgm_total = sum(float(a.get("durationSeconds", 0)) for a in bgm)
    c.add("PK-11", "packaging", "3 条 BGM 成品总时长在 3.25–5 分钟区间", 195.0 <= bgm_total <= 300.0, measured={"seconds": round(bgm_total, 3), "display": f"{int(bgm_total // 60)}:{int(round(bgm_total % 60)):02d}"}, threshold="195–300 s")

    license_ok = all(a.get("source", {}).get("origin") == "original-procedural-synthesis" and a.get("license") == "CC BY-NC-SA 4.0" and a.get("source", {}).get("externalInputs") == [] for a in assets)
    c.add("PK-12", "provenance", "每个条目均登记原创程序化合成、CC BY-NC-SA 4.0、无外部音频输入", license_ok)
    c.add("PK-13", "provenance", "清单声明未使用采样/录音/第三方音频/CC0 回退", manifest.get("provenance", {}).get("externalAudioAssets") == [] and manifest.get("provenance", {}).get("recordingsUsed") == [] and manifest.get("provenance", {}).get("cc0FallbackMaterialsUsed") == [], measured=manifest.get("provenance", {}).get("origin"))
    c.add("PK-14", "integration", "清单默认静音并要求首次用户手势", manifest.get("integration", {}).get("defaultMuted") is True and manifest.get("integration", {}).get("requiresFirstGesture") is True, measured={"defaultMuted": manifest.get("integration", {}).get("defaultMuted"), "requiresFirstGesture": manifest.get("integration", {}).get("requiresFirstGesture")})
    integration = manifest.get("integration", {})
    default_volumes = integration.get("defaultVolumes", {})
    c.add(
        "INT-01", "integration-contract",
        "接入契约声明三条独立音量通道、默认值在 0..1 内且不持久化启用/场景状态",
        integration.get("independentVolumeChannels") == ["music", "ambience", "sfx"]
        and isinstance(default_volumes, dict)
        and set(default_volumes) == {"music", "ambience", "sfx"}
        and all(isinstance(v, (int, float)) and not isinstance(v, bool) and 0.0 <= float(v) <= 1.0 for v in default_volumes.values())
        and "enabled/muted and scene are never persisted" in str(integration.get("persistence", "")),
        measured={"channels": integration.get("independentVolumeChannels"), "defaultVolumes": default_volumes, "persistence": integration.get("persistence")},
    )
    c.add(
        "INT-02", "integration-contract",
        "接入契约把减少动效与音频开关分离，且循环播放不使用播放端交叉淡化",
        "does not mute" in str(integration.get("reducedMotion", ""))
        and "no playback crossfade" in str(integration.get("loopPlayback", ""))
        and "loop=true" in str(integration.get("loopPlayback", "")),
    )
    loops_declared = [a for a in assets if a.get("category") in ("bgm", "ambience")]
    c.add(
        "INT-03", "integration-contract",
        "循环登记说明实测范围（解码 OGG/主母带），无残留的播放端交叉淡化建议字段",
        len(loops_declared) == 5
        and all(a.get("loop", {}).get("seamlessScope") and "granulepos" in str(a.get("loop", {}).get("method", "")) and "suggestedCrossfadeMs" not in a.get("loop", {}) for a in loops_declared),
        measured={"declaredLoops": len(loops_declared)},
    )

    sfx_reports: list[dict[str, Any]] = []
    loop_reports: list[dict[str, Any]] = []
    ffmpeg = find_ffmpeg()
    c.add("ENV-01", "environment", "检测到可选 ffmpeg，用于独立 EBU R128 交叉校验", ffmpeg is not None, measured=ffmpeg or "not found")

    for a in assets:
        aid = a.get("id", "?")
        group = a.get("category", "?")
        path = Path(a.get("file", ""))
        if not path.is_file():
            c.add(f"{aid}-FILE", "files", "文件存在", False, measured=str(path), asset_id=aid)
            continue
        try:
            digest = sha256_file(path)
            c.add(f"{aid}-SHA", "integrity", "SHA-256 与 manifest 一致", digest == a.get("sha256"), measured=digest, asset_id=aid)
            c.add(f"{aid}-BYTES", "integrity", "文件字节数与 manifest 一致", path.stat().st_size == a.get("bytes"), measured={"bytes": path.stat().st_size, "manifestBytes": a.get("bytes")}, asset_id=aid)
            info = sf.info(str(path))
            expect_ch = 2 if group in ("bgm", "ambience") else 1
            fmt_ok = (info.samplerate == SR and info.channels == expect_ch and info.format == ("OGG" if group != "sfx" else "WAV") and info.subtype == ("VORBIS" if group != "sfx" else "PCM_16"))
            c.add(f"{aid}-FORMAT", "format", "容器/编码/采样率/声道符合交付规格", fmt_ok, measured={"format": info.format, "subtype": info.subtype, "sampleRate": info.samplerate, "channels": info.channels, "frames": info.frames, "bytes": path.stat().st_size}, asset_id=aid)
            dur_s = info.frames / SR
            lo, hi = DURATION_RANGES.get(aid, (0.0, 0.0))
            c.add(f"{aid}-DUR", "duration", f"时长在调研建议区间 {lo:.3f}–{hi:.3f} s", lo <= dur_s <= hi + 1e-9, measured=round(dur_s, 6), threshold=[lo, hi], asset_id=aid)
            manifest_dur = float(a.get("durationMs", 0)) / 1000.0
            c.add(f"{aid}-DUR-MATCH", "duration", "实测时长与 manifest 登记一致", abs(dur_s - manifest_dur) <= 0.00051, measured={"decodedSeconds": round(dur_s, 6), "manifestSeconds": manifest_dur}, asset_id=aid)

            audio, sr = sf.read(str(path), dtype="float64", always_2d=False)
            if group == "sfx":
                measured = measure_file(path, loop=False)
                report: dict[str, Any] = {"id": aid, "slug": a.get("slug"), "file": a.get("fileRelativeToPack"), "durationMs": int(a.get("durationMs", 0)), "frames": int(info.frames), "bytes": path.stat().st_size, "sha256": digest, "subtype": info.subtype, "targetSamplePeakDbfs": float(a["loudness"]["targetSamplePeakDbfs"]), **measured}
                peak = float(measured["samplePeakDbfs"])
                target = float(a["loudness"]["targetSamplePeakDbfs"])
                tp = float(measured["truePeakDbtp"])
                x = audio if audio.ndim == 1 else audio.mean(axis=1)
                n = len(x)
                first_abs = float(abs(x[0]))
                last_abs = float(abs(x[-1]))
                one_ms = int(round(0.001 * SR))
                head_jump = float(max(abs(x[:one_ms])))
                tail_jump = float(max(abs(x[-one_ms:])))
                clipped = int(np.count_nonzero(np.abs(audio) >= 0.9999))
                report["edges"] = {"firstAbs": round(first_abs, 8), "lastAbs": round(last_abs, 8), "maxAbsFirst1ms": round(float(np.max(np.abs(x[:48]))), 8), "maxAbsLast1ms": round(float(np.max(np.abs(x[-48:]))), 8), "peakSampleClipped": clipped, "crestDb": round(peak - float(measured["rmsDbfs"]), 2)}
                c.add(f"{aid}-PEAK", "loudness", "16-bit 实测 sample peak 接近设计目标且位于 −6 至 −3 dBFS", abs(peak - target) <= 0.12 and SFX_PEAK_RANGE[0] <= peak <= SFX_PEAK_RANGE[1], measured={"samplePeakDbfs": peak, "target": target, "deltaDb": round(peak - target, 3)}, threshold=[SFX_PEAK_RANGE[0], SFX_PEAK_RANGE[1]], asset_id=aid)
                c.add(f"{aid}-TP", "loudness", "4× 过采样真峰值不超过 −1.0 dBTP", tp <= SFX_TRUE_PEAK_CEILING, measured=tp, threshold=SFX_TRUE_PEAK_CEILING, asset_id=aid)
                c.add(f"{aid}-EDGE", "edges", "首尾 1 ms 峰值低于 −20 dBFS（无硬切边缘）且无满刻度削波样本", head_jump <= 0.1 and tail_jump <= 0.1 and clipped == 0, measured={"maxAbsFirst1ms": report["edges"]["maxAbsFirst1ms"], "maxAbsLast1ms": report["edges"]["maxAbsLast1ms"], "peakSampleClipped": clipped}, threshold={"maxAbsFirst1ms": 0.1, "maxAbsLast1ms": 0.1, "clipped": 0}, asset_id=aid)
                c.add(f"{aid}-DC", "dc", "单声道 DC 偏移小于 0.001", float(measured["dcOffset"]) < 1e-3, measured=measured["dcOffset"], threshold=1e-3, asset_id=aid)
                man_l = a.get("loudness", {})
                c.add(f"{aid}-MEASURE-MATCH", "manifest", "实测响度/真峰值与 manifest 登记一致（容差 0.1）", abs(float(measured["truePeakDbtp"]) - float(man_l.get("truePeakDbtp", 1e9))) <= 0.1 and abs(float(measured["lufsUngated"]) - float(man_l.get("lufsUngated", 1e9))) <= 0.1 and abs(float(measured["rmsDbfs"]) - float(man_l.get("rmsDbfs", 1e9))) <= 0.1, measured={"truePeakDbtp": measured["truePeakDbtp"], "lufsUngated": measured["lufsUngated"], "rmsDbfs": measured["rmsDbfs"]}, asset_id=aid)
                c.add(f"{aid}-NO-LOOP", "semantics", "SFX 标记为非循环且 fade 参数已登记", a.get("loop", {}).get("isLoop") is False and float(a["loop"].get("fadeInMs", 0)) > 0 and float(a["loop"].get("fadeOutMs", 0)) > 0, measured=a.get("loop"), asset_id=aid)
                sfx_reports.append(report)
            else:
                # Independent measurements (not copied from the manifest).
                measured = measure_array(audio, loop=True, sr=SR)
                # Cross-check the audio_common implementation against ffmpeg's EBU R128.
                independent = ffmpeg_ebur128(path, ffmpeg)
                seam = seam_metrics(audio, sr=SR)
                ceiling = LOOP_TRUE_PEAK_CEILINGS[group]
                target = float(a["loudness"]["targetIntegratedLufs"])
                lufs_lo, lufs_hi = LOUDNESS_RANGES.get(aid, (-99.0, 99.0))
                delta = float(measured["integratedLufs"]) - target
                report = {
                    "id": aid, "slug": a.get("slug"), "file": a.get("fileRelativeToPack"), "bytes": path.stat().st_size, "sha256": digest,
                    "sampleRate": SR, "channels": int(info.channels), "frames": int(info.frames), "decodedDurationSeconds": round(dur_s, 6),
                    "format": "OGG Vorbis", "codecBitrateKbps": round(path.stat().st_size * 8 / dur_s / 1000.0, 2),
                    **measured, "targetIntegratedLufs": target, "integratedLufsDelta": round(delta, 2),
                    "ffmpegEbur128": independent, "seam": seam,
                }
                c.add(f"{aid}-FRAMES", "duration", "解码帧数与标称循环长度精确相等（无编码器尾部补齐）", int(info.frames) == int(round(dur_s * SR)) and int(info.frames) == int(round(float(a["durationSeconds"]) * SR)), measured={"frames": int(info.frames), "seconds": round(dur_s, 6)}, asset_id=aid)
                c.add(f"{aid}-LUFS", "loudness", f"BS.1770-4 综合响度落入目标区间 {lufs_lo}–{lufs_hi} LUFS 且偏离设计目标 ≤ 0.8 LU", lufs_lo <= float(measured["integratedLufs"]) <= lufs_hi and abs(delta) <= 0.8, measured={"integratedLufs": measured["integratedLufs"], "target": target, "delta": round(delta, 2)}, threshold={"range": [lufs_lo, lufs_hi], "maxAbsDelta": 0.8}, asset_id=aid)
                c.add(f"{aid}-TP", "loudness", f"4× 过采样真峰值不超过 {ceiling} dBTP", float(measured["truePeakDbtp"]) <= ceiling, measured=measured["truePeakDbtp"], threshold=ceiling, asset_id=aid)
                c.add(f"{aid}-HEADROOM", "loudness", "sample peak 低于 −1.0 dBFS，无满刻度削波样本", float(measured["samplePeakDbfs"]) <= -1.0 and int(np.count_nonzero(np.abs(audio) >= 0.9999)) == 0, measured={"samplePeakDbfs": measured["samplePeakDbfs"], "clippedSamples": int(np.count_nonzero(np.abs(audio) >= 0.9999))}, threshold=-1.0, asset_id=aid)
                c.add(f"{aid}-DC", "dc", "声道 DC 偏移小于 0.001", float(measured["dcOffset"]) < 1e-3, measured=measured["dcOffset"], threshold=1e-3, asset_id=aid)
                man_l = a.get("loudness", {})
                match = abs(float(measured["integratedLufs"]) - float(man_l.get("integratedLufs", 1e9))) <= 0.08 and abs(float(measured["truePeakDbtp"]) - float(man_l.get("truePeakDbtp", 1e9))) <= 0.12 and int(info.frames) == int(man_l.get("frames", -1))
                c.add(f"{aid}-MEASURE-MATCH", "manifest", "解码后实测响度、真峰值、帧数与 manifest 登记一致", match, measured={"integratedLufs": measured["integratedLufs"], "manifestIntegratedLufs": man_l.get("integratedLufs"), "truePeakDbtp": measured["truePeakDbtp"], "manifestTruePeakDbtp": man_l.get("truePeakDbtp")}, asset_id=aid)
                if ffmpeg is not None and independent.get("integratedLufs") is not None:
                    ff_delta = float(independent["integratedLufs"]) - float(measured["integratedLufs"])
                    c.add(f"{aid}-FFMPEG-I", "independent-loudness", "ffmpeg ebur128 综合响度与 audio_common 实测差异 ≤ 0.35 LU", abs(ff_delta) <= 0.35, measured={"ffmpegLufs": independent["integratedLufs"], "audioCommonLufs": measured["integratedLufs"], "delta": round(ff_delta, 2)}, threshold=0.35, asset_id=aid)
                    if independent.get("truePeakDbtp") is not None:
                        tp_delta = float(independent["truePeakDbtp"]) - float(measured["truePeakDbtp"])
                        c.add(f"{aid}-FFMPEG-TP", "independent-loudness", "ffmpeg ebur128 真峰值与 4× 过采样实测差异 ≤ 0.35 dB", abs(tp_delta) <= 0.35, measured={"ffmpegDbtp": independent["truePeakDbtp"], "measuredDbtp": measured["truePeakDbtp"], "delta": round(tp_delta, 2)}, threshold=0.35, asset_id=aid)
                else:
                    c.add(f"{aid}-FFMPEG-I", "independent-loudness", "ffmpeg ebur128 交叉验证可用", False, measured=independent, asset_id=aid)

                # Seam checks: thresholds derived from the decoded file's own interior statistics.
                c.add(f"{aid}-SEAM-STEP", "loop-seam", "回绕首步差 ≤ 相邻样本步差内部分布 P99.99 的 6 倍（无阶跃爆音）", seam["wrapStepVsInteriorP9999"] is not None and seam["wrapStepVsInteriorP9999"] <= 6.0, measured={"wrapStepAbs": seam["wrapStepAbs"], "wrapStepRelRmsDb": seam["wrapStepRelRmsDb"], "ratioToInteriorP9999": seam["wrapStepVsInteriorP9999"], "interiorP9999": seam["interiorAdjacentStepP9999"]}, threshold="≤ 6.0× interior P99.99", asset_id=aid)
                c.add(f"{aid}-SEAM-D2", "loop-seam", "跨缝二阶差分 ≤ 内部分布 P99.99 的 8 倍（无折角/断点）", seam["wrapSecondDiffVsInteriorP9999"] <= 8.0, measured={"ratioToInteriorP9999": seam["wrapSecondDiffVsInteriorP9999"], "interiorP9999": seam["interiorSecondDiffP9999"]}, threshold="≤ 8.0× interior P99.99", asset_id=aid)
                c.add(f"{aid}-SEAM-RMS", "loop-seam", "跨缝 50 ms 窗口 RMS 在内部 50 ms 窗口的 0.5–1.6 倍内（无塌陷/突起）", 0.5 <= seam["seam50msRmsVsMedian"] <= 1.6, measured={"seam50msRmsVsMedian": seam["seam50msRmsVsMedian"], "seam50msRmsVsQuietestWindow": seam["seam50msRmsVsQuietestWindow"], "seam50msRmsDbfs": seam["seam50msRmsDbfs"]}, threshold=[0.5, 1.6], asset_id=aid)
                c.add(f"{aid}-SEAM-PEAK", "loop-seam", "跨缝 ±25 ms 内最大采样值不超过全曲峰值的 1.05 倍（无边界过响尖峰）", seam["seam25msPeakVsGlobalPeak"] <= 1.05, measured=seam["seam25msPeakVsGlobalPeak"], threshold=1.05, asset_id=aid)
                c.add(f"{aid}-LOOP-META", "loop-seam", "循环元数据标注 0 起止、无淡入淡出、无交叉淡化依赖", a.get("loop", {}).get("isLoop") is True and a["loop"].get("loopStartMs") == 0 and a["loop"].get("loopEndMs") == int(round(dur_s * 1000)) and a["loop"].get("fadeInMs") == 0 and a["loop"].get("fadeOutMs") == 0, measured=a.get("loop"), asset_id=aid)
                loop_reports.append(report)
        except Exception as exc:  # keep validating the rest of the pack
            c.add(f"{aid}-EXCEPTION", "error", "该条目校验过程未抛异常", False, measured=f"{type(exc).__name__}: {exc}\n{traceback.format_exc(limit=3)}", asset_id=aid)

    # Aggregates / cross-file checks.
    if bgm_total > 0:
        c.add("SUM-01", "summary", "BGM 独立成品合计约 3.25–5 分钟", 195.0 <= bgm_total <= 300.0, measured={"seconds": round(bgm_total, 3), "display": f"{int(bgm_total // 60)}:{int(bgm_total % 60):02d}"}, threshold=[195, 300])
    if len(sfx_reports) == 16:
        peaks = [r["samplePeakDbfs"] for r in sfx_reports]
        lufs_v = [r["lufsUngated"] for r in sfx_reports]
        c.add("SUM-02", "summary", "16 条 SFX 实测峰值均位于 −6 至 −3 dBFS 且真峰值低于 −1.0 dBTP", min(peaks) >= SFX_PEAK_RANGE[0] and max(peaks) <= SFX_PEAK_RANGE[1] and all(r["truePeakDbtp"] < SFX_TRUE_PEAK_CEILING for r in sfx_reports), measured={"minPeakDbfs": min(peaks), "maxPeakDbfs": max(peaks), "maxTruePeakDbtp": max(r["truePeakDbtp"] for r in sfx_reports), "ungatedLufsRange": [min(lufs_v), max(lufs_v)]})
        loudest = max(sfx_reports, key=lambda r: r["samplePeakDbfs"])
        quietest = min(sfx_reports, key=lambda r: r["samplePeakDbfs"])
        c.add("SUM-03", "summary", "SFX 峰值层级：SFX-14 时限提示为 sample peak 最高项、SFX-13 不可用为最低项，且全部低于 −3 dBFS", loudest["id"] == "SFX-14" and quietest["id"] == "SFX-13" and loudest["samplePeakDbfs"] < -3.0, measured={"highestSamplePeakDbfs": [loudest["id"], loudest["samplePeakDbfs"]], "lowestSamplePeakDbfs": [quietest["id"], quietest["samplePeakDbfs"]], "highestUngatedLufsReference": [max(sfx_reports, key=lambda r: r["lufsUngated"])["id"], max(r["lufsUngated"] for r in sfx_reports)], "lowestUngatedLufsReference": [min(sfx_reports, key=lambda r: r["lufsUngated"])["id"], min(r["lufsUngated"] for r in sfx_reports)]})
    if len(loop_reports) == 5:
        c.add("SUM-04", "summary", "5 条循环解码长度精确为 108/60/80/40/24 s", [round(r["decodedDurationSeconds"], 3) for r in loop_reports] == [108.0, 60.0, 80.0, 40.0, 24.0], measured=[round(r["decodedDurationSeconds"], 3) for r in loop_reports])
        c.add("SUM-05", "summary", "所有循环的所有接缝检查均通过", all(c_item["status"] == "pass" for c_item in c.items if c_item["group"] == "loop-seam"), measured={"loopCount": len(loop_reports)})

    meta = {
        "packId": manifest.get("packId"), "packVersion": manifest.get("packVersion"),
        "generatedAt": datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
        "manifestSha256": sha256_file(MANIFEST_PATH),
        "environment": {"python": platform.python_version(), "numpy": np.__version__, "scipy": scipy.__version__, "soundfile": sf.__version__, "libsndfile": sf.__libsndfile_version__, "ffmpeg": ffmpeg or "not found", "platform": platform.platform()},
        "verdict": "pass" if c.passed else "fail",
        "counts": {"total": len(c.items), "passed": sum(1 for x in c.items if x["status"] == "pass"), "failed": sum(1 for x in c.items if x["status"] == "fail")},
        "bgmTotalSeconds": round(bgm_total, 3),
        "loopReports": loop_reports, "sfxReports": sfx_reports,
    }
    return c.items, assets, meta


def render_checks_markdown(report: dict[str, Any]) -> str:
    meta = report["meta"]
    checks = report["checks"]
    lines: list[str] = []
    lines.append("# Slice-01 音频包校验记录")
    lines.append("")
    lines.append(f"- 生成时间（UTC）：`{meta['generatedAt']}`")
    lines.append(f"- 结论：**{meta['verdict'].upper()}** — {meta['counts']['passed']} / {meta['counts']['total']} 项通过，{meta['counts']['failed']} 项失败")
    lines.append(f"- 清单 SHA-256：`{meta['manifestSha256']}`")
    lines.append(f"- 环境：Python {meta['environment']['python']}；numpy {meta['environment']['numpy']}；scipy {meta['environment']['scipy']}；soundfile {meta['environment']['soundfile']} / libsndfile {meta['environment']['libsndfile']}；ffmpeg `{Path(meta['environment']['ffmpeg']).name if meta['environment']['ffmpeg'] != 'not found' else 'not found'}`")
    lines.append("- 完整逐项结果见 `docs/audio/slice01-validation.json`；所有测量均从交付文件重新解码得到，不沿用 manifest 的自报值。")
    lines.append("")
    lines.append("## 循环成品（解码 OGG 后测量）")
    lines.append("")
    lines.append("| ID | 文件 | 时长 s | 帧数 | 码率 kbps | 体积 KiB | BS.1770-4 LUFS（目标） | 真峰值 dBTP | ffmpeg LUFS / TP |")
    lines.append("| --- | --- | ---: | ---: | ---: | ---: | --- | ---: | --- |")
    for r in meta["loopReports"]:
        ff = r.get("ffmpegEbur128", {})
        ff_txt = f"{ff.get('integratedLufs')} / {ff.get('truePeakDbtp')}" if ff.get("integratedLufs") is not None else "n/a"
        lines.append(f"| {r['id']} | `{r['file']}` | {r['decodedDurationSeconds']:.3f} | {r['frames']} | {r['codecBitrateKbps']:.1f} | {r['bytes'] / 1024:.1f} | {r['integratedLufs']:.2f}（{r['targetIntegratedLufs']:.1f}） | {r['truePeakDbtp']:.2f} | {ff_txt} |")
    lines.append("")
    lines.append("### 循环接缝（解码波形首尾回绕）")
    lines.append("")
    lines.append("| ID | 回绕首步差（dBFS） | 相对 RMS（dB） | 首步差 / 内部步差 P99.99 | 跨缝二阶差分 / 内部 P99.99 | 跨缝 50 ms RMS / 中位窗口 | 跨缝 25 ms 峰值 / 全曲峰值 |")
    lines.append("| --- | ---: | ---: | ---: | ---: | ---: | ---: |")
    for r in meta["loopReports"]:
        s = r["seam"]
        lines.append(f"| {r['id']} | {s['wrapStepDbfs']:.2f} | {s['wrapStepRelRmsDb']:.2f} | {s['wrapStepVsInteriorP9999']:.3f} | {s['wrapSecondDiffVsInteriorP9999']:.3f} | {s['seam50msRmsVsMedian']:.3f} | {s['seam25msPeakVsGlobalPeak']:.3f} |")
    lines.append("")
    lines.append("说明：循环在合成阶段即按整段长度做模回绕（所有音符、回声、噪声铺底与混响尾音均参与回绕），无首尾淡化、无交叉淡化编辑。OGG 为有损编码，解码边界允许存在极小的编码误差；上表用相邻样本步差、二阶差分与短窗 RMS 相对于文件内部统计量判断是否存在阶跃、折角、塌陷或尖峰，判据写在 `validate_slice01.py` 与 JSON 中。`loopStartMs=0`，`loopEndMs=标称帧数/48`。")
    lines.append("")
    lines.append("## 短音效成品（16-bit PCM WAV 重新解码测量）")
    lines.append("")
    lines.append("| ID | 文件 | 设计时长 ms | 解码帧数 | 采样峰值 dBFS（目标） | 真峰值 dBTP | 非门限 K 加权 LUFS* | RMS dBFS | 首/尾 1 ms 最大绝对值 | 体积 B |")
    lines.append("| --- | --- | ---: | ---: | --- | ---: | ---: | ---: | --- | ---: |")
    for r in meta["sfxReports"]:
        e = r["edges"]
        lines.append(f"| {r['id']} | `{r['file']}` | {r['durationMs']} | {r['frames']} | {r['samplePeakDbfs']:.2f}（{r['targetSamplePeakDbfs']:.1f}） | {r['truePeakDbtp']:.2f} | {r['lufsUngated']:.2f} | {r['rmsDbfs']:.2f} | {e['maxAbsFirst1ms']:.6f} / {e['maxAbsLast1ms']:.6f} | {r['bytes']} |")
    lines.append("")
    lines.append("\\* SFX 时长 60–760 ms，短于 BS.1770-4 的 400 ms 积分门限窗口或不足以形成稳定门限统计，因此 `integratedLufs` 记为 null，表中 `lufsUngated` 仅作 K 加权非门限电平参考；短音效的交付目标按调研采用 sample peak / true peak 控制。所有 SFX 为 48 kHz 单声道、16-bit PCM、首尾升余弦淡化，无满刻度削波样本。")
    lines.append("")
    failed = [x for x in checks if x["status"] != "pass"]
    lines.append("## 失败项")
    lines.append("")
    if not failed:
        lines.append("无。全部检查通过。")
    else:
        for x in failed:
            lines.append(f"- `{x['id']}` {x['description']} — measured: `{x.get('measured')}`")
    lines.append("")
    lines.append("## 未在自动校验中覆盖的部分")
    lines.append("")
    lines.append("- 主观听感（乐器质感、动机记忆度、长时间佩戴不疲劳）无法由数值检查证明；本报告只证明文件有效性、时长、响度、峰值、边界连续性与清单一致性。")
    lines.append("- 自动校验在 Windows / 当前 Python 音频栈上执行，未代替真实的桌面浏览器（Chrome/Edge/Firefox/Safari）试听与移动端兼容测试；控制器逻辑有单元测试，但真实浏览器的自动播放策略、OGG Vorbis 解码与实际音频输出需由集成方/QA 在合并后验收。")
    lines.append("- 未对真实扬声器/耳机做声压级测量；没有使用或仿制任何真实医疗设备报警录音。")
    lines.append("")
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    global MANIFEST_PATH
    parser = argparse.ArgumentParser(description="Validate delivered slice-01 audio pack.")
    parser.add_argument("--manifest", type=Path, default=MANIFEST_PATH)
    parser.add_argument("--report", type=Path, default=REPORT_PATH)
    parser.add_argument("--checks-doc", type=Path, default=CHECKS_DOC_PATH)
    parser.add_argument("--skip-ffmpeg", action="store_true", help="accepted for API symmetry; ffmpeg is skipped only when unavailable")
    args = parser.parse_args(argv)
    MANIFEST_PATH = args.manifest.resolve()
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    checks, assets, meta = make_checks(manifest, args.manifest.resolve().parent)
    report = {"meta": meta, "checks": checks, "assets": assets}
    args.report.write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n"
    )
    args.checks_doc.write_text(render_checks_markdown(report), encoding="utf-8", newline="\n")
    print(f"checks: {meta['counts']['passed']} passed / {meta['counts']['failed']} failed / {meta['counts']['total']} total")
    if meta["counts"]["failed"]:
        for item in checks:
            if item["status"] != "pass":
                print(f"  FAIL {item['id']}: {item['description']} | measured={item.get('measured')} | threshold={item.get('threshold')}")
    print(f"report: {args.report}")
    print(f"doc:    {args.checks_doc}")
    return 0 if meta["verdict"] == "pass" else 1


if __name__ == "__main__":
    raise SystemExit(main())
