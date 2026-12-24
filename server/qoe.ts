import * as XLSX from "xlsx";

export type ParsedScore = {
  dayKey: string;
  dayOfMonth: number;
  city: string;
  port: string;
  score: number;
};

export type ParseResult = {
  scores: ParsedScore[];
  rowsProcessed: number;
  daysProcessed: number;
  warnings: string[];
};

export type ScoreFact = {
  dayKey: string;
  dayOfMonth: number;
  city: string;
  port: string;
  score: number;
};

export type DeltaStatus = "ofensora" | "nova ofensora" | "piorando" | "em recuperação" | "recuperada" | "estável";

const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

export function assertReferenceMonth(referenceMonth: string): void {
  if (!MONTH_RE.test(referenceMonth)) throw new Error("O mês deve estar no formato AAAA-MM.");
}

export function daysInMonth(referenceMonth: string): number {
  assertReferenceMonth(referenceMonth);
  const [year, month] = referenceMonth.split("-").map(Number);
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function dayKey(referenceMonth: string, day: number): string {
  const totalDays = daysInMonth(referenceMonth);
  if (!Number.isInteger(day) || day < 1 || day > totalDays) throw new Error(`Dia inválido para ${referenceMonth}: ${day}.`);
  return `${referenceMonth}-${String(day).padStart(2, "0")}`;
}

export function shiftDay(key: string, offset: number): string {
  const value = new Date(`${key}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + offset);
  return value.toISOString().slice(0, 10);
}

export function parseScore(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string") return null;
  const normalized = value.trim().replace(/%/g, "").replace(",", ".");
  if (!normalized) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseNode(value: unknown): { city: string; port: string } | null {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!raw || /^total$/i.test(raw) || /^nodes\s*-\s*portas$/i.test(raw)) return null;
  const separator = raw.lastIndexOf(" - ");
  if (separator < 1 || separator >= raw.length - 3) return null;
  const city = raw.slice(0, separator).trim();
  const port = raw.slice(separator + 3).trim();
  if (!city || !port) return null;
  return { city, port };
}

export function parseQoeWorkbook(buffer: Buffer, referenceMonth: string): ParseResult {
  assertReferenceMonth(referenceMonth);
  const workbook = XLSX.read(buffer, { type: "buffer", cellDates: false, raw: true });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) throw new Error("A planilha não possui abas.");
  const sheet = workbook.Sheets[sheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: null, raw: true });
  if (matrix.length < 2) throw new Error("A planilha não possui linhas de dados suficientes.");

  const headers = matrix[0] ?? [];
  const numericColumns = headers.flatMap((header, index) => {
    const numeric = parseScore(header);
    if (numeric === null || !Number.isInteger(numeric) || numeric < 1 || numeric > 31) return [];
    return [{ index, day: numeric }];
  });
  if (numericColumns.length === 0) throw new Error("Não encontrei colunas numéricas representando os dias.");

  const maxDay = daysInMonth(referenceMonth);
  const invalidDays = numericColumns.filter(column => column.day > maxDay);
  if (invalidDays.length > 0) throw new Error(`A planilha possui dias que não existem em ${referenceMonth}: ${invalidDays.map(item => item.day).join(", ")}.`);

  const scores: ParsedScore[] = [];
  const warnings: string[] = [];
  let rowsProcessed = 0;
  let skippedRows = 0;
  for (const row of matrix.slice(1)) {
    const node = parseNode(row[0]);
    if (!node) {
      if (row.some(value => value !== null && value !== "")) skippedRows++;
      continue;
    }
    rowsProcessed++;
    for (const column of numericColumns) {
      const score = parseScore(row[column.index]);
      if (score === null) continue;
      scores.push({
        dayKey: dayKey(referenceMonth, column.day),
        dayOfMonth: column.day,
        city: node.city,
        port: node.port,
        score,
      });
    }
  }
  if (skippedRows > 0) warnings.push(`${skippedRows} linha(s) sem cidade/porta foram ignoradas.`);
  if (scores.length === 0) throw new Error("Nenhum valor numérico de QOE foi encontrado para importar.");
  return { scores, rowsProcessed, daysProcessed: numericColumns.length, warnings };
}

export function average(values: number[]): number | null {
  if (!values.length) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function round(value: number | null, digits = 1): number | null {
  if (value === null) return null;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function getStatus(current: number | null, previous: number | null, weeklyDelta: number | null): DeltaStatus {
  if (current === null) return "estável";
  if (current < 80 && previous !== null && previous >= 80) return "nova ofensora";
  if (current < 80 && previous !== null && current < previous) return "ofensora";
  if (current < 80) return weeklyDelta !== null && weeklyDelta > 0 ? "em recuperação" : "ofensora";
  if (previous !== null && previous < 80 && current >= 80) return "recuperada";
  if (previous !== null && current < previous) return "piorando";
  return "estável";
}

export function valuesFor(rows: ScoreFact[], dayKeys: Set<string>, city?: string, port?: string): number[] {
  return rows.filter(row => dayKeys.has(row.dayKey) && (!city || row.city === city) && (!port || row.port === port)).map(row => row.score);
}

export function windowAverage(rows: ScoreFact[], endDay: string, length: number, city?: string, port?: string): number | null {
  const keys = new Set(Array.from({ length }, (_, index) => shiftDay(endDay, -index)));
  const scoped = rows.filter(row => keys.has(row.dayKey) && (!city || row.city === city) && (!port || row.port === port));
  if (new Set(scoped.map(row => row.dayKey)).size < length) return null;
  return round(average(scoped.map(row => row.score)));
}

export function previousWindowAverage(rows: ScoreFact[], endDay: string, length: number, city?: string, port?: string): number | null {
  const keys = new Set(Array.from({ length }, (_, index) => shiftDay(endDay, -(length + index))));
  const scoped = rows.filter(row => keys.has(row.dayKey) && (!city || row.city === city) && (!port || row.port === port));
  if (new Set(scoped.map(row => row.dayKey)).size < length) return null;
  return round(average(scoped.map(row => row.score)));
}
