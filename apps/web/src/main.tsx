import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "./desktop-theme.css";
import "./web.css";
import "./desktop-parity.css";
import "./replica-visual.css";
import "./notebook-visual.css";
import "@fontsource-variable/inter";
import App from "./App";

const query = new QueryClient({ defaultOptions: {
  queries: { staleTime: 30_000, gcTime: 5 * 60_000, refetchOnWindowFocus: true,
             retry: (count, e) => count < 2 && !(e instanceof Error && e.name === "ApiError") },
  mutations: { retry: false }
}});
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={query}>
      <App />
    </QueryClientProvider>
  </React.StrictMode>
);
