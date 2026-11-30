# Body keypoints (COCO-17) for a full-body character image, via ViTPose (transformers). Box = alpha/foreground bbox.
import sys, json, numpy as np, torch
from PIL import Image
from transformers import AutoProcessor, VitPoseForPoseEstimation
NAMES = ["nose","eyeL","eyeR","earL","earR","shL","shR","elL","elR","wrL","wrR","hipL","hipR","knL","knR","anL","anR"]
_m = {}
def model():
    if not _m:
        _m["p"] = AutoProcessor.from_pretrained("usyd-community/vitpose-plus-large")
        _m["m"] = VitPoseForPoseEstimation.from_pretrained("usyd-community/vitpose-plus-large")
    return _m["p"], _m["m"]
def keypoints(img: Image.Image, box):
    p, m = model(); x0, y0, x1, y1 = box
    inp = p(img.convert("RGB"), boxes=[[[x0, y0, x1 - x0, y1 - y0]]], return_tensors="pt")
    inp["dataset_index"] = torch.tensor([0])
    with torch.no_grad(): out = m(**inp)
    r = p.post_process_pose_estimation(out, boxes=[[[x0, y0, x1 - x0, y1 - y0]]])[0][0]
    return {n: [float(r["keypoints"][i][0]), float(r["keypoints"][i][1]), float(r["scores"][i])] for i, n in enumerate(NAMES)}
if __name__ == "__main__":
    res = {}
    for f in sys.argv[1:]:
        im = Image.open(f).convert("RGBA"); a = np.array(im)[..., 3]
        ys, xs = np.nonzero(a > 40) if (a < 250).any() else np.nonzero(np.ones_like(a))
        res[f] = keypoints(im, (int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())))
    print(json.dumps(res))
