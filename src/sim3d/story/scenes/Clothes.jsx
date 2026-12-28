// The clothes screens in 3D: getting dressed at home, the thrift store, the mall and shopping online. The
// player's own body stands in the room (story/clothesStage.js) with the clothes hanging beside them, next to
// the campaign's own panel (campaign/ClothesPanels.jsx), so prices, warmth and buying are the 2D game's
// rules. A click on a hanger tries it on in a shop, or puts it on at home. Online there is nothing to try.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Dresser, Shop } from "../../../campaign/ClothesPanels.jsx";
import { useClothing } from "../../../campaign/useClothing.js";
import { catalog, storeStock, toggleWorn } from "../../../campaign/clothing.js";
import { WARDROBE } from "../../../avatar/sprite.js";
import { lifeLook } from "../../life/lifeLook.js";
import { savedLook, DEFAULT_LOOK, OUTFITS } from "../../ui/customize.js";
import { hasOutfit3d } from "../../people/outfitIds.js";
import { hasAccessory3d } from "../../people/accessoryShapes.js";
import { createClothesStage } from "../clothesStage.js";

export const keys = ["dress", "shop:thrift", "shop:mall", "shop:online"]; // eslint-disable-line react-refresh/only-export-components

// [the story room's place id (life/storyScenes.js), the room built here when it has none]
const ROOM = { dress: ["apartment", "home"], "shop:online": ["apartment", "home"], "shop:thrift": ["thrift", "thrift"], "shop:mall": ["mall", "mall"] };
const OUTFIT_NAME = new Map(OUTFITS);
// A piece's own cloth color in the illustrated wardrobe.
const colorOf = (id) => WARDROBE.items.get(id)?.layers?.find((l) => l.bind === "slot")?.base ?? "#8A8F98";
const piece = (it) => ({ slot: it.slot, color: colorOf(it.id), id: it.id });

const narrowQuery = "(max-width: 760px) and (orientation: portrait)";

export default function Clothes({ g, setG, close, sceneKey }) {
  const ready = useClothing();
  const canvasRef = useRef(null);
  const [stage, setStage] = useState(null);
  const [tried, setTried] = useState(null);       // the shop set on the body, by key
  const source = sceneKey.startsWith("shop:") ? sceneKey.slice(5) : null;
  const inStore = source === "thrift" || source === "mall";
  const feminine = (g.avatar?.sprite ?? "medic") === "medic"; // only this character has wardrobe clothes (ClothesPanels)

  const pick = useRef(null);
  useEffect(() => {
    const [place, room] = ROOM[sceneKey] ?? ROOM.dress;
    const made = createClothesStage(canvasRef.current, { place, room, onPick: (key) => pick.current?.(key) });
    setStage(made);
    return () => { setStage(null); made.dispose(); };
  }, [sceneKey]);

  const stock = useMemo(() => (ready && inStore ? storeStock(catalog(), source) : []), [ready, inStore, source]);
  const closet = g.life?.closet, wardrobe = g.avatar?.wardrobe;

  // What hangs there: the shop's stock, or what you own and are not wearing.
  useEffect(() => {
    if (!stage || !ready) return;
    if (!feminine) { stage.setRack([]); return; }
    if (inStore) { stage.setRack(stock.map((s) => ({ key: s.key, pieces: s.items.map(piece) }))); return; }
    const owned = Object.keys(closet || {}).map((id) => WARDROBE.items.get(id))
      .filter((it) => it && it.slot !== "underwear" && wardrobe?.[it.slot]?.id !== it.id);
    stage.setRack(owned.map((it) => ({ key: it.id, pieces: [piece(it)] })));
  }, [stage, ready, feminine, inStore, stock, closet, wardrobe]);

  const tryOn = useCallback((key) => setTried((now) => (now === key ? null : key)), []);
  useEffect(() => {
    pick.current = (key) => {
      if (inStore) { tryOn(key); return; }
      const it = WARDROBE.items.get(key);
      if (sceneKey !== "dress" || !it) return;
      setG((s) => ({ ...s, avatar: { ...s.avatar, wardrobe: toggleWorn(s.avatar?.wardrobe || { underwear: { id: "underwear:underwear" } }, it) } }));
    };
  }, [inStore, sceneKey, setG, tryOn]);

  // An accessory or legwear being tried is shown as if worn, in place of the worn one of its kind.
  const extra = tried && hasAccessory3d(tried) ? stock.find((s) => s.key === tried)?.items[0] : null;
  const shown = extra ? { ...g, avatar: { ...g.avatar, wardrobe: { ...wardrobe, [extra.slot]: { id: extra.id } } } } : g;
  const wornLook = lifeLook(shown, savedLook() ?? DEFAULT_LOOK);
  const outfit = tried && hasOutfit3d(tried) ? tried : wornLook.outfit;
  const look = JSON.stringify({ ...wornLook, outfit });
  useEffect(() => { stage?.setLook(JSON.parse(look)); }, [stage, look]);
  useEffect(() => { stage?.highlight(tried); }, [stage, tried, stock]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [close]);

  const [narrow, setNarrow] = useState(() => !!globalThis.matchMedia?.(narrowQuery).matches);
  useEffect(() => {
    const m = globalThis.matchMedia?.(narrowQuery);
    const on = () => setNarrow(!!m?.matches);
    m?.addEventListener?.("change", on);
    return () => m?.removeEventListener?.("change", on);
  }, []);

  const triedSet = tried ? stock.find((s) => s.key === tried) : null;
  const caption = triedSet && !hasOutfit3d(triedSet.key) && !hasAccessory3d(triedSet.key) ? `${triedSet.label} has no 3D model yet.`
    : OUTFIT_NAME.get(outfit) ? `On you: ${OUTFIT_NAME.get(outfit)}` : null;
  const overlay = { background: "#0E100Ecc", color: "#E8E6DD", border: "1px solid #30352F", borderRadius: 3, font: "600 14px system-ui, sans-serif" };

  return (
    <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: narrow ? "column" : "row" }}>
      <div style={{ position: "relative", flex: narrow ? "none" : 1, height: narrow ? "46%" : "100%", minWidth: 0 }}>
        <canvas ref={canvasRef} style={{ width: "100%", height: "100%", display: "block", outline: "none", touchAction: "none" }} />
        <div style={{ position: "absolute", left: 12, right: 12, bottom: 12, display: "flex", gap: 10, justifyContent: "center", alignItems: "center", flexWrap: "wrap" }}>
          {caption ? <span style={{ ...overlay, padding: "7px 12px" }}>{caption}</span> : null}
          <button type="button" onClick={() => stage?.turn()} style={{ ...overlay, padding: "7px 14px", cursor: "pointer" }}>Turn around</button>
        </div>
      </div>
      <div style={{ width: narrow ? "100%" : "min(420px, 42%)", flex: narrow ? 1 : "none", minHeight: 0, borderLeft: narrow ? "none" : "1px solid #30352F" }}>
        {source
          ? <Shop g={g} set={setG} source={source} onClose={close} docked tried={tried} onTry={inStore ? (s) => tryOn(s.key) : null} />
          : <Dresser g={g} set={setG} onClose={close} docked />}
      </div>
    </div>
  );
}
