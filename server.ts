import express from "express";
import { createServer as createViteServer } from "vite";
import { createServer as createHttpServer } from "http";
import path from "path";
import { mountBuilder } from "./builder/builderServer";

/**
 * Atlas dev/prod server (mirrors Persona's server.ts).
 *
 * The Atlas Builder is the DEFAULT view: "/" is rewritten to builder.html,
 * and the app itself lives at "/app" (index.html) so the builder's live
 * preview can iframe it.
 */
async function startServer() {
  const app = express();
  const PORT = 5173;
  const HOST = "127.0.0.1";

  app.use(express.json({ limit: "10mb" }));

  // Builder = default view; the app = /app.
  app.use((req, _res, next) => {
    if (req.path === "/" || req.path === "/builder" || req.path === "/builder/") {
      req.url = "/builder.html";
    } else if (req.path === "/app" || req.path === "/app/") {
      req.url = "/index.html";
    }
    next();
  });

  mountBuilder(app);

  // Create the HTTP server explicitly so Vite's HMR WebSocket can attach to
  // this app's own port (5173). Otherwise Vite's middleware-mode falls back to
  // a standalone HMR WebSocket on the shared default port 24678, which
  // collides with other Vite dev servers (e.g. Persona / MiniSmith) and makes
  // browser pages reload endlessly.
  const httpServer = createHttpServer(app);

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: { server: httpServer },
        watch: {
          usePolling: true,
          interval: 1000,
        },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("/*splat", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  httpServer.listen(PORT, HOST, () => {
    console.log(`Atlas running on http://localhost:${PORT} — builder at /, app at /app`);
  });
}

startServer();
