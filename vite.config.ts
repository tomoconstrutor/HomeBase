import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import legacy from "@vitejs/plugin-legacy";
import path from "path";
import { componentTagger } from "lovable-tagger";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  base: mode === "development" ? "/" : "/HomeBase/",
  build: { cssTarget: "safari10.1" },
  server: {
    host: "::",
    port: 8080,
  },
  plugins: [
    react(),
    legacy({
      targets: ["iOS >= 9.3", "Safari >= 9.1"],
      additionalLegacyPolyfills: [
        "core-js/proposals/global-this",
        "core-js/web/url",
        "whatwg-fetch",
        "abortcontroller-polyfill/dist/polyfill-patch-fetch",
      ],
      additionalModernPolyfills: ["abortcontroller-polyfill/dist/polyfill-patch-fetch"],
    }),
    mode === "development" && componentTagger(),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
