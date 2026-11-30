// Avatar editor for Zero-To-Hero, adapted from VignetteHub's IllustratedStudio (same renderer,
// same Appearance model), restyled for Proximate and trimmed to what a player character needs.
import { useEffect, useMemo, useState } from "react";
import { C, MONO } from "../theme.js";
import { BLUSH_PALETTE, BROW_COLORS, EYE_PALETTE, HAIR_COLORS_ALL, LIPSTICK_PALETTE, SHADOW_PALETTE, SKIN_PALETTE, clone, colorOf } from "./model.ts";
import { ART2_EXPRESSIONS, GLASSES, MOLE_SPOTS, PIERCE_SPOTS, SCAR_SPOTS } from "./art2/face.ts";
import { ART2_HAIR } from "./art2/hair.ts";
import { GARMENTS, GARMENT_BY_ID } from "./art2/wear.ts";
import { SPRITE_FAMILIES, avatarSvg, engineSrc, newAvatar, spriteOutfits, spriteStyles, usesEngine } from "./index.js";
import { TATTOOS, WARDROBE, loadWardrobe, wardrobeItems } from "./sprite.js";
import { useAvatarVersion } from "./useAvatarVersion.js";
import { SHAPE_KEYS, SHAPE_LABELS, resolveShape } from "./engine/rig.ts";

const title = (s) => s.replace(/[-_]/g, " ").replace(/^\w/, (c) => c.toUpperCase());
const EYES = ["round", "almond", "upturned", "downturned", "sleepy", "sharp", "large", "narrow", "doe", "catty", "hooded", "wide", "droopy"];
const BROWS = ["soft", "arched", "straight", "flat", "thick", "thin", "angled", "rounded", "tapered"];
const BASES = [["standard", "Feminine"], ["masculine_lean", "Masculine, lean"], ["masculine", "Masculine"], ["masculine_broad", "Masculine, broad"]];
const JAWS = [["oval", "Oval"], ["round", "Round"], ["heart", "Heart"], ["square", "Square"], ["long", "Long"]];
const LIPS = [["neutral", "Neutral"], ["thin", "Thin"], ["full", "Full"], ["plump", "Plump"]];
const TONES = [["", "None"], ...HAIR_COLORS_ALL.map((c) => [c.id, c.label])];
const SPOT = { cheekL: "Left cheek", cheekR: "Right cheek", lipL: "Left of lip", lipR: "Right of lip", eyeL: "Under left eye", eyeR: "Under right eye", chin: "Chin", neck: "Neck", browL: "Left brow", browR: "Right brow", nose: "Nose", lip: "Lip", earL: "Left ear", earR: "Right ear", earCuffL: "Left ear cuff", earCuffR: "Right ear cuff", septum: "Septum" };
const LENGTHS = ["Ear", "Neck", "Shoulder", "Chest", "Hip"];
const SLOTS = [["upper", "Top"], ["outer", "Jacket"], ["lower", "Bottom"], ["full", "One-piece"], ["footwear", "Shoes"], ["acc", "Accessory"], ["head", "Headwear"], ["face", "Glasses / earrings"]];
const CLASH = { full: ["upper", "lower"], upper: ["full"], lower: ["full"] };
// wardrobe slots (DoL style): one item per slot; a dress replaces top and bottom; accessories one per body location
const WEAR = [["underwear", "Underwear"], ["legwear", "Legwear"], ["bottom", "Bottom"], ["top", "Top"], ["dress", "Dress"], ["outer", "Outer layer"]];
const ACC = [["acc_head", "Head"], ["acc_face", "Face"], ["acc_ears", "Ears"], ["acc_nose", "Nose / lip"], ["acc_neck", "Neck"], ["acc_wrists", "Wrists"], ["acc_hands", "Hands"], ["acc_navel", "Navel"], ["acc_waist", "Waist"], ["acc_bag", "Bag"]];
const WEAR_CLASH = { dress: ["top", "bottom"], top: ["dress"], bottom: ["dress"] };
const wearOptions = (slot) => {
  const list = wardrobeItems(slot).slice().sort((x, y) => (x.variantOf ?? x.outfit).localeCompare(y.variantOf ?? y.outfit) || (x.variantOf ? 1 : 0) - (y.variantOf ? 1 : 0) || x.label.localeCompare(y.label));
  return list.map((it) => [it.id, (it.variantOf ? "  · " : "") + it.label]);
};
const baseId = (id) => id.split(":")[0];
const slotOf = (id) => GARMENT_BY_ID.get(baseId(id))?.slot;

function Field({ label, children }) {
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, color: C.dim }}>
      {label}{children}
    </label>
  );
}
const input = { background: C.panel, border: `1px solid ${C.line}`, borderRadius: 4, color: C.text, padding: "6px 8px", fontSize: 13 };

export default function AvatarMaker({ value, onChange }) {
  const a = value || newAvatar();
  const [expr, setExpr] = useState("happy");
  const [preview, setPreview] = useState("casual");
  const set = (fn) => { const n = clone(a); fn(n); onChange(n); };
  const ver = useAvatarVersion();   // lazily loaded art (kit members, wardrobe items) re-renders the preview
  useEffect(() => { if (a.sprite) loadWardrobe(); }, [a.sprite]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const svg = useMemo(() => avatarSvg(a, { expression: expr, uniform: preview === "casual" ? null : preview }), [a, expr, preview, ver]);
  // Engine avatars: render the GPU image asynchronously (the classic SVG shows until it is ready).
  const engineOn = usesEngine(a); const [engUrl, setEngUrl] = useState(null);
  useEffect(() => { if (!engineOn) return undefined; let live = true; const t = setTimeout(() => { engineSrc(a, { expression: expr, uniform: preview === "casual" ? null : preview }).then((u) => { if (live) setEngUrl(u); }); }, 60); return () => { live = false; clearTimeout(t); }; }, [a, expr, preview, engineOn]);
  const shape = engineOn ? resolveShape(a) : null;
  const masc = a.body.base.startsWith("masculine");
  const lengthStep = Math.max(0, Math.min(4, Math.round(a.hair.length / 25)));

  const sel = (label, val, opts, on) => {
    const list = opts.some(([v]) => v === val) ? opts : [[val, title(String(val))], ...opts];
    return (
      <Field label={label} key={label}>
        <select value={val} onChange={(e) => on(e.target.value)} style={input}>
          {list.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </Field>
    );
  };
  const num = (label, v, max, on, word) => (
    <Field label={`${label}: ${word ?? v}`} key={label}>
      <input type="range" min={0} max={max} value={v} onChange={(e) => on(+e.target.value)} />
    </Field>
  );
  const pick = (label, hex, on) => (
    <Field label={label} key={label}>
      <input type="color" value={/^#[0-9a-f]{6}$/i.test(hex) ? hex : "#888888"} onChange={(e) => on(e.target.value)} style={{ ...input, padding: 2, height: 32 }} />
    </Field>
  );
  const chips = (label, list, opts, on) => (
    <div key={label} style={{ gridColumn: "1 / -1", fontSize: 12, color: C.dim }}>
      {label}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 4 }}>
        {opts.map((o) => { const onNow = list.includes(o); return (
          <button key={o} type="button" aria-pressed={onNow} onClick={() => on(onNow ? list.filter((x) => x !== o) : [...list, o])}
            style={{ ...input, padding: "3px 8px", fontSize: 12, cursor: "pointer", background: onNow ? C.line : C.panel }}>{SPOT[o] ?? o}</button>); })}
      </div>
    </div>
  );
  const head = (t) => <div key={`h-${t}`} style={{ gridColumn: "1 / -1", fontSize: 13, color: C.text, marginTop: 8, borderTop: `1px solid ${C.line}`, paddingTop: 12 }}>{t}</div>;
  const setSlot = (slot, id) => set((n) => {
    const at = n.outfit.findIndex((o) => slotOf(o.id) === slot);
    const prev = at >= 0 ? n.outfit[at] : undefined;
    const it = id ? { id, main: prev?.main ?? "#5b7fc0", trim: prev?.trim ?? "#f4eef2", accent: prev?.accent ?? "#e0c050" } : undefined;
    if (at >= 0) { if (it) n.outfit[at] = it; else n.outfit.splice(at, 1); } else if (it) n.outfit.push(it);
    if (it) for (const s of CLASH[slot] ?? []) n.outfit = n.outfit.filter((o) => slotOf(o.id) !== s);
  });
  const setColour = (slot, hex) => set((n) => { const o = n.outfit.find((x) => slotOf(x.id) === slot); if (o) o.main = hex; });
  const setTrim = (slot, hex) => set((n) => { const o = n.outfit.find((x) => slotOf(x.id) === slot); if (o) { o.trim = hex; o.trimSet = true; } });

  return (
    <div style={{ display: "grid", gridTemplateColumns: "240px minmax(0,1fr)", gap: 24, alignItems: "start" }}>
      <div style={{ position: "sticky", top: 12 }}>
        {engineOn && engUrl
          ? <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 8, padding: 8 }}><img src={engUrl} alt="Your character" width={220} height={403} style={{ display: "block" }} /></div>
          : <div role="img" aria-label="Your character" style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 8, padding: 8 }}
            dangerouslySetInnerHTML={{ __html: svg.replace(/width="(600|479)" height="(1100|1024)"/, 'width="220" height="' + (a.sprite ? 470 : 403) + '"') }} />}
        <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
          <button onClick={() => onChange(newAvatar(Math.floor(Math.random() * 1e9)))} style={{ ...input, cursor: "pointer" }}>Randomize</button>
          <select value={preview} onChange={(e) => setPreview(e.target.value)} style={input} aria-label="Preview outfit">
            <option value="casual">Your clothes</option>
            <option value="patrol">PATROL uniform</option>
            <option value="ems911">911 EMT uniform</option>
            <option value="edTech">ED tech scrubs</option>
          </select>
        </div>
        <p style={{ fontFamily: MONO, fontSize: 10, color: C.faint, marginTop: 8 }}>Art from VignetteHub's illustrated dolls.</p>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(160px,1fr))", gap: 12 }}>
        {head("Character art")}
        {sel("Art", a.sprite ?? (engineOn ? "@engine" : ""), [["", "Custom (classic)"], ["@engine", "Custom (procedural engine, beta)"], ...Object.values(SPRITE_FAMILIES).map((f) => [f.id, f.label])], (v) => set((n) => { delete n.sprite; delete n.renderer; if (v === "@engine") n.renderer = "engine"; else if (v) n.sprite = v; }))}
        {a.sprite && spriteOutfits(a.sprite).length > 1 && sel("Illustrated outfit", a.spriteOutfit ?? "uniform", spriteOutfits(a.sprite).map((o) => [o.id, o.label]), (v) => set((n) => { n.spriteOutfit = v; }))}
        {a.sprite && spriteStyles(a.sprite).length > 1 && sel("Illustrated hairstyle", a.spriteHair ?? spriteStyles(a.sprite)[0].id, spriteStyles(a.sprite).map((st) => [st.id, st.label + (st.noGlasses ? " (glasses optional)" : "")]), (v) => set((n) => { n.spriteHair = v; }))}
        {a.sprite && TATTOOS.some((t) => t.family === (SPRITE_FAMILIES[a.sprite]?.id ?? a.sprite)) && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", fontSize: 13, color: C.text }}>
            Tattoos:
            {TATTOOS.filter((t) => t.family === (SPRITE_FAMILIES[a.sprite]?.id ?? a.sprite)).map((t) => (
              <label key={t.id} style={{ display: "flex", gap: 4, alignItems: "center" }}>
                <input type="checkbox" checked={!!a.tattoos?.includes(t.id)}
                  onChange={(e) => set((n) => { const s = new Set(n.tattoos ?? []); if (e.target.checked) s.add(t.id); else s.delete(t.id); n.tattoos = [...s]; })} />
                {t.label}
              </label>
            ))}
          </div>
        )}
        {a.sprite && WARDROBE.items.size > 0 && (
          <label key="ward-on" style={{ gridColumn: "1 / -1", display: "flex", gap: 6, alignItems: "center", fontSize: 13, color: C.text }}>
            <input type="checkbox" checked={!!a.wardrobe} onChange={(e) => set((n) => { if (e.target.checked) n.wardrobe = { underwear: { id: wardrobeItems("underwear")[0]?.id } }; else delete n.wardrobe; })} />
            Mix and match clothes (tops, bottoms, dresses, layers, accessories)
          </label>)}
        {a.sprite && a.wardrobe && [...WEAR, ...ACC].map(([slot, label]) => {
          const opts = wearOptions(slot); if (!opts.length && slot.startsWith("acc_")) return null;
          const worn = a.wardrobe[slot]; const it = worn?.id && WARDROBE.items.get(worn.id);
          const fill = it?.layers.find((l) => l.name === "fill"); const trim = it?.layers.find((l) => l.name === "trim");
          return (
            <div key={`w-${slot}`} style={{ display: "flex", gap: 6, alignItems: "flex-end" }}>
              <div style={{ flex: 1 }}>
                {sel(label, worn?.id ?? "", [...(slot === "underwear" ? [] : [["", opts.length ? "None" : "None yet"]]), ...opts], (v) => set((n) => {
                  if (v) { n.wardrobe[slot] = { id: v }; for (const c of WEAR_CLASH[slot] ?? []) delete n.wardrobe[c]; } else delete n.wardrobe[slot];
                }))}
              </div>
              {fill && <input type="color" aria-label={`${label} colour`} value={worn.main ?? fill.base} onChange={(e) => set((n) => { n.wardrobe[slot].main = e.target.value; })} style={{ width: 32, height: 30, border: "none", background: "none" }} />}
              {trim && <input type="color" aria-label={`${label} trim colour`} title="Trim (stripes, panels)" value={worn.trim ?? trim.base} onChange={(e) => set((n) => { n.wardrobe[slot].trim = e.target.value; n.wardrobe[slot].trimSet = true; })} style={{ width: 24, height: 24, border: "none", background: "none" }} />}
            </div>);
        })}
        {a.sprite && <p key="sprite-note" style={{ gridColumn: "1 / -1", fontSize: 12, color: C.faint, margin: 0 }}>Illustrated art keeps its own pose and uniform cut; pick from its drawn hairstyles. Skin, hair, eye and clothing colours still apply.</p>}
        {engineOn && head("Fine shape (procedural engine)")}
        {engineOn && SHAPE_KEYS.map((k) => (
          <Field label={`${SHAPE_LABELS[k]}: ${(a.shape?.[k] ?? shape[k]).toFixed(2)}`} key={`shape-${k}`}>
            <input type="range" min={k === "eyeTilt" ? -1 : 0.7} max={k === "eyeTilt" ? 1 : 1.3} step={0.01} value={a.shape?.[k] ?? shape[k]} onChange={(e) => set((n) => { n.shape = { ...(n.shape ?? {}), [k]: +e.target.value }; })} />
          </Field>))}
        {engineOn && a.shape && <button key="shape-reset" type="button" onClick={() => set((n) => { delete n.shape; })} style={{ ...input, cursor: "pointer", gridColumn: "1 / -1", justifySelf: "start" }}>Reset fine shape</button>}
        {head("Body")}
        {sel("Body", a.body.base, BASES, (v) => set((n) => { n.body.base = v; if (v.startsWith("masculine")) { n.body.bust = 0; n.face.lash = 0; } }))}
        {num("Height", a.body.height, 4, (v) => set((n) => { n.body.height = v; }))}
        {num("Build", a.body.build, 5, (v) => set((n) => { n.body.build = v; }))}
        {!masc && num("Bust", a.body.bust, 4, (v) => set((n) => { n.body.bust = v; }))}
        {num("Hips", a.body.hips, 4, (v) => set((n) => { n.body.hips = v; }))}
        {num("Shoulders", a.body.shoulders, 2, (v) => set((n) => { n.body.shoulders = v; }))}
        {head("Skin")}
        {sel("Skin", a.skin.tone, SKIN_PALETTE.map((s) => [s.id, s.label]), (v) => set((n) => { n.skin.tone = v; delete n.skin.hex; }))}
        {pick("Custom skin", colorOf.skin(a), (v) => set((n) => { n.skin.hex = v; }))}
        {num("Freckles", a.skin.freckles, 4, (v) => set((n) => { n.skin.freckles = v; }))}
        {num("Rosy cheeks", a.skin.blush, 3, (v) => set((n) => { n.skin.blush = v; }))}
        {chips("Moles", a.skin.moles ?? [], MOLE_SPOTS, (v) => set((n) => { n.skin.moles = v; }))}
        {chips("Beauty marks", a.skin.beauty ?? [], MOLE_SPOTS, (v) => set((n) => { n.skin.beauty = v; }))}
        {chips("Scars", a.skin.scars ?? [], SCAR_SPOTS, (v) => set((n) => { n.skin.scars = v; }))}
        {head("Hair")}
        {sel("Hair style", a.hair.style, ART2_HAIR.map((h) => [h.id, h.label]), (v) => set((n) => { n.hair.style = v; }))}
        {sel("Hair colour", a.hair.color, HAIR_COLORS_ALL.map((s) => [s.id, s.label]), (v) => set((n) => { n.hair.color = v; }))}
        {pick("Custom hair", colorOf.hair(a.hair.color), (v) => set((n) => { n.hair.color = v; }))}
        {sel("Roots", a.hair.roots ?? "", TONES, (v) => set((n) => { if (v) n.hair.roots = v; else delete n.hair.roots; }))}
        {sel("Tips", a.hair.tip ?? "", TONES, (v) => set((n) => { if (v) n.hair.tip = v; else delete n.hair.tip; }))}
        {num("Hair length", lengthStep, 4, (v) => set((n) => { n.hair.length = v * 25; }), LENGTHS[lengthStep])}
        {head("Face")}
        {sel("Face shape", a.face.jaw, JAWS, (v) => set((n) => { n.face.jaw = v; }))}
        {sel("Eye shape", a.face.eyeShape, EYES.map((e) => [e, title(e)]), (v) => set((n) => { n.face.eyeShape = v; }))}
        {sel("Eye colour", a.face.eyeColor, EYE_PALETTE.map((s) => [s.id, s.label]), (v) => set((n) => { n.face.eyeColor = v; }))}
        {pick("Custom eyes", colorOf.eye(a.face.eyeColor), (v) => set((n) => { n.face.eyeColor = v; }))}
        {num("Lashes", a.face.lash, 2, (v) => set((n) => { n.face.lash = v; }), ["None", "Some", "Full"][a.face.lash])}
        {sel("Brows", a.face.brow, BROWS.map((e) => [e, title(e)]), (v) => set((n) => { n.face.brow = v; }))}
        {sel("Brow colour", a.face.browColor, BROW_COLORS.map((c) => [c.id, c.label]), (v) => set((n) => { n.face.browColor = v; }))}
        {sel("Lips", a.face.lips, LIPS, (v) => set((n) => { n.face.lips = v; }))}
        {sel("Glasses", a.face.glasses ?? "none", GLASSES.map((x) => [x, { none: "None", rect: "Rectangular", round: "Round", thin: "Thin wire", half: "Half-rim" }[x]]), (v) => set((n) => { n.face.glasses = v; }))}
        {a.face.glasses && a.face.glasses !== "none" && pick("Frame colour", a.face.glassesColor ?? "#25272c", (v) => set((n) => { n.face.glassesColor = v; }))}
        {head("Makeup")}
        {sel("Eyeliner", a.face.liner || "none", [["none", "None"], ["thin", "Thin"], ["wing", "Winged"]], (v) => set((n) => { n.face.liner = v; }))}
        {sel("Eyeshadow", a.makeup.shadow, SHADOW_PALETTE.map((c) => [c.id, c.label]), (v) => set((n) => { n.makeup.shadow = v; }))}
        {sel("Lipstick", a.makeup.lipstick, LIPSTICK_PALETTE.map((c) => [c.id, c.label]), (v) => set((n) => { n.makeup.lipstick = v; }))}
        {sel("Blush colour", a.makeup.blush, BLUSH_PALETTE.map((c) => [c.id, c.label]), (v) => set((n) => { n.makeup.blush = v; }))}
        <Field label="Lip gloss" key="gloss"><input type="checkbox" checked={!!a.makeup.gloss} onChange={(e) => set((n) => { n.makeup.gloss = e.target.checked; })} /></Field>
        {chips("Piercings", a.piercings ?? [], PIERCE_SPOTS, (v) => set((n) => { n.piercings = v; }))}
        {head("Preview")}
        {sel("Expression (preview)", expr, ART2_EXPRESSIONS.map((e) => [e, title(e)]), setExpr)}
        <div style={{ gridColumn: "1 / -1", fontSize: 13, color: C.text, marginTop: 8, borderTop: `1px solid ${C.line}`, paddingTop: 12 }}>
          Off-duty clothes <span style={{ color: C.faint, fontSize: 12 }}>(work uniforms are issued by each job)</span>
        </div>
        {SLOTS.map(([slot, label]) => {
          const worn = a.outfit.find((o) => slotOf(o.id) === slot);
          return (
            <div key={slot} style={{ display: "flex", gap: 6, alignItems: "flex-end" }}>
              <div style={{ flex: 1 }}>
                {sel(label, worn ? baseId(worn.id) : "", [["", "None"], ...GARMENTS.filter((x) => x.slot === slot).map((x) => [x.id, x.label])], (v) => setSlot(slot, v))}
              </div>
              {worn && <input type="color" aria-label={`${label} colour`} value={/^#[0-9a-f]{6}$/i.test(worn.main) ? worn.main : "#888888"}
                onChange={(e) => setColour(slot, e.target.value)} style={{ width: 32, height: 30, border: "none", background: "none" }} />}
              {worn && <input type="color" aria-label={`${label} trim colour`} title="Trim (stripes, panels)" value={/^#[0-9a-f]{6}$/i.test(worn.trim ?? "") ? worn.trim : "#f4eef2"}
                onChange={(e) => setTrim(slot, e.target.value)} style={{ width: 24, height: 24, border: "none", background: "none" }} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

