/* Which curved-arrow mechanism (content/mech.js keys) belongs on a flashcard. Used by lecture.js (window.cardMech) and tools.
   A card can override with  mech: "key"  or  mech: ["key", ...]  or  mech: []  (none).
   Rules run on the card's front + back text (tags stripped) plus its picture reagents. First match wins per rule; max 2 mechanisms. */
(function () {
  const R = [
    // [key, must match, must NOT match]
    ["nasae", /Meisenheimer|addition[-–]elimination/i],
    ["benzyne", /benzyne|elimination[-–]addition/i],
    ["azo", /\bazo\b|diazo coupling|coupling.*diazonium|diazonium.*coupl/i],
    ["fcacyl", /acylation|acylium|COCl|acyl chloride/i],
    ["fcalk", /Friedel[-–]Crafts|alkylation/i, /acyl/i],
    ["easno2", /nitration|nitronium|NO₂⁺|HNO₃/i, /reduc|H₂, ?P[td]|Sn|Fe, ?HCl/i],
    ["eassul", /sulfonation|SO₃|desulfon/i],
    ["easbr", /FeBr₃|FeCl₃|FeX₃|arenium|sigma complex|halogenation of benzene|bromination of benzene/i],
    ["benzbr", /benzylic (bromination|radical)|NBS/i],
    ["benzdeprot", /benzylic (anion|carbanion|deproton)/i],
    ["wk", /Wolff/i],
    ["wittig", /Wittig|\bylide|oxaphosphetane|betaine/i],
    ["enamine", /enamine/i],
    ["imine", /imine|carbinolamine|iminium/i, /enamine/i],
    ["acetal", /acetal|oxocarbenium/i],
    ["cohyd", /gem-diol|hydrate\b|hydration of (a |the )?(C=O|carbonyl|aldehyde|ketone)/i, /PCC|oxidi|CrO₃|Cr₂O₇/i],
    ["grignard", /Grignard|MgBr|RMgX|organolithium/i, /Grignard-like|benzylic carbanion/i],
    ["hydride", /NaBH₄|LiAlH₄|\bLAH\b|hydride reduc/i],
    ["hgso4", /HgSO₄|Hg²⁺|mercur/i],
    ["dihalide", /dihalide.{0,80}(NaNH₂|alkyne)|(NaNH₂|alkyne).{0,80}dihalide|dibromide.*NaNH₂|NaNH₂.*dibrom|2 ?(eq\.? )?NaNH₂|two E2/i],
    ["alkdeprot", /terminal alkyne.*(NaNH₂|deproton|BuLi)|(NaNH₂|deproton).*terminal alkyne/i],
    ["acetylide", /acetylide|alkynide|alkynyl anion/i],
    ["tautbase", /tautomer.*base|base.*tautomer|enol.*aldehyde.*base/i],
    ["tautacid", /tautomer|keto[- ]enol/i],
    ["hydroboration", /BH₃|hydroboration|borane|R₂BH|9-BBN/i],
    ["radical", /ROOR|peroxide|radical chain|initiation|propagation|termination/i, /benzylic|no peroxide|without peroxide|no ROOR|without ROOR/i],
    ["halohydrin", /halohydrin|bromohydrin|chlorohydrin|halo-?ether|(Br₂|Cl₂|X₂).{0,25}(H₂O|CH₃OH|EtOH|ROH|water|alcohol solvent)/i, /diazonium|benzene|aromatic|FeBr|FeCl|EAS/i],
    ["br2", /bromonium|halonium|chloronium|(Br₂|Cl₂|X₂).{0,25}(CCl₄|CH₂Cl₂)|vicinal di(bromide|halide)|anti addition of Br|Halogenation \(aprotic\)/i, /NaNH₂|alkyne/i],
    ["hydrogenation", /catalytic hydrogenation|H₂, ?(Pt|Pd|Ni)|Lindlar/i, /nitro|NO₂|aryl ketone|C=O → CH₂/i],
    ["shift", /hydride shift|methyl shift|1,2-H|1,2-shift|rearrang/i, /PBr₃|SOCl₂|hydrogenation|hydroboration|bromonium|halonium|SN2|E2|no rearrang|not rearrang|never rearrang|without rearrang/i],
    ["acidhyd", /acid-catalyzed hydration|(H₂O|H₃O⁺).{0,30}(H₂SO₄|acid).{0,40}alkene|alkene.{0,40}(H₃O⁺|H₂O, ?H₂SO₄)/i, /C=O|carbonyl|aldehyde|ketone|alkyne|alcohol \+|-ol \+|dehydrat|heat|Δ/i],
    ["hx", /\bH(Br|Cl|I|X)\b.{0,40}(alkene|C=C|Markovnikov)|(alkene|C=C).{0,40}\bH(Br|Cl|I|X)\b|hydrohalogenation/i, /(?<!no |without )(ROOR|peroxide)|alkyne|epoxide|ether/i],
    ["epoxacid", /(epoxide|oxirane).{0,80}(acid|H⁺|H₂SO₄|H₃O⁺|more substituted)|(acid|H⁺|H₂SO₄).{0,40}(epoxide|oxirane)/i, /Nu⁻|⁻OH|NaO|basic|strong nucleophile|Grignard|MgBr|less (substituted|hindered)/i],
    ["epoxbase", /epoxide|oxirane/i],
    ["socl2", /SOCl₂/i],
    ["pbr3", /PBr₃/i],
    ["e1", /\bE1\b|dehydration/i],
    ["e2", /\bE2\b|anti-?periplanar|Zaitsev|Hofmann/i],
    ["sn1", /\bSN1\b|solvolysis/i],
    ["sn2", /\bSN2\b|back-?side attack|Williamson/i],
  ];
  const txt = c => [c.f, c.b, ...[c.fr, c.br].flat().filter(Boolean).map(p => [p.c, p.b].join(" "))].join(" ").replace(/<[^>]+>/g, " ");
  window.cardMech = function (c) {
    if (c.mech !== undefined) return [].concat(c.mech);
    const t = txt(c), out = [];
    for (const [k, yes, no] of R) { if (out.length >= 2) break; if (yes.test(t) && !(no && no.test(t))) {
      if (k === "epoxbase" && out.includes("epoxacid")) continue; if (k === "tautacid" && out.includes("tautbase")) continue; out.push(k); } }
    return out;
  };
})();
