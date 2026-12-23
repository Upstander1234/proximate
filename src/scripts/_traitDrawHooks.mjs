// _traitDrawHooks.mjs: a Node ESM load hook that pins every per-patient trait draw to one end of
// its range, so a check can be asked whether its result depends on the body it happened to draw
// rather than on the mechanism it is about.
//
// patient.js draws eight traits per patient (baroreflexGain, fluidKinetics, metabolicRate,
// painSensitivity, vascularReactivity, renalReserve, pulmonaryReserve and the vagal
// susceptibility), each centred so every scenario's calibration is unchanged in expectation. A
// suite that builds patients and pins none of them is measuring the draw as well as the mechanism,
// and five clean runs do not prove otherwise: an extreme body is rare. Running the same suite with
// every trait pinned LOW and then HIGH answers it in two runs instead of hundreds.
//
// It rewrites two literal substrings in patient.js while that module is being loaded for Node, the
// same technique and the same reason as _importMetaEnvHooks.mjs: production source stays as
// written, and nothing but this audit ever loads through here. PROXIMATE_TRAIT_GAUSS is -1 for the
// low end of every range, 0 for the middle and 1 for the high end.
const GAUSS = "const gauss = ((Math.random() + Math.random() + Math.random() + Math.random()) - 2) / 2;";
const VAGAL = "Math.pow(Math.random(), 4)";

export async function load(url, context, nextLoad) {
  const res = await nextLoad(url, context);
  if (!url.endsWith("/physio/patient.js") || typeof res.source !== "string" && !Buffer.isBuffer(res.source)) return res;
  const g = Number(process.env.PROXIMATE_TRAIT_GAUSS ?? 0);
  let src = res.source.toString();
  if (!src.includes(GAUSS)) throw new Error("_traitDrawHooks: patient.js's trait draw has moved; update GAUSS");
  if (!src.includes(VAGAL)) throw new Error("_traitDrawHooks: patient.js's vagal draw has moved; update VAGAL");
  src = src.replace(GAUSS, `const gauss = ${g};`);
  // The vagal susceptibility is a minority phenotype drawn as u^4, so its low end is 0 and its high
  // end is 1: the same two ends, read off the same knob.
  src = src.replace(VAGAL, g > 0 ? "1" : "0");
  return { ...res, source: src };
}
