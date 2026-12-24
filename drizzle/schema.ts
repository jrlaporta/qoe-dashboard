import { doublePrecision, index, integer, pgTable, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: integer("id").generatedAlwaysAsIdentity().primaryKey(),
  openId: varchar("openId", { length: 128 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  teamRole: varchar("teamRole", { length: 64 }),
  role: varchar("role", { length: 20 }).notNull().default("user"),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn", { withTimezone: true }).defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

export const qoeImports = pgTable("qoe_imports", {
  id: integer("id").generatedAlwaysAsIdentity().primaryKey(),
  referenceMonth: varchar("referenceMonth", { length: 7 }).notNull(),
  sourceFilename: varchar("sourceFilename", { length: 255 }).notNull(),
  importedBy: varchar("importedBy", { length: 128 }),
  rowsProcessed: integer("rowsProcessed").notNull().default(0),
  daysProcessed: integer("daysProcessed").notNull().default(0),
  status: varchar("status", { length: 20 }).notNull().default("processed"),
  errorMessage: text("errorMessage"),
  importedAt: timestamp("importedAt", { withTimezone: true }).defaultNow().notNull(),
}, table => ({
  monthImportedIdx: index("qoe_imports_month_imported_idx").on(table.referenceMonth, table.importedAt),
}));

export type QoeImport = typeof qoeImports.$inferSelect;
export type InsertQoeImport = typeof qoeImports.$inferInsert;

export const qoeScores = pgTable("qoe_scores", {
  id: integer("id").generatedAlwaysAsIdentity().primaryKey(),
  dayKey: varchar("dayKey", { length: 10 }).notNull(),
  dayOfMonth: integer("dayOfMonth").notNull(),
  city: varchar("city", { length: 140 }).notNull(),
  port: varchar("port", { length: 140 }).notNull(),
  score: doublePrecision("score").notNull(),
  sourceImportId: integer("sourceImportId"),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
}, table => ({
  dayCityPortUnique: uniqueIndex("qoe_scores_day_city_port_unique").on(table.dayKey, table.city, table.port),
  dayIdx: index("qoe_scores_day_idx").on(table.dayKey),
  cityIdx: index("qoe_scores_city_idx").on(table.city),
}));

export type QoeScore = typeof qoeScores.$inferSelect;
export type InsertQoeScore = typeof qoeScores.$inferInsert;
