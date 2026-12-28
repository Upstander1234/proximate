"""Joint angles and timings from a body track (tools/anim/bodyTrack.py output). Numbers only, no footage.

  python3 -I tools/anim/refMotion.py cpr   TRACK T0 T1          compression rate, waveform, arm lock
  python3 -I tools/anim/refMotion.py arms  TRACK T0 T1          image-plane arm straightness, arm tilt, travel of shoulder, wrist, nose
  python3 -I tools/anim/refMotion.py side  TRACK T0 T1 [STEP]   side-on table: knee, hip, elbow, trunk lean
  python3 -I tools/anim/refMotion.py legs  TRACK T0 T1 [STEP]   side-on table: thigh and shin directions
  python3 -I tools/anim/refMotion.py rate  TRACK T0 T1          dominant vertical rhythm of the hips

Run in a venv with numpy. A track is the JSON bodyTrack.py writes. Side-on tables use image
coordinates, so the camera must look along the person's left-right axis; the sign of "lean" is
toward the image's right, so it is forward when the person faces right. Angles are degrees.
The pitfalls found on the way (they matter more than the code): the landmark model swaps left and
right when the camera cuts or the person turns, hip height read from an unscaled image is only
good between frames of one shot, and a frame the tracker lost is filled by interpolation, which
is why every table prints at a step and nothing is read off a single frame.
"""
import json, sys
import numpy as np

NOSE = 0; LS, RS = 11, 12; LE, RE = 13, 14; LW, RW = 15, 16; LH, RH = 23, 24; LK, RK = 25, 26; LA, RA = 27, 28


def load(path, t0=None, t1=None):
    j = json.load(open(path)); fps = j["fps"]; ts, I, W = [], [], []
    for k, f in enumerate(j["frames"]):
        t = j["t0"] + k / fps
        if t0 is not None and not (t0 <= t <= t1): continue
        ts.append(t)
        I.append(np.full((33, 3), np.nan) if f is None else np.array(f["img"]))
        W.append(np.full((33, 3), np.nan) if f is None else np.array(f["world"]))
    return np.array(ts), np.array(I), np.array(W), fps


def fill(x):
    x = x.copy(); n = np.isnan(x)
    if n.all(): return x
    i = np.arange(len(x)); x[n] = np.interp(i[n], i[~n], x[~n]); return x


def detrend(x, fps, win=1.2):
    k = max(3, int(win * fps)); pad = np.pad(x, (k // 2, k - 1 - k // 2), mode="edge")
    return x - np.convolve(pad, np.ones(k) / k, mode="valid")


def spec_peak(x, fps, lo=0.5, hi=4.0):
    x = detrend(fill(x), fps) * np.hanning(len(x)); n = 1 << (len(x) * 8 - 1).bit_length()
    F = np.abs(np.fft.rfft(x, n)); fr = np.fft.rfftfreq(n, 1 / fps); m = (fr >= lo) & (fr <= hi)
    i = np.argmax(F[m]); return fr[m][i], F[m][i] / F[m].mean()


def ang3(a, b, c):
    u, v = a - b, c - b
    return np.degrees(np.arccos(np.clip((u * v).sum(-1) / (np.linalg.norm(u, axis=-1) * np.linalg.norm(v, axis=-1)), -1, 1)))


def lean(top, bot):
    d = top - bot; return np.degrees(np.arctan2(d[:, 0], -d[:, 1]))


def toward_vertical(a, b):
    """Direction of segment a->b from straight down, + toward the image's right."""
    d = b - a; return np.degrees(np.arctan2(d[:, 0], d[:, 1]))


def pixels(I, w, h):
    P = I.copy(); P[..., 0] *= w; P[..., 1] *= h; return P


def pt(P, i): return np.stack([fill(P[:, i, 0]), fill(P[:, i, 1])], 1)


def cmd_cpr(path, t0, t1):
    ts, I, W, fps = load(path, t0, t1)
    sh = (I[:, LS, 1] + I[:, RS, 1]) / 2; sw = np.nanmedian(np.abs(I[:, LS, 0] - I[:, RS, 0]))
    sig = {"shoulder": sh, "nose": I[:, NOSE, 1], "hip": (I[:, LH, 1] + I[:, RH, 1]) / 2, "wrist": (I[:, LW, 1] + I[:, RW, 1]) / 2}
    f0, _ = spec_peak(sh, fps)
    for k, s in sig.items():
        f, q = spec_peak(s, fps); print(f"{k:9s} rhythm {f:.2f} Hz = {f * 60:.0f}/min (peak {q:.0f}x the mean)")
    for side, (s, e, w) in {"L": (LS, LE, LW), "R": (RS, RE, RW)}.items():
        a = ang3(W[:, s], W[:, e], W[:, w]); print(f"elbow {side}: interior {np.nanmean(a):.0f} deg, sd {np.nanstd(a):.0f}")
    d = detrend(fill(sh), fps)
    print(f"shoulder travel p5-p95: {(np.nanpercentile(d, 95) - np.nanpercentile(d, 5)) / sw:.3f} shoulder widths")
    ph = ((ts - ts[0]) * f0) % 1.0; nb = 12
    def fold(s): d = detrend(fill(s), fps) / sw; return np.array([np.nanmean(d[(ph >= k / nb) & (ph < (k + 1) / nb)]) for k in range(nb)])
    k0 = int(np.argmin(fold(sh)))
    print(f"waveform, {nb} phase bins from the shoulder's highest point (image y, + = down, shoulder widths):")
    for k, s in sig.items(): print(f"  {k:9s}", " ".join(f"{v:+.3f}" for v in np.roll(fold(s), -k0)))


def cmd_side(path, t0, t1, step=0.25):
    ts, I, W, fps = load(path, t0, t1); P = pixels(I, 1000, 1000)
    sh = (pt(P, LS) + pt(P, RS)) / 2; hip = (pt(P, LH) + pt(P, RH)) / 2
    print("  t    lean | knee L  R | hip flex L  R | elbow L  R")
    for t in np.arange(t0, t1 + 1e-6, step):
        k = int(np.argmin(abs(ts - t)))
        kn = [ang3(pt(P, h), pt(P, n), pt(P, a))[k] for h, n, a in ((LH, LK, LA), (RH, RK, RA))]
        hf = [ang3(sh, hip, pt(P, n))[k] for n in (LK, RK)]
        el = [ang3(pt(P, s), pt(P, e), pt(P, w))[k] for s, e, w in ((LS, LE, LW), (RS, RE, RW))]
        print(f"{t:6.2f} {lean(sh, hip)[k]:6.1f} | {kn[0]:5.0f} {kn[1]:4.0f} | {hf[0]:5.0f} {hf[1]:4.0f} | {el[0]:5.0f} {el[1]:4.0f}")


def cmd_legs(path, t0, t1, step=0.1):
    ts, I, W, fps = load(path, t0, t1); P = pixels(I, 1000, 1000)
    sh = (pt(P, LS) + pt(P, RS)) / 2; hip = (pt(P, LH) + pt(P, RH)) / 2
    print("  t    lean | thigh shin (L leg) | thigh shin (R leg)   [from straight down, + toward image right]")
    for t in np.arange(t0, t1 + 1e-6, step):
        k = int(np.argmin(abs(ts - t))); row = []
        for h, n, a in ((LH, LK, LA), (RH, RK, RA)):
            row += [toward_vertical(pt(P, h), pt(P, n))[k], toward_vertical(pt(P, n), pt(P, a))[k]]
        print(f"{t:6.2f} {lean(sh, hip)[k]:6.1f} | {row[0]:6.0f} {row[1]:5.0f} | {row[2]:6.0f} {row[3]:5.0f}")


def cmd_rate(path, t0, t1):
    ts, I, W, fps = load(path, t0, t1); hip = (I[:, LH, 1] + I[:, RH, 1]) / 2
    f, q = spec_peak(hip, fps, 0.3, 2.5); print(f"hip vertical rhythm {f:.2f} Hz = {f * 60:.0f}/min (peak {q:.1f}x the mean)")


def cmd_arms(path, t0, t1):
    """Arm straightness and travel from the image-plane landmarks (a straight limb projects to a straight line from
    any camera, so shoulder-wrist over upper-arm-plus-forearm is a lower bound on how straight the arm is).
    Needs a rescuer whose shoulders, elbows and wrists are all in frame; hips are not used."""
    ts, I, W, fps = load(path, t0, t1)
    # Landmarks are normalized to the crop, whose sides differ: put x and y in the same unit before any angle.
    P = pixels(I, *json.load(open(path)).get("size", [1, 1]))
    for side, (s, e, w) in {"L": (LS, LE, LW), "R": (RS, RE, RW)}.items():
        S, E, Wr = pt(P, s), pt(P, e), pt(P, w)
        a = ang3(S, E, Wr)
        ue, ew, sw = (np.linalg.norm(S - E, axis=1), np.linalg.norm(E - Wr, axis=1), np.linalg.norm(S - Wr, axis=1))
        vis = (np.nanmean(I[:, e, 2]), np.nanmean(I[:, w, 2]))
        print(f"arm {side}: elbow interior {np.nanmean(a):.0f} deg (p5 {np.nanpercentile(a, 5):.0f}, p95 {np.nanpercentile(a, 95):.0f}); "
              f"shoulder-wrist / (upper + forearm) {np.nanmean(sw / (ue + ew)):.3f}; landmark visibility elbow {vis[0]:.2f}, wrist {vis[1]:.2f}")
    sh = (pt(P, LS) + pt(P, RS)) / 2; wr = (pt(P, LW) + pt(P, RW)) / 2
    d = wr - sh; tilt = np.degrees(np.arctan2(d[:, 0], d[:, 1]))
    print(f"shoulder to wrist, from straight down in the image: mean {np.nanmean(tilt):.0f} deg, sd {np.nanstd(tilt):.0f}")
    dt = lambda x: detrend(fill(x), fps)
    for k, y in {"shoulder": sh[:, 1], "wrist": wr[:, 1], "nose": pt(P, NOSE)[:, 1]}.items():
        v = dt(y); print(f"  {k:9s} vertical travel p5-p95: {(np.nanpercentile(v, 95) - np.nanpercentile(v, 5)) / np.nanmedian(np.abs(pt(P, LS)[:, 0] - pt(P, RS)[:, 0])):.3f} shoulder widths (image plane)")


if __name__ == "__main__":
    cmd, path, t0, t1, *rest = sys.argv[1:]
    {"cpr": cmd_cpr, "arms": cmd_arms, "side": cmd_side, "legs": cmd_legs, "rate": cmd_rate}[cmd](path, float(t0), float(t1), *[float(r) for r in rest])
