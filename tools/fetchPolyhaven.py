"""Download every Poly Haven model (CC0) as glTF with 1K textures into assets_library/ (not committed).
Re-run to resume: files already present at the right size are skipped."""
import json, os, urllib.request
from concurrent.futures import ThreadPoolExecutor

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets_library", "polyhaven")

def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "asset-fetch/1.0"}), timeout=120).read()

def save(root, rel, info):
    path = os.path.normpath(os.path.join(root, rel))
    if not path.startswith(os.path.normpath(root) + os.sep):
        raise ValueError("path escapes folder: " + rel)
    if os.path.exists(path) and os.path.getsize(path) == info["size"]:
        return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    data = get(info["url"])
    if len(data) != info["size"]:
        raise ValueError("short download: " + rel)
    open(path, "wb").write(data)

def model(name):
    try:
        gltf = json.loads(get("https://api.polyhaven.com/files/" + name))["gltf"]["1k"]["gltf"]
        root = os.path.join(OUT, os.path.basename(name))
        save(root, name + "_1k.gltf", gltf)
        for rel, info in gltf.get("include", {}).items():
            save(root, rel, info)
        return None
    except Exception as e:
        return f"{name}: {e}"

assets = json.loads(get("https://api.polyhaven.com/assets?type=models"))
os.makedirs(OUT, exist_ok=True)
json.dump(assets, open(os.path.join(OUT, "catalog.json"), "w"))
with ThreadPoolExecutor(4) as pool:
    failed = [r for r in pool.map(model, assets) if r]
print(len(assets) - len(failed), "of", len(assets), "downloaded")
print("\n".join(failed[:20]))
