import { createRoot } from "react-dom/client";
import { App } from "./app/App.jsx";
import "./theme.css";
import "./workspace.css";

createRoot(document.querySelector("#app")).render(<App />);
