import { describe, it, expect, vi } from "vitest";
import { getRateForDate, type FxStore } from "./fxRates";
import type { FxDay } from "../app/types/fx";

const day = (date: string, eur: number): FxDay => ({
  date,
  source: "BNR",
  rates: { EUR: eur, USD: 4.9 },
});
const xmlFor = (days: FxDay[]) =>
  `<DataSet><Body>${days
    .map(
      (d) =>
        `<Cube date="${d.date}">${Object.entries(d.rates)
          .map(([c, r]) => `<Rate currency="${c}">${r.toFixed(4)}</Rate>`)
          .join("")}</Cube>`,
    )
    .join("")}</Body></DataSet>`;

function memoryStore() {
  const days = new Map<string, FxDay>();
  const years = new Map<number, string>();
  const store: FxStore = {
    getDay: async (d) => days.get(d) ?? null,
    latestOnOrBefore: async (d) =>
      [...days.values()]
        .filter((x) => x.date <= d)
        .sort((a, b) => b.date.localeCompare(a.date))[0] ?? null,
    saveDays: async (list) => {
      list.forEach((x) => days.set(x.date, x));
    },
    getYearFetchedAt: async (y) => years.get(y) ?? null,
    setYearFetchedAt: async (y, iso) => {
      years.set(y, iso);
    },
  };
  return { store, days, years };
}

// Friday 12th, Monday 15th. Weekend 13-14 has no rate.
const BNR_2026 = [
  day("2026-12-11", 5.3),
  day("2026-12-12", 5.31),
  day("2026-12-15", 5.3452),
];
const NOW = new Date("2026-12-15T15:00:00Z");

describe("getRateForDate", () => {
  it("RON is always 1 and never touches the network", async () => {
    const { store } = memoryStore();
    const fetchText = vi.fn();
    expect(
      await getRateForDate(store, fetchText, "RON", "2026-12-15", NOW),
    ).toEqual({ rate: 1, rateDate: "2026-12-15" });
    expect(fetchText).not.toHaveBeenCalled();
  });

  it("downloads the year once and returns the exact day", async () => {
    const { store } = memoryStore();
    const fetchText = vi.fn(async (_url: string) => xmlFor(BNR_2026));
    expect(
      await getRateForDate(store, fetchText, "EUR", "2026-12-15", NOW),
    ).toEqual({ rate: 5.3452, rateDate: "2026-12-15" });
    expect(fetchText).toHaveBeenCalledTimes(1);
    expect(String(fetchText.mock.calls[0]![0])).toContain("nbrfxrates2026.xml");
  });

  it("uses the last published rate for a weekend and does not re-download once the day is final", async () => {
    const { store } = memoryStore();
    const fetchText = vi.fn(async (_url: string) => xmlFor(BNR_2026));
    const r = await getRateForDate(store, fetchText, "EUR", "2026-12-13", NOW); // Sunday
    expect(r).toEqual({ rate: 5.31, rateDate: "2026-12-12" });
    await getRateForDate(
      store,
      fetchText,
      "EUR",
      "2026-12-14",
      new Date("2026-12-16T09:00:00Z"),
    ); // Monday... day ended
    expect(fetchText).toHaveBeenCalledTimes(1);
  });

  it("does not trust a cache that was filled before the requested day ended", async () => {
    const { store, years } = memoryStore();
    const fetchText = vi.fn(async (_url: string) => xmlFor(BNR_2026));
    await getRateForDate(store, fetchText, "EUR", "2026-12-15", NOW);
    // Requesting a date later than the cache: pretend the last download was 2 hours ago and a new day was published
    years.set(2026, "2026-12-15T13:00:00.000Z");
    fetchText.mockResolvedValue(xmlFor([...BNR_2026, day("2026-12-16", 5.36)]));
    const r = await getRateForDate(
      store,
      fetchText,
      "EUR",
      "2026-12-16",
      new Date("2026-12-16T15:00:00Z"),
    );
    expect(r).toEqual({ rate: 5.36, rateDate: "2026-12-16" });
    expect(fetchText).toHaveBeenCalledTimes(2);
  });

  it("does not hammer BNR: no second download within 30 minutes", async () => {
    const { store } = memoryStore();
    const fetchText = vi.fn(async (_url: string) => xmlFor(BNR_2026)); // today (16th) is not published yet
    const t = new Date("2026-12-16T07:00:00Z");
    const r1 = await getRateForDate(store, fetchText, "EUR", "2026-12-16", t);
    const r2 = await getRateForDate(
      store,
      fetchText,
      "EUR",
      "2026-12-16",
      new Date(t.getTime() + 60_000),
    );
    expect(r1).toEqual({ rate: 5.3452, rateDate: "2026-12-15" }); // last published
    expect(r2).toEqual(r1);
    expect(fetchText).toHaveBeenCalledTimes(1);
  });

  it("clamps future dates to today", async () => {
    const { store } = memoryStore();
    const fetchText = vi.fn(async (_url: string) => xmlFor(BNR_2026));
    const r = await getRateForDate(store, fetchText, "EUR", "2030-01-01", NOW);
    expect(r.rateDate).toBe("2026-12-15");
  });

  it("rejects unsupported currencies, bad dates and an empty BNR answer", async () => {
    const { store } = memoryStore();
    await expect(
      getRateForDate(store, async () => "", "XYZ", "2026-12-15", NOW),
    ).rejects.toThrow(/Unsupported/);
    await expect(
      getRateForDate(store, async () => "", "EUR", "nope", NOW),
    ).rejects.toThrow(/Invalid date/);
    await expect(
      getRateForDate(store, async () => "<html/>", "EUR", "2026-12-15", NOW),
    ).rejects.toThrow(/no rates/);
  });

  it("falls back to the previous year in early January", async () => {
    const { store } = memoryStore();
    const fetchText = vi.fn(async (url: string) =>
      url.includes("2026")
        ? xmlFor([day("2026-01-05", 5.0)])
        : xmlFor([day("2025-12-31", 4.97)]),
    );
    const r = await getRateForDate(
      store,
      fetchText,
      "EUR",
      "2026-01-02",
      new Date("2026-01-08T10:00:00Z"),
    );
    expect(r).toEqual({ rate: 4.97, rateDate: "2025-12-31" });
  });
});
