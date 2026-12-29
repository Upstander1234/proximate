// apartmentLife.js: sleeping, eating, dressing, unpacking, TV and study at home, as interaction-ring
// entries (../ui/interact.js). Every rule is the campaign's own: blockedReason and
// doActivity (campaign/life.js) and toggleWorn (campaign/clothing.js). This file
// only decides what is within reach.
import { ACTIVITIES, blockedReason, boxesPacked, doActivity, unpackBoxes } from "../../campaign/life.js";
import { toggleWorn } from "../../campaign/clothing.js";
import { isInside, stationsInReach } from "./apartmentPlan.js";

const act = (id) => ACTIVITIES.find((a) => a.id === id);
const AT_STATION = { bed: ["sleep", "nap"], stove: ["cook"], sofa: ["tv"], table: ["readText"] };

/**
 * room: world.rooms.get(apartmentId). getG / setG(next): the game state.
 * position(): the on-foot player's world position {x, z}.
 * items: () => wardrobe catalog entries {id, slot, label}.
 * canDress(g): a reason the character cannot change clothes, or null.
 * say(text): where the campaign's own log lines go.
 */
export function createApartmentLife({ room, getG, setG, position, items = () => [], canDress = () => null, say = () => {} }) {
  let wardrobeOpen = false;

  const reach = () => { const p = position(); return stationsInReach(room, p.x, p.z); };

  function run(id) {
    const before = getG();
    if (blockedReason(act(id), before)) return false;
    const next = doActivity(before, id);
    setG(next);
    const old = new Set(before.life.log ?? []);
    for (const line of next.life.log ?? []) if (!old.has(line)) say(line.text);
    return true;
  }

  function entry(id, label, then) {
    const why = () => blockedReason(act(id), getG());
    return { id: `home_${id}`, label, disabled: () => !!why(), reason: why, run: () => { if (run(id)) then?.(); } };
  }

  function wear(item) {
    const g = getG();
    if (canDress(g)) return;
    const wardrobe = toggleWorn(g.avatar?.wardrobe || { underwear: { id: "underwear:underwear" } }, item);
    setG({ ...g, avatar: { ...g.avatar, wardrobe } });
  }

  /** One ring branch per slot the player owns something for. */
  function wardrobeNodes() {
    const closet = getG().life.closet || {};
    const owned = items().filter((it) => closet[it.id] && it.slot !== "underwear");
    const slots = [...new Set(owned.map((it) => it.slot))];
    const worn = (it) => getG().avatar?.wardrobe?.[it.slot]?.id === it.id;
    return [
      ...slots.map((slot) => ({
        id: `home_slot_${slot}`, label: slot.replace(/^acc_/, "").replace(/^./, (c) => c.toUpperCase()),
        children: () => owned.filter((it) => it.slot === slot).map((it) => ({
          id: `home_wear_${it.id}`, label: () => `${worn(it) ? "Take off" : "Put on"} ${it.label}`, run: () => wear(it),
        })),
      })),
      { id: "home_wardrobe_close", label: "Close the wardrobe", run: () => { wardrobeOpen = false; } },
    ];
  }

  /** Call every frame: walking away from the wardrobe closes it. */
  function update() {
    if (wardrobeOpen && !reach().includes("wardrobe")) wardrobeOpen = false;
  }

  function provider(ctx) {
    if (ctx.self || !ctx.onFoot) return [];
    update();
    const out = [];
    for (const station of reach()) {
      if (station === "boxes") {
        const g = getG();
        if (boxesPacked(g)) out.push({ id: "home_unpack", label: "Unpack the boxes", disabled: !!g.life.onShift, reason: g.life.onShift ? "You're on shift" : "",
          run: () => { const next = unpackBoxes(getG()); if (next !== getG()) { setG(next); say("Unpacked. It looks like someone lives here."); } } });
      } else if (station === "wardrobe") {
        const why = canDress(getG());
        if (why) out.push({ id: "home_dress", label: "Open the wardrobe", disabled: true, reason: why });
        else if (wardrobeOpen) out.push(...wardrobeNodes());
        else out.push(entry("dress", "Open the wardrobe", () => { wardrobeOpen = true; }));
      } else {
        for (const id of AT_STATION[station]) out.push(entry(id, act(id).name));
      }
    }
    return out;
  }

  return {
    provider, update,
    inside: () => { const p = position(); return isInside(room, p.x, p.z); },
    get wardrobeOpen() { return wardrobeOpen; },
  };
}
