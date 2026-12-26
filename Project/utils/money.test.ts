import { describe, it, expect } from "vitest";
import { convertCents, toStoredMoney, formatMoney } from "./money";

describe("convertCents", () => {
  it("converts EUR to RON exactly", () => {
    expect(convertCents(1599, 4.9765)).toBe(7957); // 15.99 EUR = 79.5... RON
    expect(convertCents(10000, 5.3452)).toBe(53452);
  });
  it("rounds half up, with no floating point drift", () => {
    expect(convertCents(1, 0.5)).toBe(1);
    expect(convertCents(1, 0.4999)).toBe(0);
    expect(convertCents(3, 1.5)).toBe(5); // 4.5 -> 5
    expect(convertCents(1005, 1.1)).toBe(1106); // 1105.5 -> 1106 (float math gives 1105.5000000000002 or 1105)
  });
  it("handles per-unit rates of currencies quoted per 100 (HUF)", () => {
    expect(convertCents(100000, 0.014529)).toBe(1453); // 1000.00 HUF = 14.53 RON
  });
  it("is exact for very large amounts", () => {
    expect(convertCents(900_000_000_000, 4.9751)).toBe(4_477_590_000_000);
  });
  it("rejects bad input", () => {
    expect(() => convertCents(1.5, 4)).toThrow();
    expect(() => convertCents(100, 0)).toThrow();
  });
});

describe("toStoredMoney", () => {
  it("leaves RON untouched", () => {
    expect(toStoredMoney(1000, "RON")).toEqual({ amountCents: 1000 });
    expect(toStoredMoney(1000, undefined)).toEqual({ amountCents: 1000 });
  });
  it("keeps original amount, currency and the rate used for foreign money", () => {
    expect(
      toStoredMoney(1599, "EUR", { rate: 4.9765, rateDate: "2026-11-10" }),
    ).toEqual({
      amountCents: 7957,
      currency: "EUR",
      originalAmountCents: 1599,
      fxRate: 4.9765,
      fxDate: "2026-11-10",
    });
  });
  it("requires a rate for a foreign currency", () => {
    expect(() => toStoredMoney(1000, "USD")).toThrow(/missing/);
  });
  it("rejects amounts that round to zero", () => {
    expect(() =>
      toStoredMoney(1, "HUF", { rate: 0.0145, rateDate: "2026-11-10" }),
    ).toThrow(/too small/);
  });
});

describe("formatMoney", () => {
  it("formats with the currency code", () => {
    expect(formatMoney(123456, "EUR")).toContain("1,234.56");
    expect(formatMoney(5000)).toMatch(/RON|lei/);
  });
});
