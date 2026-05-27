import React from "react";
import ReactDOM from "react-dom/client";
import { registerSW } from "virtual:pwa-register";

import App from "./App.jsx";
import "./index.css";

registerSW({
  immediate: true,
  onNeedRefresh() {
    console.log("nuova versione disponibile");
  },
  onOfflineReady() {
    console.log("app pronta offline");
  }
});

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);