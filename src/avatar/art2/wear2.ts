// Wardrobe growth: parametric variants of the base garments (length, neckline, sleeve, cut), so the illustrated style reaches ~150 pieces.
import { GARMENTS, GARMENT_BY_ID, H, buttons, fillOf, jacket, pants, dress, reg, shoes, skirt, top, legs, bootShaft, type Ctx, type Slot, type TopOpts } from './wear0';
import { f, stroke, shade, light, legAt, ink, lerp } from './geom';

const before = GARMENTS.length; void before;
const n = (id: string, label: string, slot: Slot, z: number, draw: (c: Ctx) => string, late = false) => { if (!GARMENT_BY_ID.has(id)) reg(id, label, slot, z, draw, late); };

// ---- tops: neckline x sleeve x hem
const NECKS: [string, TopOpts['neck']][] = [['crew', 'crew'], ['vneck', 'v'], ['scoop', 'scoop'], ['boat', 'boat'], ['square', 'square']];
const SLEEVES: [string, number, string][] = [['sl', 0.42, 'short-sleeve'], ['ls', 1, 'long-sleeve'], ['qs', 0.7, 'three-quarter']];
for (const [nid, nk] of NECKS) for (const [sid, st, sl] of SLEEVES) n(`top_${nid}_${sid}`, `${nid[0]!.toUpperCase()}${nid.slice(1)} top, ${sl}`, 'upper', 30, (c) => top(c, { hem: H(c, 0.9), sl: st, neck: nk }));
for (const [nid, nk] of NECKS.slice(0, 3)) n(`tank_${nid}`, `${nid} tank`, 'upper', 30, (c) => top(c, { hem: H(c, 0.7), sl: 0, neck: nk, strap: true }));
n('offshoulder', 'Off-shoulder top', 'upper', 30, (c) => top(c, { hem: H(c, 0.8), sl: 0.7, neck: 'boat', depth: 0.8 }));
n('polo', 'Polo shirt', 'upper', 30, (c) => top(c, { hem: H(c, 0.95), sl: 0.4, neck: 'v', collar: true, depth: 0.6, extra: buttons(c, c.g.y.neck + 18, c.g.y.neck + 44, 2) }));
// Tucked versions for uniforms worn with a duty belt: hem at the waistband, with the fabric blousing over it.
const blouse = (c: Parameters<typeof top>[0]) => [-1, 1].map((k) => stroke(`M${f(c.g.cx + k * 12)} ${f(c.g.y.waist - 2)}q${f(k * 10)} -14 ${f(k * 26)} -10M${f(c.g.cx + k * (c.g.tw(c.g.y.waist) - 16))} ${f(c.g.y.waist - 4)}q${f(k * 6)} -12 ${f(k * 14)} -8`, shade(c.main, 0.6), 1.8, ' opacity=".35"')).join('');
n('polotucked', 'Polo shirt (tucked)', 'upper', 30, (c) => top(c, { hem: c.g.y.waist + 8, sl: 0.4, neck: 'v', collar: true, depth: 0.6, m: 4, extra: buttons(c, c.g.y.neck + 18, c.g.y.neck + 44, 2) + blouse(c) }));
n('shirttucked', 'Button shirt (tucked)', 'upper', 30, (c) => top(c, { hem: c.g.y.waist + 8, sl: 1, neck: 'v', collar: true, depth: 0.7, m: 5, extra: epaulettes(c) + buttons(c, c.g.y.neck + 26, c.g.y.waist - 6, 5) + blouse(c) }));
n('uniformshort', 'Uniform shirt (short sleeve)', 'upper', 30, (c) => top(c, { hem: c.g.y.waist + 8, sl: 0.42, neck: 'v', collar: true, depth: 0.25, m: 6, extra: epaulettes(c) + buttons(c, c.g.y.neck + 26, c.g.y.waist - 6, 5) + blouse(c) }));
n('shirt', 'Button shirt', 'upper', 30, (c) => top(c, { hem: H(c, 1), sl: 1, neck: 'v', collar: true, depth: 0.7, m: 4, extra: buttons(c, c.g.y.neck + 26, H(c, 0.9), 6) }));
n('oxford', 'Oxford shirt', 'upper', 30, (c) => top(c, { hem: H(c, 1.05), sl: 0.7, neck: 'v', collar: true, depth: 0.7, m: 4, extra: buttons(c, c.g.y.neck + 26, H(c, 0.9), 6) }));
n('henley', 'Henley', 'upper', 30, (c) => top(c, { hem: H(c, 0.95), sl: 1, neck: 'crew', extra: buttons(c, c.g.y.neck + 16, c.g.y.neck + 56, 3) }));
n('crewsweater', 'Crew sweater', 'upper', 31, (c) => top(c, { hem: H(c, 1.05), sl: 1, neck: 'crew', m: 6, sleeveGrow: 7, hemTrim: true }));
n('vsweater', 'V-neck sweater', 'upper', 31, (c) => top(c, { hem: H(c, 1.05), sl: 1, neck: 'v', m: 6, sleeveGrow: 7, hemTrim: true }));
n('cropsweater', 'Cropped sweater', 'upper', 31, (c) => top(c, { hem: c.g.y.under + 24, sl: 1, neck: 'crew', m: 6, sleeveGrow: 7, hemTrim: true }));
n('cropcami', 'Cropped camisole', 'upper', 30, (c) => top(c, { hem: c.g.y.under + 10, sl: 0, neck: 'v', strap: true }));
n('tubetop', 'Tube top', 'upper', 30, (c) => top(c, { hem: H(c, 0.4), sl: 0, neck: 'boat', strap: false, depth: 0.2 }));
n('bellblouse', 'Bell-sleeve blouse', 'upper', 30, (c) => top(c, { hem: H(c, 0.95), sl: 0.9, neck: 'v', sleeveFlare: 22, sleeveGrow: 4, collar: false }));
n('puffblouse', 'Puff-sleeve blouse', 'upper', 30, (c) => top(c, { hem: H(c, 0.9), sl: 0.5, neck: 'square', sleeveGrow: 9 }));
n('bigtee', 'Oversized tee', 'upper', 30, (c) => top(c, { hem: H(c, 1.3), sl: 0.5, neck: 'crew', m: 9, sleeveGrow: 9 }));
n('hoodiecrop', 'Cropped hoodie', 'upper', 31, (c) => top(c, { hem: c.g.y.under + 26, sl: 1, neck: 'crew', m: 8, sleeveGrow: 8, hemTrim: true }));
n('turtlesl', 'Sleeveless turtleneck', 'upper', 30, (c) => top(c, { hem: H(c, 0.9), sl: 0, neck: 'high', strap: false, m: 3 }));
n('sportsbra', 'Sports top', 'upper', 30, (c) => top(c, { hem: c.g.y.under + 8, sl: 0, neck: 'scoop', strap: true, hemTrim: true }));
n('kimonotop', 'Wrap top', 'upper', 30, (c) => top(c, { hem: H(c, 0.9), sl: 0.7, neck: 'v', depth: 1.5, sleeveFlare: 10 }));
n('lacetop', 'Lace top', 'upper', 30, (c) => top(c, { hem: H(c, 0.9), sl: 0.7, neck: 'scoop', extra: `<rect x="0" y="0" width="600" height="1100" fill="${light(c.main, 0.4)}" opacity=".2"/>` }));

// ---- outer
n('cardiganlong', 'Long cardigan', 'outer', 40, (c) => jacket(c, c.g.y.knee - 30, { grow: 7, m: 5 }));
n('bomber', 'Bomber jacket', 'outer', 40, (c) => jacket(c, H(c, 0.85), { zip: true, m: 7, grow: 8 }));
n('denimjacket', 'Denim jacket', 'outer', 40, (c) => jacket(c, H(c, 0.8), { m: 4 }) + buttons(c, c.g.y.under, H(c, 0.7), 3));
n('cropjacket', 'Cropped jacket', 'outer', 40, (c) => jacket(c, c.g.y.under + 30, { zip: true, m: 4 }));
n('vest', 'Waistcoat', 'outer', 40, (c) => jacket(c, H(c, 0.9), { lapel: true, sl: 0, m: 3 }) + buttons(c, c.g.y.under + 8, c.g.y.waist + 14, 4));
n('parka', 'Parka', 'outer', 40, (c) => jacket(c, c.g.y.hip + 40, { zip: true, m: 9, grow: 10 }));
n('peacoat', 'Pea coat', 'outer', 40, (c) => jacket(c, c.g.y.hip + 30, { lapel: true, m: 7, grow: 8 }) + buttons(c, c.g.y.under, c.g.y.hip, 4));
n('longcoat', 'Long coat', 'outer', 40, (c) => jacket(c, c.g.y.ankle - 40, { lapel: true, grow: 9, m: 8 }));
n('labcoat', 'Lab coat', 'outer', 40, (c) => jacket(c, c.g.y.knee - 20, { lapel: true, grow: 8, m: 6 }));
n('shrug', 'Shrug', 'outer', 40, (c) => jacket(c, c.g.y.under + 8, { m: 3, grow: 4 }));

// ---- skirts
const SK: [string, string, number, number, { pleats?: boolean; tight?: boolean; tiers?: boolean }][] = [
  ['skirtmicro', 'Micro skirt', 0.3, 10, {}], ['skirtaline', 'A-line skirt', 0.6, 22, {}], ['skirtmidi', 'Midi skirt', 1.25, 24, {}], ['skirtpleatedmini', 'Pleated mini', 0.38, 20, { pleats: true }], ['skirtpleatedlong', 'Pleated midi', 1.2, 26, { pleats: true }],
  ['skirttennis', 'Tennis skirt', 0.4, 16, { pleats: true }], ['skirtcircle', 'Circle skirt', 0.65, 40, {}], ['skirttiered', 'Tiered skirt', 1.1, 28, { tiers: true }], ['skirttight', 'Tight skirt', 0.7, 0, { tight: true }], ['skirtknee', 'Knee skirt', 0.85, 14, {}],
];
for (const [id, l, len, fl, o] of SK) n(id, l, 'lower', 20, (c) => skirt(c, len, fl, o));
// ---- trousers
const PT: [string, string, number, number, number][] = [['jeansskinny', 'Skinny jeans', 2, 0, -1], ['jeansboot', 'Bootcut jeans', 2, 3, 9], ['jeanswide', 'Wide jeans', 2, 6, 16], ['chinos', 'Chinos', 2, 3, 3], ['slacks', 'Tailored slacks', 2, 2, 2], ['cargo', 'Cargo trousers', 2, 5, 5], ['joggers', 'Joggers', 2, 4, 0], ['culottes', 'Culottes', 1.15, 8, 18], ['capris', 'Capri trousers', 1.35, 2, 1], ['bermuda', 'Bermuda shorts', 0.75, 4, 4], ['hotpants', 'Short shorts', 0.2, 1, 1], ['palazzo', 'Palazzo trousers', 2, 8, 30], ['pencilpants', 'Cropped trousers', 1.5, 2, 0]];
for (const [id, l, k, gr, fl] of PT) n(id, l, 'lower', 20, (c) => { const hemY = k >= 2 ? c.g.y.ankle - 3 : c.g.y.crotch + (c.g.y.ankle - c.g.y.crotch) * (k > 1 ? 0.78 : k * 0.55); return pants(c, hemY, gr, fl) + (id === 'cargo' ? cargoPockets(c) : ''); });

// ---- dresses
const DR: [string, string, Parameters<typeof dress>[1]][] = [
  ['dressmini', 'Mini dress', { sk: 0.4, fl: 14, sl: 0.4, neck: 'scoop' }], ['dressmidi', 'Midi dress', { sk: 1.2, fl: 24, sl: 0.4, neck: 'v' }], ['dresslong', 'Long dress', { sk: 2, fl: 28, sl: 0.4, neck: 'scoop' }], ['dresswrap', 'Wrap dress', { sk: 1, fl: 20, sl: 0.7, neck: 'v' }],
  ['dressshirt', 'Shirt dress', { sk: 0.9, fl: 16, sl: 0.7, neck: 'v', collar: true }], ['dresssweater', 'Sweater dress', { sk: 0.7, fl: 8, sl: 1, neck: 'crew', belt: false }], ['dressslip', 'Slip dress', { sk: 1, fl: 6, sl: 0, neck: 'v', strap: true, belt: false }], ['dressball', 'Ball gown', { sk: 2, fl: 50, sl: 0, neck: 'boat', belt: true }],
  ['dresspinafore', 'Pinafore', { sk: 0.62, fl: 20, sl: 0, neck: 'square', strap: true }], ['dressqs', 'Three-quarter dress', { sk: 0.8, fl: 20, sl: 0.7, neck: 'boat' }], ['dresstiered', 'Tiered dress', { sk: 1.1, fl: 26, sl: 0, neck: 'scoop', strap: true, tiers: true }], ['dressfitted', 'Fitted dress', { sk: 0.8, fl: 0, sl: 0.4, neck: 'crew', tight: true }],
  ['dressschool', 'School dress', { sk: 0.55, fl: 22, sl: 0.4, neck: 'v', collar: true, pleats: true }], ['dressgala', 'Gala dress', { sk: 2, fl: 12, sl: 0, neck: 'v', strap: true, tight: true, slit: true, belt: false }], ['dressspring', 'Spring dress', { sk: 0.75, fl: 24, sl: 0.3, neck: 'square', strap: false }],
];
for (const [id, l, o] of DR) n(id, l, 'full', 25, (c) => dress(c, o));
n('overalls', 'Dungarees', 'full', 25, (c) => pants(c, c.g.y.ankle - 3, 3, 6) + top(c, { hem: c.g.y.waist + 2, sl: 0, neck: 'square', strap: true }));
n('romper', 'Romper', 'full', 25, (c) => pants(c, c.g.y.crotch + 40, 3, 4) + top(c, { hem: c.g.y.waist + 6, sl: 0, neck: 'scoop', strap: true }));
n('kimono', 'Yukata', 'full', 25, (c) => dress(c, { sk: 1.9, fl: 4, sl: 0.9, neck: 'v', belt: true }));
n('tracksuit', 'Tracksuit', 'full', 25, (c) => pants(c, c.g.y.ankle - 3, 4, 3) + top(c, { hem: H(c, 1.05), sl: 1, neck: 'crew', m: 6, sleeveGrow: 6, hemTrim: true }));
n('suit', 'Suit', 'full', 25, (c) => pants(c, c.g.y.ankle - 3, 3, 2) + top(c, { hem: H(c, 0.95), sl: 1, neck: 'v', collar: true, m: 4 }) + jacket(c, H(c, 1.15), { lapel: true }));
n('uniformjk', 'Uniform', 'full', 25, (c) => skirt(c, 0.6, 24, { pleats: true }) + top(c, { hem: H(c, 0.9), sl: 0.5, neck: 'v', collar: true }));
n('scrubs', 'Scrubs', 'full', 25, (c) => pants(c, c.g.y.ankle - 3, 4, 3) + top(c, { hem: H(c, 1), sl: 0.4, neck: 'v', m: 5 }));
n('apronuniform', 'Waitress uniform', 'full', 25, (c) => dress(c, { sk: 0.6, fl: 20, sl: 0.4, neck: 'square', collar: false }));
n('swimsuit', 'Swimsuit', 'full', 25, (c) => top(c, { hem: c.g.y.hip - 4, sl: 0, neck: 'scoop', strap: true }));
n('bathrobe', 'Bathrobe', 'full', 25, (c) => dress(c, { sk: 1.3, fl: 8, sl: 1, neck: 'v', belt: true }));
n('pajamas', 'Pyjamas', 'full', 25, (c) => pants(c, c.g.y.ankle - 3, 4, 3) + top(c, { hem: H(c, 1), sl: 1, neck: 'v', collar: true, m: 5, extra: buttons(c, c.g.y.neck + 26, H(c, 0.9), 5) }));

// ---- legwear / footwear
n('thighhighs', 'Thigh-high socks', 'legwear', 10, (c) => legs(c, c.g.y.crotch + 36, c.g.y.ankle + 6, 1.5));
n('pantyhose', 'Sheer tights', 'legwear', 10, (c) => legs(c, c.g.y.crotch - 14, c.g.y.ankle + 6, 1, c.main, '', 0.55));
n('fishnets', 'Fishnets', 'legwear', 10, (c) => legs(c, c.g.y.crotch - 14, c.g.y.ankle + 6, 1, c.main, `<g stroke="${shade(c.main, 0.6)}" stroke-width="1" opacity=".5">${Array.from({ length: 40 }, (_, i) => `<path d="M0 ${f(c.g.y.crotch + i * 14)}L600 ${f(c.g.y.crotch + i * 14 + 14)}"/>`).join('')}</g>`, 0.8));
n('legwarmers', 'Leg warmers', 'legwear', 10, (c) => legs(c, c.g.y.knee - 6, c.g.y.ankle + 4, 3));
n('crewsocks', 'Crew socks', 'legwear', 10, (c) => legs(c, c.g.y.ankle - 60, c.g.y.ankle + 6, 1.5));
n('stripedknee', 'Striped knee-highs', 'legwear', 10, (c) => legs(c, c.g.y.knee + 10, c.g.y.ankle + 6, 1.5, c.main, Array.from({ length: 12 }, (_, i) => `<rect x="0" y="${f(c.g.y.knee + 14 + i * 14)}" width="600" height="6" fill="${c.trim}"/>`).join('')));
n('pumps', 'Pumps', 'footwear', 15, (c) => shoes(c, { heel: 9, up: c.g.y.ankle + 12, toe: 3 }));
n('stilettos', 'Stilettos', 'footwear', 15, (c) => shoes(c, { heel: 18, up: c.g.y.ankle + 10, toe: 2 }));
n('wedges', 'Wedges', 'footwear', 15, (c) => shoes(c, { heel: 14, up: c.g.y.ankle + 6, toe: 4, sole: 6 }));
n('platforms', 'Platform shoes', 'footwear', 15, (c) => shoes(c, { sole: 9, toe: 5 }));
n('oxfords', 'Oxford shoes', 'footwear', 15, (c) => shoes(c, { sole: 4, up: c.g.y.ankle - 2 }));
n('highsneakers', 'High-top sneakers', 'footwear', 16, (c) => bootShaft(c, c.g.y.ankle - 24) + shoes(c, { sole: 6, col: c.main, toe: 8, up: c.g.y.ankle - 10 }));
n('combat', 'Combat boots', 'footwear', 16, (c) => bootShaft(c, c.g.y.ankle - 40) + shoes(c, { sole: 7, up: c.g.y.ankle - 8, heel: 3 }));
n('rainboots', 'Rain boots', 'footwear', 16, (c) => bootShaft(c, c.g.y.knee + 12) + shoes(c, { sole: 5, up: c.g.y.ankle - 8 }));
n('thighboots', 'Thigh boots', 'footwear', 16, (c) => bootShaft(c, c.g.y.crotch + 50) + shoes(c, { sole: 5, up: c.g.y.ankle - 8, heel: 8 }));
n('slippers', 'Slippers', 'footwear', 15, (c) => shoes(c, { up: c.g.y.ankle + 16, toe: 6, sole: 5 }));
n('flipflops', 'Flip-flops', 'footwear', 15, (c) => shoes(c, { up: c.g.y.ankle + 18, toe: 6, open: true }));
n('strappyheels', 'Strappy heels', 'footwear', 15, (c) => shoes(c, { heel: 14, up: c.g.y.ankle + 14, toe: 3, open: true }) + [-1, 1].map((k) => stroke(`M${f(legAt(c.g, k, c.g.y.ankle).c - 12)} ${f(c.g.y.ankle + 24)}l24 0`, c.trim, 2.4)).join(''));
n('espadrilles', 'Espadrilles', 'footwear', 15, (c) => shoes(c, { up: c.g.y.ankle + 14, toe: 5, sole: 7 }));
n('workboots', 'Work boots', 'footwear', 16, (c) => bootShaft(c, c.g.y.ankle - 34) + shoes(c, { sole: 7, up: c.g.y.ankle - 8, heel: 4 }));

// ---- accessories
const accBand = (c: { g: { cx: number; y: { neck: number } } }, w: number, y: number) => `M${f(c.g.cx - w)} ${f(y)}Q${f(c.g.cx)} ${f(y + 10)} ${f(c.g.cx + w)} ${f(y)}`;
n('choker', 'Choker', 'acc', 47, (c) => stroke(accBand(c, 15, c.g.y.neck - 6), c.main, 5));
n('pearls', 'Pearl necklace', 'acc', 47, (c) => Array.from({ length: 11 }, (_, i) => { const t = i / 10; return `<circle cx="${f(c.g.cx - 20 + t * 40)}" cy="${f(c.g.y.neck + 4 + Math.sin(t * Math.PI) * 16)}" r="3.2" fill="#f8f2f0" stroke="#b0a0a8" stroke-width="1"/>`; }).join(''));
n('pendant', 'Pendant', 'acc', 47, (c) => stroke(`M${f(c.g.cx - 18)} ${f(c.g.y.neck - 2)}L${f(c.g.cx)} ${f(c.g.y.neck + 40)}L${f(c.g.cx + 18)} ${f(c.g.y.neck - 2)}`, c.trim, 1.6) + `<circle cx="${c.g.cx}" cy="${f(c.g.y.neck + 42)}" r="5" fill="${c.main}" stroke="${shade(c.main, 0.6)}"/>`);
n('bowtie', 'Bow tie', 'acc', 46, (c) => fillOf(c, c.main, `M${f(c.g.cx)} ${f(c.g.y.neck + 14)}l-14 -8v16zM${f(c.g.cx)} ${f(c.g.y.neck + 14)}l14 -8v16z`));
n('necktie', 'Long tie', 'acc', 46, (c) => fillOf(c, c.main, `M${f(c.g.cx - 6)} ${f(c.g.y.neck + 16)}L${f(c.g.cx + 6)} ${f(c.g.y.neck + 16)}L${f(c.g.cx + 10)} ${f(c.g.y.waist)}L${f(c.g.cx)} ${f(c.g.y.waist + 12)}L${f(c.g.cx - 10)} ${f(c.g.y.waist)}Z`));
n('beltwide', 'Wide belt', 'acc', 45, (c) => fillOf(c, c.main, `M${f(c.g.cx - c.g.tw(c.g.y.waist) - 4)} ${f(c.g.y.waist - 6)}L${f(c.g.cx + c.g.tw(c.g.y.waist) + 4)} ${f(c.g.y.waist - 6)}L${f(c.g.cx + c.g.tw(c.g.y.waist) + 4)} ${f(c.g.y.waist + 10)}L${f(c.g.cx - c.g.tw(c.g.y.waist) - 4)} ${f(c.g.y.waist + 10)}Z`));
n('shawl', 'Shawl', 'acc', 46, (c) => fillOf(c, c.main, `M${f(c.g.cx - c.g.sh + 4)} ${f(c.g.y.shoulder - 4)}Q${f(c.g.cx)} ${f(c.g.y.neck - 10)} ${f(c.g.cx + c.g.sh - 4)} ${f(c.g.y.shoulder - 4)}L${f(c.g.cx + c.g.sh - 10)} ${f(c.g.y.under)}Q${f(c.g.cx)} ${f(c.g.y.bust + 16)} ${f(c.g.cx - c.g.sh + 10)} ${f(c.g.y.under)}Z`));
n('backpack', 'Backpack straps', 'acc', 48, (c) => [-1, 1].map((k) => stroke(`M${f(c.g.cx + k * 26)} ${f(c.g.y.shoulder - 4)}L${f(c.g.cx + k * 38)} ${f(c.g.y.waist + 10)}`, shade(c.main, 0.2), 8)).join(''));
n('toteslung', 'Crossbody bag', 'acc', 48, (c) => stroke(`M${f(c.g.cx - c.g.sh + 18)} ${f(c.g.y.shoulder)}L${f(c.g.cx + c.g.sh - 30)} ${f(c.g.y.hip)}`, shade(c.main, 0.2), 5) + fillOf(c, c.main, `M${f(c.g.cx + c.g.sh - 50)} ${f(c.g.y.hip - 4)}h40v30h-40z`));
n('cap', 'Baseball cap', 'head', 90, (c) => fillOf(c, c.main, `M${f(c.g.cx - 62)} ${f(c.g.top + 46)}Q${f(c.g.cx)} ${f(c.g.top - 40)} ${f(c.g.cx + 62)} ${f(c.g.top + 46)}Z`) + fillOf(c, c.trim, `M${f(c.g.cx - 62)} ${f(c.g.top + 44)}Q${f(c.g.cx)} ${f(c.g.top + 58)} ${f(c.g.cx + 80)} ${f(c.g.top + 50)}L${f(c.g.cx + 62)} ${f(c.g.top + 40)}Z`), true);
n('beanie', 'Beanie', 'head', 90, (c) => fillOf(c, c.main, `M${f(c.g.cx - 62)} ${f(c.g.top + 50)}Q${f(c.g.cx)} ${f(c.g.top - 50)} ${f(c.g.cx + 62)} ${f(c.g.top + 50)}Z`) + fillOf(c, c.trim, `M${f(c.g.cx - 64)} ${f(c.g.top + 46)}h128v18h-128z`), true);
n('ribbon', 'Hair ribbon', 'head', 91, (c) => stroke(`M${f(c.g.cx - 56)} ${f(c.g.top + c.g.Hh * 0.28)}Q${f(c.g.cx)} ${f(c.g.top - 24)} ${f(c.g.cx + 56)} ${f(c.g.top + c.g.Hh * 0.28)}`, c.main, 7));
n('hairpin', 'Hair pin', 'head', 91, (c) => `<circle cx="${f(c.g.cx + 44)}" cy="${f(c.g.top + 30)}" r="6" fill="${c.main}" stroke="${shade(c.main, 0.6)}" stroke-width="1.6"/>`, true);
n('sunglasses', 'Sunglasses', 'face', 80, (c) => [-1, 1].map((k) => `<rect x="${f(c.g.cx + k * 26 - 22)}" y="${f(c.g.top + c.g.Hh * 0.585 - 14)}" width="44" height="30" rx="10" fill="#1c1a24" opacity=".85" stroke="#111" stroke-width="3"/>`).join('') + stroke(`M${f(c.g.cx - 4)} ${f(c.g.top + c.g.Hh * 0.585 - 2)}h8`, '#111', 3));
n('hoops', 'Hoop earrings', 'face', 80, (c) => [-1, 1].map((k) => `<circle cx="${f(c.g.cx + k * 57)}" cy="${f(c.g.top + c.g.Hh * 0.585 + 26)}" r="8" fill="none" stroke="${c.main}" stroke-width="2.6"/>`).join(''));
n('mask', 'Face mask', 'face', 81, (c) => fillOf(c, c.main, `M${f(c.g.cx - 44)} ${f(c.g.top + c.g.Hh * 0.7)}Q${f(c.g.cx)} ${f(c.g.top + c.g.Hh * 0.62)} ${f(c.g.cx + 44)} ${f(c.g.top + c.g.Hh * 0.7)}Q${f(c.g.cx + 40)} ${f(c.g.top + c.g.Hh * 1.0)} ${f(c.g.cx)} ${f(c.g.top + c.g.Hh * 1.04)}Q${f(c.g.cx - 40)} ${f(c.g.top + c.g.Hh * 1.0)} ${f(c.g.cx - 44)} ${f(c.g.top + c.g.Hh * 0.7)}Z`), true);
for (const gm of GARMENTS) if (!GARMENT_BY_ID.has(gm.id)) GARMENT_BY_ID.set(gm.id, gm);

// Uniform shirt shoulder panels in the trim colour: a dark strip over each shoulder seam, the detail that marks a
// work shirt as a uniform. Drawn inside the shirt so they follow its shoulder line.
function epaulettes(c: Ctx): string {
  if (c.trim.toLowerCase() === c.main.toLowerCase()) return '';
  const g = c.g, y = g.y.shoulder; let out = '';
  for (const s of [-1, 1]) { const x0 = g.cx + s * (g.neckW + 6), x1 = g.cx + s * (g.sh + 2);
    out += `<path d="M${f(x0)} ${f(y - 14)}Q${f((x0 + x1) / 2)} ${f(y - 16)} ${f(x1)} ${f(y - 2)}L${f(x1 - s * 2)} ${f(y + 9)}Q${f((x0 + x1) / 2)} ${f(y - 5)} ${f(x0)} ${f(y - 3)}Z" fill="${c.trim}" stroke="${ink(c.trim, 0.5)}" stroke-width="1.6"/>`; }
  return out;
}
// Cargo pockets: a flap and a patch pocket on the outer thigh of each leg, with stitching.
function cargoPockets(c: Ctx): string {
  const g = c.g; const top = lerp(g.y.crotch, g.y.ankle, 0.0), bot = lerp(g.y.crotch, g.y.ankle, 0.24); let out = '';
  for (const s of [-1, 1]) { const ox = g.cx + s * (g.leg.cx + g.leg.thigh * 0.95), ix = ox - s * 28;
    const body = `M${f(ix)} ${f(top + 6)}L${f(ox)} ${f(top + 4)}L${f(ox - s * 1)} ${f(bot)}L${f(ix + s * 2)} ${f(bot + 2)}Z`;
    out += `<path d="${body}" fill="${light(c.main, 0.07)}" stroke="${ink(c.main, 0.55)}" stroke-width="1.8"/>`;
    out += `<path d="M${f(ix + s * 3)} ${f(bot - 4)}L${f(ox - s * 4)} ${f(bot - 6)}" fill="none" stroke="${shade(c.main, 0.4)}" stroke-width="1" stroke-dasharray="3 2"/>`;
    out += `<path d="M${f(ix - s * 1)} ${f(top - 2)}L${f(ox + s * 1)} ${f(top - 4)}L${f(ox + s * 1)} ${f(top + 10)}L${f(ix - s * 1)} ${f(top + 12)}Z" fill="${c.main}" stroke="${ink(c.main, 0.55)}" stroke-width="1.8"/>`;
    out += `<path d="M${f(ix)} ${f(top + 14)}L${f(ox)} ${f(top + 12)}L${f(ox - s)} ${f(top + 20)}L${f(ix + s)} ${f(top + 22)}Z" fill="${shade(c.main, 0.5)}" opacity=".45"/>`; }
  return out;
}
