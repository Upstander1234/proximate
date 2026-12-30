// boardRoom.js: a corkboard on a wall with a printed sheet for each job or course (boardCards.js),
// pinned at real sizes. A click picks a sheet and the camera steps up to it. Meters, the wall at +z.
import { boardGrid } from "./boardCards.js";

const SHEET = { w: 0.2, h: 0.26 }, GAP = 0.03, MID = 1.45;
const INK = "#1c2130", FONT = "'Barlow', 'Segoe UI', Helvetica, Arial, sans-serif";

function lines(c, text, x, y, width, step, max = 3) {
  let row = "", used = 0;
  for (const word of text.split(" ")) {
    const next = row ? `${row} ${word}` : word;
    if (row && c.measureText(next).width > width) {
      c.fillText(row, x, y); y += step; row = word;
      if (++used === max) return y;
    } else row = next;
  }
  if (row) { c.fillText(row, x, y); y += step; }
  return y;
}

function drawSheet(card, picked) {
  return (c, w, h) => {
    const pad = w * 0.07, width = w - pad * 2;
    c.fillStyle = picked ? "#fff6c8" : card.reason ? "#e4e2da" : "#fbfaf5"; c.fillRect(0, 0, w, h);
    c.fillStyle = card.section === "Other work" ? "#2e6a4a" : "#1f2f57"; c.fillRect(0, 0, w, h * 0.05);
    c.textAlign = "left"; c.textBaseline = "alphabetic"; c.fillStyle = INK;
    c.font = `700 ${w * 0.11}px ${FONT}`;
    let y = lines(c, card.title, pad, h * 0.16, width, w * 0.12);
    c.font = `400 ${w * 0.075}px ${FONT}`;
    y = lines(c, card.from, pad, y, width, w * 0.09, 2) + h * 0.02;
    c.font = `700 ${w * 0.13}px ${FONT}`; c.fillText(card.pay, pad, y + h * 0.04); y += h * 0.12;
    c.font = `400 ${w * 0.07}px ${FONT}`;
    y = lines(c, card.when, pad, y, width, w * 0.085);
    lines(c, card.note, pad, y + h * 0.02, width, w * 0.085, 2);
    if (card.stamp) {
      c.fillStyle = "#b4282d"; c.fillRect(0, h * 0.86, w, h * 0.14);
      c.fillStyle = "#ffffff"; c.textAlign = "center"; c.font = `700 ${w * 0.11}px ${FONT}`; c.fillText(card.stamp, w / 2, h * 0.955);
    }
  };
}

export async function buildBoard(stage) {
  const { scene, paint, surface, box, cylinder, sign, pickable, group } = stage;
  const wall = paint("wall", "#d9d5ca", { rough: 0.95 }), wood = surface("w_floor_wood");
  const cork = paint("cork", "#a9774b", { rough: 1 }), frame = paint("frame", "#5b4330", { rough: 0.6 }), pin = paint("pin", "#c0392b", { rough: 0.3 });
  box("floor", [7, 0.1, 5], [0, -0.05, -1.4], wood, { cast: false });
  box("wall", [7, 3, 0.15], [0, 1.5, 1.1], wall, { cast: false });
  const face = 1.1 - 0.075;
  let made = null, cards = [], shown = null;

  /** Pin up a sheet per card; the board is cut to fit them. */
  function hang(list) {
    // Each sheet has its own picture texture and material, and the stage's paints are shared, so free
    // only the old sheets' materials (with their textures) before the group drops their meshes.
    for (const card of cards) card.sheet.mesh.material?.dispose(false, true);
    made?.dispose();
    made = group("board");
    const grid = boardGrid(list.length, SHEET.w, SHEET.h, GAP), pad = 0.08;
    const W = grid.width + pad, H = grid.height + pad, mid = Math.max(MID, H / 2 + 0.45);
    box("cork", [W, H, 0.03], [0, mid, face - 0.015], cork, { parent: made, cast: false });
    for (const [w, h, x, y] of [[W + 0.1, 0.05, 0, H / 2 + 0.025], [W + 0.1, 0.05, 0, -H / 2 - 0.025], [0.05, H, W / 2 + 0.025, 0], [0.05, H, -W / 2 - 0.025, 0]]) {
      box("edge", [w, h, 0.05], [x, mid + y, face - 0.025], frame, { parent: made });
    }
    cards = list.map((card, i) => {
      const [x, y] = grid.at(i), at = [x, mid + y, face - 0.032];
      const sheet = sign(`sheet_${card.id}`, [SHEET.w, SHEET.h], at, drawSheet(card, false), { parent: made, pixels: 1600, glow: 0.35 });
      const head = cylinder("pin", { height: 0.012, diameter: 0.014 }, [x, mid + y + SHEET.h / 2 - 0.012, face - 0.04], pin);
      head.rotation.x = Math.PI / 2; head.parent = made;
      pickable(sheet.mesh, card.id);
      return { ...card, at, sheet };
    });
    // Far enough back that the whole board is in a horizontal view of 1.25 rad.
    const whole = Math.max((W + 0.3) / 2 / Math.tan(0.625), 1.2);
    return { target: [0, mid, face], beta: Math.PI / 2, radius: whole };
  }

  let overview = null, key = "";
  return {
    update({ list, selected }) {
      const next = JSON.stringify(list.map((c) => [c.id, c.stamp, !!c.reason, c.note]));
      const rebuilt = next !== key;
      if (rebuilt) { key = next; overview = hang(list); }
      for (const card of cards) if (card.id === selected || card.id === shown) card.sheet.redraw(drawSheet(card, card.id === selected));
      const card = cards.find((c) => c.id === selected);
      if (card) stage.view({ target: card.at, beta: Math.PI / 2, radius: 0.45 }, { swing: 0.3 });
      else stage.view(overview, { swing: 0.3, snap: rebuilt });
      shown = selected;
      scene.render();
    },
  };
}
