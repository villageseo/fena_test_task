import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App";
import { CustomerProvider } from "./customer";
import { AppToaster } from "./components/ui/toast";
import "./styles.css";

const root = document.getElementById("root");
if (!root) throw new Error("Root element is missing");

createRoot(root).render(
  <StrictMode>
    <BrowserRouter>
      <AppToaster>
        <CustomerProvider>
          <App />
        </CustomerProvider>
      </AppToaster>
    </BrowserRouter>
  </StrictMode>,
);
