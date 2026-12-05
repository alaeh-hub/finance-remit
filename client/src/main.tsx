import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import MobileUpload from "./MobileUpload";
import "./styles.css";

// Tiny router: /m/upload/<token> is the phone page, everything else is the office app.
const m = window.location.pathname.match(/^\/m\/upload\/([a-f0-9]+)/);

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>{m ? <MobileUpload token={m[1]} /> : <App />}</React.StrictMode>
);
