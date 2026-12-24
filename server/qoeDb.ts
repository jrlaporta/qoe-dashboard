import { and, asc, desc, eq, gte, like, lte } from "drizzle-orm";
import { qoeImports, qoeScores, type InsertQoeScore, type QoeImport, type QoeScore } from "../drizzle/schema";
import { getDb } from "./db";
import { assertReferenceMonth, type ParsedScore } from "./qoe";

export async function replaceQoeMonth(input: {
  referenceMonth: string;
  sourceFilename: string;
  importedBy: string;
  scores: ParsedScore[];
  rowsProcessed: number;
  daysProcessed: number;
}): Promise<QoeImport> {
  assertReferenceMonth(input.referenceMonth);
  const db = await getDb();
  if (!db) throw new Error("Banco de dados indisponível.");
  await db.delete(qoeScores).where(like(qoeScores.dayKey, `${input.referenceMonth}-%`));
  const [created] = await db.insert(qoeImports).values({
    referenceMonth: input.referenceMonth,
    sourceFilename: input.sourceFilename.slice(0, 255),
    importedBy: input.importedBy,
    rowsProcessed: input.rowsProcessed,
    daysProcessed: input.daysProcessed,
    status: "processed",
  }).returning({ id: qoeImports.id });
  const importId = created?.id ?? 0;
  const values: InsertQoeScore[] = input.scores.map(score => ({ ...score, sourceImportId: importId }));
  for (let start = 0; start < values.length; start += 500) await db.insert(qoeScores).values(values.slice(start, start + 500));
  const saved = await db.select().from(qoeImports).where(eq(qoeImports.id, importId)).limit(1);
  if (!saved[0]) throw new Error("Importação criada, mas não foi localizada.");
  return saved[0];
}

export async function getLatestImport(): Promise<QoeImport | undefined> {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db.select().from(qoeImports).where(eq(qoeImports.status, "processed")).orderBy(desc(qoeImports.importedAt)).limit(1);
  return rows[0];
}
export async function getImports(limit = 12): Promise<QoeImport[]> {
  const db = await getDb();
  return db ? db.select().from(qoeImports).orderBy(desc(qoeImports.importedAt)).limit(limit) : [];
}
export async function getScoresBetween(startDay: string, endDay: string): Promise<QoeScore[]> {
  const db = await getDb();
  return db ? db.select().from(qoeScores).where(and(gte(qoeScores.dayKey, startDay), lte(qoeScores.dayKey, endDay))).orderBy(asc(qoeScores.dayKey), asc(qoeScores.city), asc(qoeScores.port)) : [];
}
export async function getMonthScores(referenceMonth: string): Promise<QoeScore[]> { return getScoresBetween(`${referenceMonth}-01`, `${referenceMonth}-31`); }
