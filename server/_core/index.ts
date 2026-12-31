import "dotenv/config";
import express from "express";
import { createServer } from "http";
import net from "net";
import path from "path";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerGoogleAuthRoutes } from "./google-auth";
import { registerOAuthRoutes } from "./oauth";
import { registerStorageProxy } from "./storageProxy";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { handleAttendanceReminderRequest } from "./attendance-reminder";

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.listen(port, () => {
      server.close(() => resolve(true));
    });
    server.on("error", () => resolve(false));
  });
}

async function findAvailablePort(startPort: number = 3000): Promise<number> {
  for (let port = startPort; port < startPort + 20; port++) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`No available port found starting from ${startPort}`);
}

async function startServer() {
  console.log("[api] initializing Express application.");
  const app = express();
  const server = createServer(app);

  // Only allow the published school app and explicitly configured trusted origins.
  // Reflecting arbitrary Origin headers together with credentials would expose
  // cookie-authenticated mutations to cross-site requests.
  const configuredCorsOrigins = new Set(
    (process.env.CORS_ALLOWED_ORIGINS ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
  );
  const isAllowedCorsOrigin = (origin: string) => {
    try {
      const parsed = new URL(origin);
      if (parsed.origin !== origin) return false;
      if (origin === "https://school-app-2026.onrender.com") return true;
      if (configuredCorsOrigins.has(origin)) return true;
      if (
        process.env.NODE_ENV !== "production" &&
        (parsed.hostname === "localhost" ||
          parsed.hostname === "127.0.0.1" ||
          parsed.hostname === "::1")
      ) return true;
      return false;
    } catch {
      return false;
    }
  };

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && !isAllowedCorsOrigin(origin)) {
      if (req.method === "OPTIONS") {
        res.sendStatus(403);
        return;
      }
      res.status(403).json({ error: "Origin not allowed" });
      return;
    }

    if (origin) {
      res.header("Vary", "Origin");
      res.header("Access-Control-Allow-Origin", origin);
      res.header("Access-Control-Allow-Credentials", "true");
    }
    res.header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    res.header(
      "Access-Control-Allow-Headers",
      "Origin, X-Requested-With, Content-Type, Accept, Authorization, X-School-Workspace",
    );

    if (req.method === "OPTIONS") {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));

  registerGoogleAuthRoutes(app);
  registerStorageProxy(app);
  registerOAuthRoutes(app);
  console.log("[api] authentication and API routes registered.");

  app.post("/api/cron/attendance-reminder", (req, res) => {
    void handleAttendanceReminderRequest(req, res);
  });

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, timestamp: Date.now() });
  });

  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    }),
  );

  // The production server also hosts the exported Expo web app. This keeps
  // the public school domain usable from laptops and phones instead of
  // exposing an API-only Express root that returns "Cannot GET /".
  const webDistPath = path.join(process.cwd(), "web-dist");
  app.use(express.static(webDistPath));
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api/")) {
      next();
      return;
    }
    res.sendFile(path.join(webDistPath, "index.html"));
  });

  const configuredPort = Number.parseInt(process.env.PORT ?? "", 10);
  const port = Number.isInteger(configuredPort) && configuredPort > 0
    ? configuredPort
    : await findAvailablePort(3000);

  // Bind explicitly to all IPv4 interfaces so Render's external port scanner
  // can reach the process. On Render, always use the exact injected PORT.
  server.on("error", (error) => {
    console.error(`[api] failed to bind on 0.0.0.0:${port}`, error);
  });
  console.log(`[api] starting HTTP listener on 0.0.0.0:${port}`);
  server.listen(port, "0.0.0.0", () => {
    console.log(`[api] server listening on 0.0.0.0:${port}`);
  });
}

startServer().catch(console.error);
