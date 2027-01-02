// meshopt.js: point Babylon's meshopt decoder at the copy tools/compressModels.mjs puts in the
// build. The models are meshopt-compressed, so this must run before any .glb is loaded. It is a
// separate module imported only by the lazy 3D entry points, never by main.jsx: the production
// build groups every @babylonjs module into one chunk, and importing one Babylon file from the
// entry chunk pulled that whole 8 MB chunk into the first page load (iOS Safari killed the tab).
import { MeshoptCompression } from "@babylonjs/core/Meshes/Compression/meshoptCompression.js";
import { publicUrl } from "../publicUrl.js";

MeshoptCompression.Configuration = { decoder: { url: publicUrl("/meshopt_decoder.js") } };
