import ReactDOM from "react-dom/client";
import RootApp from "./RootApp.jsx";
import ErrorBoundary from "./components/ErrorBoundary";
import { MeshoptCompression } from "@babylonjs/core/Meshes/Compression/meshoptCompression.js";
import { installGlobalErrorHandlers } from "./crashReporting";
import { publicUrl } from "./publicUrl.js";
import "./index.css";

installGlobalErrorHandlers();
// The built game's models are meshopt-compressed (tools/compressModels.mjs, which also puts this
// decoder in the build). Without this Babylon would fetch the decoder from its own CDN.
MeshoptCompression.Configuration = { decoder: { url: publicUrl("/meshopt_decoder.js") } };

ReactDOM.createRoot(document.getElementById("root")).render(
  <ErrorBoundary><RootApp /></ErrorBoundary>
);
