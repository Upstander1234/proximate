# Human parsing (ATR labels) via SegFormer: per-pixel class for a character image. Returns label map (H, W).
import sys, numpy as np, torch
from PIL import Image
from transformers import SegformerImageProcessor, AutoModelForSemanticSegmentation
LABELS = ["bg","hat","hair","sunglasses","upper","skirt","pants","dress","belt","shoeL","shoeR","face","legL","legR","armL","armR","bag","scarf"]
_m = {}
def model():
    if not _m:
        _m["p"] = SegformerImageProcessor.from_pretrained("mattmdjaga/segformer_b2_clothes")
        _m["m"] = AutoModelForSemanticSegmentation.from_pretrained("mattmdjaga/segformer_b2_clothes")
    return _m["p"], _m["m"]
def parse(img: Image.Image, bg=(128, 128, 128)):
    p, m = model(); rgba = img.convert("RGBA"); flat = Image.new("RGB", rgba.size, bg); flat.paste(rgba, mask=rgba.split()[3])
    inp = p(images=flat, return_tensors="pt")
    with torch.no_grad(): lg = m(**inp).logits
    up = torch.nn.functional.interpolate(lg, size=flat.size[::-1], mode="bilinear", align_corners=False)
    return up.argmax(1)[0].numpy().astype(np.uint8)
if __name__ == "__main__":
    import colorsys
    for f in sys.argv[1:]:
        lab = parse(Image.open(f)); pal = np.array([[0,0,0]] + [[int(c*255) for c in colorsys.hsv_to_rgb(i/17, .8, .95)] for i in range(17)], np.uint8)
        Image.fromarray(pal[lab]).save(f.rsplit(".", 1)[0] + ".parse.png"); np.save(f.rsplit(".", 1)[0] + ".parse.npy", lab)
        print(f, {LABELS[i]: int((lab == i).sum()) for i in np.unique(lab)})
