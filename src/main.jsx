import ReactDOM from "react-dom/client";
import RootApp from "./RootApp.jsx";
import ErrorBoundary from "./components/ErrorBoundary";
import { installGlobalErrorHandlers } from "./crashReporting";
import "./index.css";

installGlobalErrorHandlers();

ReactDOM.createRoot(document.getElementById("root")).render(
  <ErrorBoundary><RootApp /></ErrorBoundary>
);
