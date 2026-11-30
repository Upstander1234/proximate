# Put a reference image's character on the plain gray background the training set uses (removes sparkles/floor).
# Person mask from segformer_b2_clothes (label 0 = background), feathered edge.  python lora/cleanbg.py in.jpg out.jpg
import sys, numpy as np, torch, cv2
from PIL import Image
from transformers import SegformerImageProcessor, AutoModelForSemanticSegmentation
M = "mattmdjaga/segformer_b2_clothes"; proc = SegformerImageProcessor.from_pretrained(M); model = AutoModelForSemanticSegmentation.from_pretrained(M).eval()
for src, dst in zip(sys.argv[1::2], sys.argv[2::2]):
    im = Image.open(src).convert("RGB"); a = np.asarray(im).astype(np.float32)
    with torch.no_grad(): lg = model(**proc(images=im, return_tensors="pt")).logits
    lab = torch.nn.functional.interpolate(lg, size=im.size[::-1], mode="bilinear").argmax(1)[0].numpy()
    m = (lab != 0).astype(np.uint8)
    n, cc, st, _ = cv2.connectedComponentsWithStats(m); m = (cc == 1 + np.argmax(st[1:, 4])).astype(np.uint8)  # largest blob only
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8)); m = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 1.2)[..., None]
    out = a * m + np.array([232, 232, 232], np.float32) * (1 - m)
    Image.fromarray(out.clip(0, 255).astype(np.uint8)).save(dst, quality=95); print(dst)
