import { and, eq, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { InsertUser, users } from "../drizzle/schema";
import { ENV } from "./_core/env";

const IDLE_TIMEOUT_MS = 240_000;

export function isPostgresUrl(uri: string) {
  return /^postgres(?:ql)?:\/\//i.test(uri);
}

export function postgresSsl(uri: string) {
  return /localhost|127\.0\.0\.1/i.test(uri) ? undefined : { rejectUnauthorized: false };
}

function createDb(uri: string) {
  const pool = new Pool({
    connectionString: uri,
    max: 10,
    idleTimeoutMillis: IDLE_TIMEOUT_MS,
    ssl: postgresSsl(uri),
  });
  return drizzle(pool);
}

let _db: ReturnType<typeof createDb> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL && isPostgresUrl(process.env.DATABASE_URL)) _db = createDb(process.env.DATABASE_URL);
  return _db;
}

function isDuplicateEntryError(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current && typeof current === "object"; depth++) {
    const candidate = current as { code?: unknown; cause?: unknown };
    if (candidate.code === "23505") return true;
    current = candidate.cause;
  }
  return false;
}

function safeDbErrorCode(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" ? code : "UNKNOWN";
}

function buildUserWrite(user: InsertUser): { values: InsertUser; updateSet: Record<string, unknown> } {
  if (!user.openId) throw new Error("User openId is required for upsert");
  const values: InsertUser = { openId: user.openId };
  const updateSet: Record<string, unknown> = {};
  for (const field of ["name", "email", "loginMethod", "teamRole"] as const) {
    if (user[field] !== undefined) {
      values[field] = user[field] ?? null;
      updateSet[field] = user[field] ?? null;
    }
  }
  if (user.lastSignedIn !== undefined) {
    values.lastSignedIn = user.lastSignedIn;
    updateSet.lastSignedIn = user.lastSignedIn;
  }
  if (user.role !== undefined) {
    values.role = user.role;
    updateSet.role = user.role;
  } else if (user.openId === ENV.ownerOpenId) {
    values.role = "admin";
    updateSet.role = "admin";
  }
  values.lastSignedIn ??= new Date();
  updateSet.lastSignedIn ??= new Date();
  return { values, updateSet };
}

export async function upsertUser(user: InsertUser): Promise<void> {
  const { values, updateSet } = buildUserWrite(user);
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  try {
    await db.insert(users).values(values).onConflictDoUpdate({ target: users.openId, set: updateSet });
  } catch (error) {
    console.error(`[Database] Failed to upsert user (${safeDbErrorCode(error)})`);
    throw error;
  }
}

export async function createUserIfAbsent(user: InsertUser): Promise<{ inserted: boolean }> {
  const { values } = buildUserWrite(user);
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  try {
    await db.insert(users).values(values);
    return { inserted: true };
  } catch (error) {
    if (isDuplicateEntryError(error)) return { inserted: false };
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result[0];
}

export async function updateUserTeamRole(openId: string, expectedRole: string | null, teamRole: string | null, lastSignedIn: Date) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const result = await db.update(users).set({ teamRole, lastSignedIn }).where(and(
    eq(users.openId, openId),
    expectedRole === null ? isNull(users.teamRole) : eq(users.teamRole, expectedRole),
  ));
  return { updated: (result as { rowCount?: number }).rowCount === 1 };
}
