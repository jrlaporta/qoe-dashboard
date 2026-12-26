import { describe, expect, it } from "vitest";
import { getStatus, previousWindowAverage, shiftDay, windowAverage, type ScoreFact } from "./qoe";

describe("regras de evolução QOE", () => {
  it("avança e recua datas entre meses", () => {
    expect(shiftDay("2026-01-01", -1)).toBe("2025-12-31");
    expect(shiftDay("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("calcula janela semanal usando dados do mês anterior", () => {
    const rows: ScoreFact[] = [];
    for (let day = 25; day <= 31; day++) rows.push({ dayKey: `2026-12-${day}`, dayOfMonth: day, city: "Cidade A", port: "P-1", score: 70 + day - 25 });
    for (let day = 1; day <= 3; day++) rows.push({ dayKey: `2027-01-0${day}`, dayOfMonth: day, city: "Cidade A", port: "P-1", score: 80 + day });
    expect(windowAverage(rows, "2027-01-03", 7, "Cidade A", "P-1")).toBe(77.7);
    expect(previousWindowAverage(rows, "2027-01-03", 7, "Cidade A", "P-1")).toBe(null);
  });

  it("identifica nova ofensora, recuperação e piora", () => {
    expect(getStatus(75, 82, -4)).toBe("nova ofensora");
    expect(getStatus(82, 75, 4)).toBe("recuperada");
    expect(getStatus(84, 90, -6)).toBe("piorando");
    expect(getStatus(78, 74, 4)).toBe("em recuperação");
  });
});
