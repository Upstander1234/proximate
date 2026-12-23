// Registers _traitDrawHooks.mjs. Usage:
//   PROXIMATE_TRAIT_GAUSS=-1 node --import ./src/scripts/_traitDrawLoader.mjs src/scripts/verifyX.mjs
// See auditTraitDraw.mjs, which drives it over a list of suites.
import { register } from "node:module";

register("./_traitDrawHooks.mjs", import.meta.url);
