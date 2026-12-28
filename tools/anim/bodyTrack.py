"""Track a body in a reference video and write per-frame joint landmarks (no footage kept).

Reference videos live outside the repo (see docs/design/animation_reference/) and never ship. This script only
turns a time range of one of them into numbers: MediaPipe pose landmarks per frame. Everything
that is committed is derived from those numbers (joint angles, timings), never the frames.

Run (a venv with mediapipe, opencv-python-headless and numpy; the model file is
pose_landmarker_heavy.task from the MediaPipe model garden):
  python3 -I tools/anim/bodyTrack.py VIDEO OUT.json --model pose_landmarker_heavy.task \
      --t0 10 --t1 20 --fps 15 [--crop x0,y0,x1,y1] [--people 1] [--sheet OUT.jpg]

--crop is in fractions of the frame (left,top,right,bottom) and is how one person is picked out
of a crowd. --sheet writes an annotated contact sheet so the track can be judged by eye before
it is believed.

Output: {video, t0, fps, crop, size: [width, height] of the decoded crop in pixels, frames: [{t, img: [[x,y,visibility]*33], world: [[x,y,z]*33]} | null]}.
img is normalized to the cropped frame; world is metres, origin between the hips, y down, as
MediaPipe reports it (a monocular estimate: depth is the weakest axis).
"""
import argparse, json, subprocess, sys
import numpy as np
import cv2
import mediapipe as mp
from mediapipe.tasks.python import vision, BaseOptions

ap = argparse.ArgumentParser()
ap.add_argument("video"); ap.add_argument("out")
ap.add_argument("--model", required=True)
ap.add_argument("--t0", type=float, default=0); ap.add_argument("--t1", type=float, required=True)
ap.add_argument("--fps", type=float, default=15)
ap.add_argument("--crop", default="0,0,1,1")
ap.add_argument("--width", type=int, default=720, help="decode width of the crop")
ap.add_argument("--people", type=int, default=1)
ap.add_argument("--pick", type=int, default=0, help="which detected person to keep, by detection order")
ap.add_argument("--who", choices=["pick", "top", "bottom"], default="pick",
                help="how to choose among the detected people: by detection order (--pick), or the one whose shoulders are "
                     "highest / lowest in the frame (a standing carrier over a seated rider), kept to one person by continuity")
ap.add_argument("--sheet", default=None)
a = ap.parse_args()

# Frame size and crop, from ffprobe so the decode is exact.
pr = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-select_streams", "v:0",
    "-show_entries", "stream=width,height", "-of", "json", a.video]))["streams"][0]
W, H = pr["width"], pr["height"]
x0, y0, x1, y1 = [float(v) for v in a.crop.split(",")]
cw, ch = max(2, int((x1 - x0) * W) // 2 * 2), max(2, int((y1 - y0) * H) // 2 * 2)
ox, oy = int(x0 * W), int(y0 * H)
ow = min(a.width, cw) // 2 * 2
oh = int(round(ch * ow / cw / 2)) * 2
cmd = ["ffmpeg", "-v", "error", "-ss", str(a.t0), "-t", str(a.t1 - a.t0), "-i", a.video,
       "-vf", f"fps={a.fps},crop={cw}:{ch}:{ox}:{oy},scale={ow}:{oh}", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]
raw = subprocess.Popen(cmd, stdout=subprocess.PIPE).stdout

opts = vision.PoseLandmarkerOptions(
    base_options=BaseOptions(model_asset_path=a.model),
    running_mode=vision.RunningMode.VIDEO, num_poses=a.people,
    min_pose_detection_confidence=0.4, min_pose_presence_confidence=0.4, min_tracking_confidence=0.4)
lm = vision.PoseLandmarker.create_from_options(opts)

frames, shots, i = [], [], 0
last, lost = None, 0   # shoulder midpoint of the person followed, and frames since it was seen (--who)

def choose(people):
    """Index of the person to keep, or None. Detection order is not stable between frames, so --who
    follows one person: the first frame takes the highest (or lowest) shoulders, then whoever is
    nearest where that person was, within 0.12 of the crop (0.5 s at the tracking rate is far less)."""
    global last, lost
    mids = [((L[11].x + L[12].x) / 2, (L[11].y + L[12].y) / 2) for L in people]
    if a.who == "pick":
        return a.pick if len(people) > a.pick else None
    if last is None or lost > 12:
        k = (min if a.who == "top" else max)(range(len(people)), key=lambda j: mids[j][1])
    else:
        k = min(range(len(people)), key=lambda j: (mids[j][0] - last[0]) ** 2 + (mids[j][1] - last[1]) ** 2)
        if ((mids[k][0] - last[0]) ** 2 + (mids[k][1] - last[1]) ** 2) ** 0.5 > 0.12:
            lost += 1
            return None
    last, lost = mids[k], 0
    return k
size = ow * oh * 3
BONES = [(11, 12), (11, 13), (13, 15), (12, 14), (14, 16), (11, 23), (12, 24), (23, 24), (23, 25),
         (25, 27), (24, 26), (26, 28), (27, 31), (28, 32), (0, 11), (0, 12)]
while True:
    buf = raw.read(size)
    if len(buf) < size: break
    img = np.frombuffer(buf, np.uint8).reshape(oh, ow, 3)
    t = a.t0 + i / a.fps
    res = lm.detect_for_video(mp.Image(image_format=mp.ImageFormat.SRGB, data=img), int(t * 1000))
    k = choose(res.pose_landmarks) if res.pose_landmarks else None
    if k is not None:
        L, Wd = res.pose_landmarks[k], res.pose_world_landmarks[k]
        frames.append({"t": round(t, 3),
                       "img": [[round(p.x, 4), round(p.y, 4), round(p.visibility, 3)] for p in L],
                       "world": [[round(p.x, 4), round(p.y, 4), round(p.z, 4)] for p in Wd]})
        if a.sheet:
            vis = img.copy()
            for p, q in BONES:
                if L[p].visibility > 0.3 and L[q].visibility > 0.3:
                    cv2.line(vis, (int(L[p].x * ow), int(L[p].y * oh)), (int(L[q].x * ow), int(L[q].y * oh)), (255, 60, 60), 2)
            shots.append((t, vis))
    else:
        frames.append(None)
        if a.sheet: shots.append((t, img.copy()))
    i += 1

json.dump({"video": a.video.split("/")[-2], "t0": a.t0, "fps": a.fps, "crop": a.crop, "size": [ow, oh], "frames": frames}, open(a.out, "w"))
print(f"{sum(f is not None for f in frames)}/{len(frames)} frames tracked")
if a.sheet and shots:
    n = len(shots); step = max(1, n // 24); pick = shots[::step][:24]
    tw = 300; th = int(oh * tw / ow)
    cols = 6; rows = (len(pick) + cols - 1) // cols
    sheet = np.zeros((rows * th, cols * tw, 3), np.uint8)
    for j, (t, im) in enumerate(pick):
        r, c = divmod(j, cols)
        tile = cv2.resize(im, (tw, th)); cv2.putText(tile, f"{t:.1f}", (4, 16), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 0), 1)
        sheet[r * th:(r + 1) * th, c * tw:(c + 1) * tw] = tile
    cv2.imwrite(a.sheet, cv2.cvtColor(sheet, cv2.COLOR_RGB2BGR))
