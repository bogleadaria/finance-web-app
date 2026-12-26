import { describe, it, expect } from "vitest";
import { getNextDueDate, normalizeToMonthly } from "./recurrence";

describe("getNextDueDate", () => {
  it("weekly adds 7 days across month and year ends", () => {
    expect(getNextDueDate("2026-11-05", "weekly")).toBe("2026-11-12");
    expect(getNextDueDate("2026-12-28", "weekly")).toBe("2027-01-04");
  });
  it("monthly handles month-end", () => {
    expect(getNextDueDate("2026-01-31", "monthly")).toBe("2026-02-28");
    expect(getNextDueDate("2028-01-31", "monthly")).toBe("2028-02-29");
    expect(getNextDueDate("2026-12-15", "monthly")).toBe("2027-01-15");
  });
  it("yearly handles leap day", () => {
    expect(getNextDueDate("2028-02-29", "yearly")).toBe("2029-02-28");
    expect(getNextDueDate("2026-11-05", "yearly")).toBe("2027-11-05");
  });
});

describe("normalizeToMonthly", () => {
  it("converts every cycle", () => {
    expect(normalizeToMonthly({ amountCents: 1000, cycle: "monthly" })).toBe(
      1000,
    );
    expect(normalizeToMonthly({ amountCents: 12000, cycle: "yearly" })).toBe(
      1000,
    );
    expect(normalizeToMonthly({ amountCents: 300, cycle: "weekly" })).toBe(
      1300,
    );
  });
});
