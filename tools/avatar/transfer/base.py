# A base character, described by a JSON config (tools/avatar/bases/*.json) instead of being hard-coded, so the
# outfit pipeline can serve any project (Proximate, VignetteHub, ...). Paths in the config are relative to the config.
import os, json, numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT = os.path.join(HERE, "..", "bases", "medic.json")

def load_base(cfg_path=None):
    cfg_path = os.path.abspath(cfg_path or DEFAULT); d = os.path.dirname(cfg_path)
    cfg = json.load(open(cfg_path))
    for k in ("layersDir", "outDir"): cfg[k] = os.path.normpath(os.path.join(d, cfg[k]))
    man = json.load(open(os.path.join(cfg["layersDir"], "manifest.json")))
    lay = {l["name"]: np.array(Image.open(os.path.join(cfg["layersDir"], l["file"])).convert("RGBA")) for l in man["layers"]}
    if cfg.get("inkLayer") and cfg["inkLayer"] not in lay:  # a base without separate line art: an empty ink layer
        lay[cfg["inkLayer"]] = np.zeros_like(lay[cfg["skinLayer"]])
    if "headMaxY" in cfg:  # head layers belong to the head: clear stray pixels the source art left lower down
        for n in cfg["headLayers"]:
            if n in lay: lay[n][cfg["headMaxY"]:, :, 3] = 0
    comp = np.zeros_like(lay[cfg["skinLayer"]], dtype=np.float32)
    for n in man["order"]:
        b = lay[n].astype(np.float32); a = b[..., 3:] / 255.0
        comp[..., :3] = b[..., :3] * a + comp[..., :3] * (1 - a); comp[..., 3:] = np.maximum(comp[..., 3:], b[..., 3:])
    return cfg, man, lay, comp.astype(np.uint8)
