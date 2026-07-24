import { fileURLToPath, URL } from "node:url";

import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  // Env lives at the repository root so one file configures both apps.
  const rootEnvDir = fileURLToPath(new URL("../..", import.meta.url));
  const env = loadEnv(mode, rootEnvDir, "");
  const serverPort = env.PORT || "8787";

  return {
    plugins: [react()],
    envDir: rootEnvDir,
    resolve: {
      alias: {
        "~": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
    server: {
      port: 5173,
      // Plain HTTP is proxied so the daily leaderboard stays same-origin.
      //
      // The multiplayer socket deliberately is NOT proxied. Vite's WebSocket
      // proxy hangs up on the forwarded upgrade ("ws proxy error: socket hang
      // up") whichever target protocol it is given, which silently takes
      // multiplayer offline. The client connects straight to the game server
      // in development instead; see `socketUrl` in features/multiplayer.
      proxy: {
        "/api": { target: `http://localhost:${serverPort}`, changeOrigin: true },
      },
    },
    build: {
      target: "es2022",
      cssMinify: "lightningcss",
      rollupOptions: {
        output: {
          // Three and the map projection code are large and only needed once a
          // game actually starts, so they get their own cacheable chunks.
          manualChunks: {
            three: ["three"],
            geo: ["d3-geo", "topojson-client"],
          },
        },
      },
    },
  };
});
