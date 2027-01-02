// index.js: hands-on trauma care in the 3D call. One object the call makes once the patient is in
// the scene: it lists what can be done for the wounds the player can see, runs the close-ups and
// draws the bleeding. It reads the patient and calls the 2D game's own procedures; nothing else.
import { createCloseUp } from "./closeUp.js";
import { createBlood } from "./blood.js";
import { createPressureTool } from "./pressure.js";
import { createImpaledTool } from "./impaled.js";
import { isImpaledWound, impaledActionLabel, impaledDoneNote, impaledPullNote } from "./impaledObject.js";
import { createTourniquetTool } from "./tourniquet.js";
import { createSplintTool } from "./splint.js";
import { createCollarTool } from "./collar.js";
import { createSealTool } from "./seal.js";
import { createShearsTool } from "./shears.js";
import { createIcePack } from "./icePack.js";
import { createClothingOpening, createShoeView } from "./exposureView.js";
import { CLOTH_REGIONS, SHOE_REGIONS, CLOTH_NAME, cutRefusal, markExposed, markShoeOff, regionSite, regionExposed, shoeOff } from "./exposure.js";
import { REGION_LABEL } from "../../clothing.js";
import { ankleIceAction } from "../call/ankleExam.js";
import { giveDose } from "../../physiology.js";
import { remeasure, woundSite, surfaceHits } from "./sites.js";
import { bleedingWounds, packable, splintable, sealable, cuttable, collarIndicated, COLLAR_HEIGHTS, LIMBS, SITE_NAME } from "./rules.js";
import { markTourniquet, tourniquetMarkNote, tourniquetCheckNote } from "./tqTime.js";

/**
 * gate(item): why the thing cannot be done for want of its bag, or null (call/loadCarry.js ids).
 * sceneUi: the feed, the call record, and whatever else has the player's hands.
 * crew: the partner who can hold the head, { name, holding(), busy(), hold(), release() }, or null.
 */
export function createTrauma({ scene, canvas, patient, handsOn, runtime, sceneUi, gate = () => null, crew = null, signal, onSpent, graphicContent = "full", sealed = () => null }) {
  let graphic = graphicContent;
  const wounds = bleedingWounds(runtime.patient?._conditions);
  const fractures = splintable(runtime.patient?._conditions, runtime.scenario?.S?.condition);
  const ice = ankleIceAction(runtime.scenario?.S?.condition);
  let icePack = null;
  const blood = createBlood({ scene, patient, wounds, graphicContent: graphic });
  const closeUp = createCloseUp({ scene, canvas, handsOn, signal, patient });
  const tools = new Map();   // one per wound and kind, so a half-packed wound stays half packed
  const done = new Set();    // "press:legR", "pack:legR", "tq:legR"
  const tqMarks = new Map(); // wound loc -> { at, clock } written on the tourniquet
  const spine = collarIndicated(runtime.patient?._conditions);
  // Which collar setting this neck takes, drawn as in the 2D procedure.
  const neckSize = Math.floor(Math.random() * COLLAR_HEIGHTS.length);
  let headMoved = false;
  // Clothes are only cut off a patient known to be an adult.
  const adult = runtime.scenario?.age >= 18;
  const underCloth = new Map(); // loc -> whether cloth lies over that wound, looked for once
  const openings = new Map();   // region -> clothing opening left by a hand removal
  const shoesView = createShoeView({ patient });
  const hand = { ttl: 0 };

  /** Both hands are needed: let go of the head and set the mask down. */
  function freeHands() {
    sceneUi.freeHands?.();
    if (sceneUi.bagging && !sceneUi.mask?.helping) sceneUi.mask.off();
  }

  function finish(kind, wound) {
    const id = kind === "pack" ? "pack" : "directPressure";
    done.add(`${kind}:${wound.loc}`);
    runtime.give(id);
    runtime.state.done[id] = 1;
    sceneUi.record("procedure", { id, site: wound.loc });
    blood.cover(wound.loc);
    sceneUi.note(kind === "pack"
      ? `The packed wound on the ${SITE_NAME[wound.loc]} stays dry under your hands.`
      : `Blood stops coming through between your fingers.`);
  }

  /** A tourniquet is clipped with the artery closed: the 2D procedure, on that limb alone. */
  function tourniquetOn(wound) {
    done.add(`tq:${wound.loc}`);
    giveDose(runtime.state, { id: "tq", at: runtime.state.t, location: wound.loc });
    runtime.state.given.tq = (runtime.state.given.tq ?? 0) + 1;
    runtime.state.done.tq = 1;
    sceneUi.record("procedure", { id: "tq", site: wound.loc });
    blood.cover(wound.loc);
    sceneUi.note(`The rod is in its clip. Nothing more comes from the ${SITE_NAME[wound.loc]} wound.`);
  }

  /** Write the call's clock time on a tourniquet that is already on. */
  function markTq(wound) {
    const name = SITE_NAME[wound.loc] ?? "limb";
    const mark = markTourniquet(runtime.state.t, runtime.hour ?? 12);
    tqMarks.set(wound.loc, mark);
    tools.get(`tq:${wound.loc}`)?.mark?.(mark.clock);
    sceneUi.record("procedure", { id: "tqTime", site: wound.loc, clock: mark.clock, markedAt: mark.at });
    sceneUi.note(tourniquetMarkNote(name, mark.clock));
  }

  /** Read the marked time and how long it has been on. */
  function checkTq(wound) {
    const mark = tqMarks.get(wound.loc);
    if (!mark) return;
    sceneUi.note(tourniquetCheckNote(SITE_NAME[wound.loc] ?? "limb", mark, runtime.state.t));
  }

  function tqTimes() {
    return wounds.filter((w) => done.has(`tq:${w.loc}`)).map((w) => {
      const name = SITE_NAME[w.loc] ?? "limb";
      if (!tqMarks.has(w.loc)) return { id: `trauma_tq_time_${w.loc}`, label: `Write the time on the ${name} tourniquet`, run: () => markTq(w) };
      return { id: `trauma_tq_check_${w.loc}`, label: `Check the ${name} tourniquet time`, run: () => checkTq(w) };
    });
  }

  function splinted(limb) {
    done.add(`splint:${limb.loc}`);
    runtime.give("splint");
    runtime.state.done.splint = 1;
    sceneUi.record("procedure", { id: "splint", site: limb.name });
    sceneUi.note(`The splint holds the ${limb.name} still.`);
  }

  /** A seal that stays: the 2D procedure, which stops air collecting behind the hole. */
  function sealedOn() {
    done.add("seal:torso");
    runtime.give("chestSeal");
    runtime.state.done.chestSeal = 1;
    sceneUi.record("procedure", { id: "chestSeal" });
    blood.cover("torso");
  }

  /** Whether the model wears something over this wound: a short sleeve leaves the arm bare. */
  function clothed(wound) {
    if (!underCloth.has(wound.loc)) {
      const site = patient.root.isEnabled() ? woundSite(patient, wound) : null;
      const hit = site && surfaceHits(patient, [site.core], [site.n])[0];
      if (!hit) return false;
      underCloth.set(wound.loc, !/skin/i.test(hit.mesh.material?.name ?? ""));
    }
    return underCloth.get(wound.loc);
  }

  const regionOfWound = (w) => (w.loc === "abdo" ? "torso" : w.loc);

  /** Wound places with work already on them: done or open in the hands right now. */
  function treatedLocs() {
    const out = new Set();
    for (const w of wounds) {
      if (done.has(`press:${w.loc}`) || done.has(`pack:${w.loc}`) || done.has(`tq:${w.loc}`) || done.has(`seal:${w.loc}`) || done.has(`impaled:${w.loc}`)) out.add(w.loc);
    }
    const t = closeUp.tool;
    if (t && t.loc && ["press", "pack", "tq", "seal", "impaled"].includes(t.kind)) out.add(t.loc);
    return [...out];
  }

  /** The cloth is open round the wound: the 2D game's own exposure of that region. */
  function cutOpen(wound) {
    done.add(`cut:${wound.loc}`);
    const region = regionOfWound(wound);
    markExposed(runtime.state, region, runtime.state.t);
    sceneUi.record("procedure", { id: "shears", site: SITE_NAME[wound.loc], wound: !!wound.type });
    sceneUi.note(wound.type ? `The cloth falls open around the ${SITE_NAME[wound.loc]} wound.` : `The cloth falls open around the ${SITE_NAME[wound.loc]}.`);
  }

  function cutRefused(region) {
    const why = cutRefusal({ region, wounds, treated: treatedLocs() });
    if (why) { sceneUi.note(why); return { ok: false, why }; }
    return null;
  }

  function cuts() {
    if (!adult) return [];
    return wounds.filter((w) => cuttable(w) && !done.has(`cut:${w.loc}`) && !done.has(`seal:${w.loc}`)
      && !done.has(`pack:${w.loc}`) && !regionExposed(runtime.state, regionOfWound(w)) && clothed(w)).map((w) => {
      const region = regionOfWound(w);
      const why = cutRefusal({ region, wounds, treated: treatedLocs() });
      return {
        id: `trauma_cut_${w.loc}`, label: `Cut the clothing open over the ${SITE_NAME[w.loc]} wound`,
        ...(why ? { disabled: true, reason: why } : {}),
        run: () => { if (cutRefused(region)) return { ok: false }; open("cut", w); },
      };
    });
  }

  /** Cutting clothes that do not lie over a wound, anywhere an area is still covered. */
  function regionCuts() {
    if (!adult) return [];
    const treated = treatedLocs();
    const woundRegions = new Set(wounds.filter((w) => cuttable(w) && !done.has(`cut:${w.loc}`) && !done.has(`seal:${w.loc}`)
      && !done.has(`pack:${w.loc}`) && !regionExposed(runtime.state, regionOfWound(w)) && clothed(w)).map(regionOfWound));
    const out = [];
    for (const region of CLOTH_REGIONS) {
      if (regionExposed(runtime.state, region) || woundRegions.has(region)) continue;
      const siteW = regionSite(region);
      const why = cutRefusal({ region, wounds, treated });
      out.push({
        id: `trauma_cut_${region}`, label: `Cut the clothing open: ${REGION_LABEL[region]}`,
        ...(why ? { disabled: true, reason: why } : {}),
        run: () => { if (cutRefused(region)) return { ok: false }; open("cut", siteW); },
      });
    }
    return out;
  }

  function holdHands(region, seconds, shoe = false) {
    if (closeUp.active) return;
    let L, R;
    if (shoe) {
      const j = patient.joints[region === "legR" ? "Foot_R" : "Foot_L"];
      if (!j) return;
      const p = j.getAbsolutePosition();
      L = p.clone(); L.x -= 0.05; L.y += 0.05;
      R = p.clone(); R.x += 0.05; R.y += 0.05;
    } else {
      const site = woundSite(patient, regionSite(region));
      if (!site) return;
      L = site.at.clone().add(site.n.scale(0.04)).add(site.along.scale(0.06));
      R = site.at.clone().add(site.n.scale(0.04)).add(site.along.scale(-0.06));
    }
    handsOn.hold({ L, R, grip: 0.8, pose: "pinch", poseL: "pinch" });
    hand.ttl = seconds;
  }

  /** Hands, not shears: the garment is drawn off the region and the skin below is shown. */
  function removeClothing(region) {
    if (!adult) return { ok: false, why: "Clothes are only removed from an adult patient." };
    if (regionExposed(runtime.state, region)) return { ok: false, why: "That area is already exposed." };
    let opening = openings.get(region);
    if (!opening) {
      if (!woundSite(patient, regionSite(region))) return { ok: false, why: "That area cannot be reached." };
      opening = createClothingOpening({ scene, patient, region, removed: true });
      openings.set(region, opening);
    }
    opening.update();
    markExposed(runtime.state, region, runtime.state.t);
    sceneUi.record("procedure", { id: "expose", site: REGION_LABEL[region] });
    sceneUi.note(`You take the ${CLOTH_NAME[region]} off the ${REGION_LABEL[region]}. Skin shows where it lay.`);
    holdHands(region, 1.1);
    return { ok: true };
  }

  /** Shoes come off by hand; the shoe mesh for that foot is removed from the model. */
  function removeShoe(region) {
    if (shoeOff(runtime.state, region)) return { ok: false, why: "That shoe is already off." };
    markShoeOff(runtime.state, region, runtime.state.t);
    shoesView.apply(runtime.state.shoesOff);
    sceneUi.record("procedure", { id: "shoe", site: REGION_LABEL[region] });
    sceneUi.note(`You take the shoe off the ${REGION_LABEL[region]}.`);
    holdHands(region, 0.9, true);
    return { ok: true };
  }

  function clothingActions() {
    const out = adult ? [...cuts(), ...regionCuts()] : [];
    if (adult) for (const region of CLOTH_REGIONS) {
      if (regionExposed(runtime.state, region)) continue;
      out.push({ id: `trauma_remove_${region}`, label: `Remove the ${CLOTH_NAME[region]}: ${REGION_LABEL[region]}`, run: () => removeClothing(region) });
    }
    for (const region of SHOE_REGIONS) {
      if (shoeOff(runtime.state, region)) continue;
      out.push({ id: `trauma_shoe_${region}`, label: `Remove the shoe: ${REGION_LABEL[region]}`, run: () => removeShoe(region) });
    }
    return out;
  }

  function seals() {
    return wounds.filter((w) => sealable(w) && !done.has("seal:torso")).map((w) => {
      const why = gate("chestSeal");
      return { id: "trauma_seal", label: "Put a chest seal on the chest wound", ...(why ? { disabled: true, reason: why } : {}), run: () => open("seal", w) };
    });
  }

  /** The collar is round the neck: with nobody holding the head, it moves. */
  function collarRound() {
    if (!crew || crew.holding()) return;
    headMoved = true;
    sceneUi.note("The head rolls as the back of the collar goes under the neck.");
  }

  function collared() {
    done.add("collar:neck");
    runtime.give("cCollar");
    runtime.state.done.cCollar = 1;
    sceneUi.record("procedure", { id: "cCollar", headMoved });
    sceneUi.note("The collar sits snug under the chin.");
  }

  function holdHead() {
    sceneUi.freeHands?.();
    if (!crew.hold()) return;
    runtime.give("cspine");
    runtime.state.done.cspine = 1;
    sceneUi.record("procedure", { id: "cspine" });
  }

  function collars() {
    if (!spine) return [];
    const out = [];
    if (crew) {
      if (crew.busy()) out.push({ id: "trauma_head_release", label: `Have ${crew.name} let go of the head`, run: () => crew.release() });
      else if (!done.has("collar:neck")) out.push({ id: "trauma_head_hold", label: `Have ${crew.name} hold the head`, run: holdHead });
    }
    if (!done.has("collar:neck")) {
      const why = gate("cCollar");
      out.push({ id: "trauma_collar", label: "Put on a neck collar", ...(why ? { disabled: true, reason: why } : {}), run: () => open("collar", { loc: "neck" }) });
    }
    return out;
  }

  function finishImpaled(wound) {
    const where = SITE_NAME[wound.loc] ?? "body";
    done.add(`impaled:${wound.loc}`);
    sceneUi.record("procedure", { id: "impaled", site: wound.loc });
    blood.cover(wound.loc);
    sceneUi.note(impaledDoneNote(where));
  }

  function impaledPullRefused(wound) {
    const where = SITE_NAME[wound.loc] ?? "body";
    sceneUi.note(impaledPullNote(where));
    sceneUi.record("procedure", { id: "impaledPull", site: wound.loc, refused: true });
  }

  function impaledTool(wound) {
    const key = `impaled:${wound.loc}`;
    let tool = tools.get(key);
    if (!tool) {
      tool = createImpaledTool({ scene, patient, handsOn, wound, where: SITE_NAME[wound.loc] ?? "body",
        onDone: () => finishImpaled(wound), onPull: () => impaledPullRefused(wound), say: sceneUi.note });
      tool.loc = wound.loc; tool.kind = "impaled";
      tools.set(key, tool);
    }
    return tool;
  }

  function open(kind, wound) {
    const key = `${kind}:${wound.loc}`;
    let tool = tools.get(key);
    if (!tool) {
      tool = kind === "collar" ? createCollarTool({ scene, patient, handsOn, need: neckSize, onWrap: collarRound, onHold: collared, say: sceneUi.note })
        : kind === "seal" ? createSealTool({ scene, patient, handsOn, runtime, wound, onSeal: sealedOn, say: sceneUi.note })
        : kind === "cut" ? createShearsTool({ scene, patient, handsOn, wound, onCut: () => cutOpen(wound) })
        : kind === "tq" ? createTourniquetTool({ scene, patient, handsOn, wound, onClip: () => tourniquetOn(wound) })
        : kind === "splint" ? createSplintTool({ scene, patient, handsOn, wound, onHold: () => splinted(wound), say: sceneUi.note })
        : kind === "impaled" ? impaledTool(wound)
        : createPressureTool({ scene, patient, handsOn, runtime, wound, pack: kind === "pack", onDone: () => finish(kind, wound), graphicContent: graphic });
      tool.loc = wound.loc; tool.kind = kind;
      if (kind === "seal" || kind === "pack") onSpent?.("pouch"); // torn open once per wound
      tools.set(key, tool);
    }
    if (kind === "impaled" && !tool.spentPouch && !done.has(`impaled:${wound.loc}`)) {
      tool.spentPouch = true;
      onSpent?.("pouch");
    }
    if (hand.ttl > 0) { hand.ttl = 0; handsOn.hold(null); }
    freeHands();
    remeasure(patient);
    closeUp.open(tool);
  }

  function splints() {
    return fractures.filter((f) => !done.has(`splint:${f.loc}`)).map((f) => {
      const why = gate("splint");
      return { id: `trauma_splint_${f.loc}`, label: `Splint the ${f.name}`, ...(why ? { disabled: true, reason: why } : {}), run: () => open("splint", f) };
    });
  }

  /** The cold pack on the ankle: one treatment step, then the wrapped pack stays on the ankle. */
  function applyIce() {
    if (!ice || done.has("ice:legR")) return;
    done.add("ice:legR");
    sceneUi.record("procedure", { id: "ice", site: "right ankle" });
    sceneUi.note(ice.note);
    icePack ??= createIcePack({ scene, patient });
    icePack.place();
  }

  function ices() {
    return ice && !done.has("ice:legR") ? [{ id: "trauma_ice_legR", label: ice.label, run: applyIce }] : [];
  }

  for (const w of wounds) if (isImpaledWound(w)) impaledTool(w);

  function entries() {
    return [...clothingActions(), ...bleeds(), ...tqTimes(), ...seals(), ...splints(), ...ices(), ...collars()];
  }

  function bleeds() {
    return wounds.flatMap((w) => {
      const where = SITE_NAME[w.loc] ?? w.loc;
      if (done.has(`pack:${w.loc}`) || done.has(`tq:${w.loc}`)) return [];
      if (isImpaledWound(w)) {
        if (done.has(`impaled:${w.loc}`)) return [];
        const why = gate("dressing") ?? sealed("dressing");
        return [{ id: `trauma_impaled_${w.loc}`, label: impaledActionLabel(where),
          ...(why ? { disabled: true, reason: why } : {}), run: () => open("impaled", w) }];
      }
      const out = [];
      if (!done.has(`press:${w.loc}`)) out.push({ id: `trauma_press_${w.loc}`, label: `Press on the ${where} wound`, run: () => open("press", w) });
      if (packable(w)) {
        const why = gate("dressing") ?? sealed("dressing");
        out.push({ id: `trauma_pack_${w.loc}`, label: `Pack the ${where} wound`, ...(why ? { disabled: true, reason: why } : {}), run: () => open("pack", w) });
      }
      if (LIMBS.includes(w.loc)) {
        const why = gate("tourniquet") ?? sealed("tourniquet");
        out.push({ id: `trauma_tq_${w.loc}`, label: `Tourniquet on the ${where}`, ...(why ? { disabled: true, reason: why } : {}), run: () => open("tq", w) });
      }
      return out;
    });
  }

  return {
    /** Nodes for the patient's ring. Nothing is offered when there is nothing to treat. */
    actions: () => (entries().length ? [{ id: "med_trauma", label: "Bleeding and trauma", children: entries }] : []),
    get active() { return closeUp.active; },
    update(dt) {
      closeUp.update(dt);
      icePack?.update();
      for (const o of openings.values()) o.update();
      if (hand.ttl > 0) {
        hand.ttl -= dt;
        if (hand.ttl <= 0 && !closeUp.active) handsOn.hold(null);
      }
      const held = closeUp.tool?.kind === "tq" ? closeUp.tool : null;
      for (const w of wounds) blood.stop(w.loc, held?.loc === w.loc && held.occluding);
      blood.update(dt, { bleeding: runtime.patient?.activeBleedRate ?? 0, visible: patient.root.isEnabled() });
      for (const t of tools.values()) if (t !== closeUp.tool) t.settle?.();
    },
    /** Switch blood and wound look for the whole trauma scene without a reload. */
    setGraphicContent(mode) {
      graphic = mode;
      blood.setGraphicContent(mode);
      for (const t of tools.values()) t.setGraphicContent?.(mode);
    },
    /** For checks: the wounds, the open tool and a way to open one. */
    wounds, open, close: closeUp.end,
    get tool() { return closeUp.tool; },
    dispose() { closeUp.dispose(); for (const t of tools.values()) t.dispose(); for (const o of openings.values()) o.dispose(); shoesView.dispose(); icePack?.dispose(); blood.dispose(); },
  };
}
