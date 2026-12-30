// The domains of the shared incident state. A new system adds its file and its line here.
import { roads } from "./roads.js";
import { units } from "./units.js";
import { casualties } from "./casualties.js";
import { fires } from "./fires.js";
import { people } from "./people.js";
import { dispatch } from "./dispatch.js";
import { mci } from "./mci.js";

export const DOMAINS = [roads, units, casualties, fires, people, dispatch, mci];
