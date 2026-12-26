import "dotenv/config";
import express from "express";
import { createServer } from "http";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { publicPlatformScript } from "./publicConfig";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { registerQoeImportRoute } from "../qoeImport";
import { registerPortableAuthRoutes } from "../portableAuth";
import { isPostgresUrl, postgresSsl } from "../db";
import { Pool } from "pg";

async function ensureSchema() {
  if (!process.env.DATABASE_URL || !isPostgresUrl(process.env.DATABASE_URL)) {
    console.warn("[Database] External PostgreSQL is not configured; skipping external schema initialization.");
    return;
  }
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: postgresSsl(process.env.DATABASE_URL) });
  await pool.query(`
    CREATE TABLE IF NOT EXISTS qoe_imports (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, "referenceMonth" varchar(7) NOT NULL, "sourceFilename" varchar(255) NOT NULL, "importedBy" varchar(128), "rowsProcessed" integer NOT NULL DEFAULT 0, "daysProcessed" integer NOT NULL DEFAULT 0, status varchar(20) NOT NULL DEFAULT 'processed', "errorMessage" text, "importedAt" timestamptz NOT NULL DEFAULT now());
    CREATE TABLE IF NOT EXISTS qoe_scores (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, "dayKey" varchar(10) NOT NULL, "dayOfMonth" integer NOT NULL, city varchar(140) NOT NULL, port varchar(140) NOT NULL, score double precision NOT NULL, "sourceImportId" integer, "createdAt" timestamptz NOT NULL DEFAULT now());
    CREATE UNIQUE INDEX IF NOT EXISTS qoe_scores_day_city_port_unique ON qoe_scores ("dayKey", city, port);
    CREATE INDEX IF NOT EXISTS qoe_scores_day_idx ON qoe_scores ("dayKey");
    CREATE INDEX IF NOT EXISTS qoe_scores_city_idx ON qoe_scores (city);
    CREATE INDEX IF NOT EXISTS qoe_imports_month_imported_idx ON qoe_imports ("referenceMonth", "importedAt");
  `);
  await pool.end();
}

async function startServer() {
  await ensureSchema();
  const app = express();
  const server = createServer(app);
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.get("/manus-routes.json", (_req, res) => res.json({ routes: [{ path: "/", title: "Evolução QOE" }] }));
  app.get("/api/platform/config.js", (_req, res) => res.set("Cache-Control", "no-store").type("application/javascript").send(publicPlatformScript()));
  registerPortableAuthRoutes(app);
  registerQoeImportRoute(app);
  app.use("/api/trpc", createExpressMiddleware({ router: appRouter, createContext }));
  if (process.env.NODE_ENV === "development") await setupVite(app, server); else serveStatic(app);
  const port = Number(process.env.PORT || "3000");
  server.listen(port, "0.0.0.0", () => console.log(`Server listening on port ${port}`));
}
startServer().catch(error => { console.error(error); process.exit(1); });
