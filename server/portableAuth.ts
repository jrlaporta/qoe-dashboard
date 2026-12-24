import type { Express, Request, Response } from "express";
import { SignJWT, jwtVerify } from "jose";

const COOKIE = "qoe_session";
const maxAge = 60 * 60 * 24 * 30;
type SessionUser = { id: string; name: string; email: string; role: "admin" | "user" };
const parseCookies = (value: string) => Object.fromEntries(value.split(";").map(part => { const index = part.indexOf("="); return index < 0 ? [part.trim(), ""] : [part.slice(0, index).trim(), decodeURIComponent(part.slice(index + 1).trim())]; }));
const sessionCookie = (value: string, age: number) => `${COOKIE}=${encodeURIComponent(value)}; Max-Age=${age}; Path=/; HttpOnly; SameSite=Lax${process.env.NODE_ENV === "production" ? "; Secure" : ""}`;

function secret() {
  const value = process.env.SESSION_SECRET || "local-development-secret-change-me";
  return new TextEncoder().encode(value);
}

function configuredUser(): SessionUser {
  const username = process.env.QOE_USERNAME || "admin";
  return { id: username, name: username, email: `${username}@qoe.local`, role: "admin" };
}

export async function createSession(res: Response, user = configuredUser()) {
  const token = await new SignJWT(user).setProtectedHeader({ alg: "HS256" }).setSubject(user.id).setIssuedAt().setExpirationTime(`${maxAge}s`).sign(secret());
  res.setHeader("Set-Cookie", sessionCookie(token, maxAge));
  return user;
}

export function clearSession(res: Response) {
  res.setHeader("Set-Cookie", sessionCookie("", 0));
}

export async function authenticatePortableRequest(req: Request): Promise<SessionUser | null> {
  const token = parseCookies(req.headers.cookie || "")[COOKIE];
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    if (payload.sub !== configuredUser().id) return null;
    return { id: String(payload.sub), name: String(payload.name || payload.sub), email: String(payload.email || ""), role: payload.role === "admin" ? "admin" : "user" };
  } catch {
    return null;
  }
}

export function registerPortableAuthRoutes(app: Express) {
  app.post("/api/auth/login", async (req: Request, res: Response) => {
    const username = String(req.body?.username || "");
    const password = String(req.body?.password || "");
    if (username !== (process.env.QOE_USERNAME || "admin") || password !== (process.env.QOE_PASSWORD || "change-me")) {
      res.status(401).json({ error: "Usuário ou senha inválidos." });
      return;
    }
    res.json({ user: await createSession(res) });
  });

  app.get("/api/auth/me", async (req, res) => {
    const user = await authenticatePortableRequest(req);
    if (!user) { res.status(401).json({ error: "Não autenticado." }); return; }
    res.json({ user });
  });

  app.post("/api/auth/logout", (_req, res) => { clearSession(res); res.json({ ok: true }); });
}

export type { SessionUser };
