import { z } from "zod";
import { protectedProcedure, router } from "./_core/trpc";
import { getImports, getLatestImport, getScoresBetween } from "./qoeDb";
import { average, getStatus, round, shiftDay, windowAverage, previousWindowAverage, assertReferenceMonth, type ScoreFact } from "./qoe";

function asFacts(rows: Awaited<ReturnType<typeof getScoresBetween>>): ScoreFact[] {
  return rows.map(row => ({ dayKey: row.dayKey, dayOfMonth: row.dayOfMonth, city: row.city, port: row.port, score: row.score }));
}

function groupAverage(rows: ScoreFact[], predicate: (row: ScoreFact) => boolean): number | null {
  return round(average(rows.filter(predicate).map(row => row.score)));
}

function percent(part: number, total: number): number {
  return total ? round((part / total) * 100) ?? 0 : 0;
}

function uniqueKeys(rows: ScoreFact[]): Set<string> {
  return new Set(rows.map(row => `${row.city}::${row.port}`));
}

function summarizePorts(rows: ScoreFact[], currentDay: string, city?: string) {
  const scoped = rows.filter(row => row.dayKey === currentDay && (!city || row.city === city));
  const keys = Array.from(uniqueKeys(scoped));
  const details = keys.map(key => {
    const [rowCity, port] = key.split("::");
    const current = scoped.find(row => row.city === rowCity && row.port === port)?.score ?? null;
    const previousDay = shiftDay(currentDay, -1);
    const previous = rows.find(row => row.dayKey === previousDay && row.city === rowCity && row.port === port)?.score ?? null;
    const weeklyAverage = windowAverage(rows, currentDay, 7, rowCity, port);
    const previousWeeklyAverage = previousWindowAverage(rows, currentDay, 7, rowCity, port);
    const dailyDelta = current !== null && previous !== null ? round(current - previous) : null;
    const weeklyDelta = weeklyAverage !== null && previousWeeklyAverage !== null ? round(weeklyAverage - previousWeeklyAverage) : null;
    return {
      city: rowCity,
      port,
      currentScore: round(current),
      previousScore: round(previous),
      dailyDelta,
      weeklyAverage,
      previousWeeklyAverage,
      weeklyDelta,
      status: getStatus(current, previous, weeklyDelta),
    };
  });
  return details.sort((a, b) => {
    const aOffender = a.currentScore !== null && a.currentScore < 80 ? 0 : 1;
    const bOffender = b.currentScore !== null && b.currentScore < 80 ? 0 : 1;
    if (aOffender !== bOffender) return aOffender - bOffender;
    return (a.dailyDelta ?? 0) - (b.dailyDelta ?? 0);
  });
}

export const qoeRouter = router({
  dashboard: protectedProcedure
    .input(z.object({ referenceMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional() }).optional())
    .query(async ({ input }) => {
      const latestImport = await getLatestImport();
      const referenceMonth = input?.referenceMonth ?? latestImport?.referenceMonth ?? null;
      if (!referenceMonth) return null;
      assertReferenceMonth(referenceMonth);

      const monthRows = asFacts(await getScoresBetween(`${referenceMonth}-01`, `${referenceMonth}-31`));
      if (!monthRows.length) return { referenceMonth, latestDay: null, latestImport, daily: [], citySummaries: [], topPorts: [], availableDays: [], kpis: null, imports: await getImports() };
      const latestDay = monthRows.reduce((latest, row) => row.dayKey > latest ? row.dayKey : latest, monthRows[0].dayKey);
      const historyRows = asFacts(await getScoresBetween(shiftDay(latestDay, -13), latestDay));
      const latestRows = monthRows.filter(row => row.dayKey === latestDay);
      const previousDay = shiftDay(latestDay, -1);
      const previousRows = historyRows.filter(row => row.dayKey === previousDay);
      const currentTotal = latestRows.length;
      const currentOffenders = latestRows.filter(row => row.score < 80).length;
      const currentAverage = round(average(latestRows.map(row => row.score)));
      const previousAverage = round(average(previousRows.map(row => row.score)));
      const currentWeeklyAverage = windowAverage(historyRows, latestDay, 7);
      const previousWeeklyAverage = previousWindowAverage(historyRows, latestDay, 7);

      const dayKeys = Array.from(new Set(monthRows.map(row => row.dayKey))).sort();
      const daily = dayKeys.map(dayKey => {
        const rows = monthRows.filter(row => row.dayKey === dayKey);
        const offenders = rows.filter(row => row.score < 80).length;
        return {
          dayKey,
          day: Number(dayKey.slice(-2)),
          average: round(average(rows.map(row => row.score))),
          offenders,
          totalPorts: rows.length,
          offenderRate: percent(offenders, rows.length),
        };
      });

      const cities = Array.from(new Set(latestRows.map(row => row.city))).sort();
      const citySummaries = cities.map(city => {
        const currentRows = latestRows.filter(row => row.city === city);
        const previousCityRows = previousRows.filter(row => row.city === city);
        const offenders = currentRows.filter(row => row.score < 80).length;
        const current = round(average(currentRows.map(row => row.score)));
        const previous = round(average(previousCityRows.map(row => row.score)));
        const weeklyAverage = windowAverage(historyRows, latestDay, 7, city);
        const previousWeekly = previousWindowAverage(historyRows, latestDay, 7, city);
        return {
          city,
          average: current,
          previousAverage: previous,
          dailyDelta: current !== null && previous !== null ? round(current - previous) : null,
          weeklyAverage,
          previousWeeklyAverage: previousWeekly,
          weeklyDelta: weeklyAverage !== null && previousWeekly !== null ? round(weeklyAverage - previousWeekly) : null,
          totalPorts: currentRows.length,
          offenders,
          offenderRate: percent(offenders, currentRows.length),
        };
      }).sort((a, b) => (a.dailyDelta ?? 0) - (b.dailyDelta ?? 0));

      const topPorts = summarizePorts(historyRows, latestDay).slice(0, 30);
      return {
        referenceMonth,
        latestDay,
        latestImport,
        daily,
        citySummaries,
        topPorts,
        availableDays: dayKeys,
        kpis: {
          average: currentAverage,
          previousAverage,
          dailyDelta: currentAverage !== null && previousAverage !== null ? round(currentAverage - previousAverage) : null,
          weeklyAverage: currentWeeklyAverage,
          previousWeeklyAverage,
          weeklyDelta: currentWeeklyAverage !== null && previousWeeklyAverage !== null ? round(currentWeeklyAverage - previousWeeklyAverage) : null,
          totalPorts: currentTotal,
          offenders: currentOffenders,
          offenderRate: percent(currentOffenders, currentTotal),
        },
        imports: await getImports(),
      };
    }),

  details: protectedProcedure
    .input(z.object({ dayKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), city: z.string().optional().nullable() }))
    .query(async ({ input }) => {
      const rows = asFacts(await getScoresBetween(shiftDay(input.dayKey, -13), input.dayKey));
      const details = summarizePorts(rows, input.dayKey, input.city ?? undefined);
      const visible = input.city ? details : details.slice(0, 300);
      return {
        dayKey: input.dayKey,
        city: input.city ?? null,
        items: visible,
        total: details.length,
        truncated: !input.city && details.length > visible.length,
      };
    }),

  imports: protectedProcedure.query(() => getImports()),
});
