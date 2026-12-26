import { describe, it, expect } from "vitest";
import { findRecordedPayment } from "./ledgerMatch";
import type { Expense } from "../app/types/expense";

const e = (o: Partial<Expense> & { id: string }): Expense & { id: string } => ({
  amountCents: 4999,
  date: "2026-11-05",
  categoryId: "entertainment",
  description: "Netflix",
  source: "subscription",
  createdAt: "",
  ...o,
});
const t = (o: object = {}) => ({
  externalId: "x",
  date: "2026-11-06",
  amountCents: 4999,
  rawMerchant: "NETFLIX.COM 866",
  currency: "RON",
  ...o,
});

describe("findRecordedPayment", () => {
  const list = [
    e({ id: "sub" }),
    e({ id: "man", source: "manual" }),
    e({
      id: "rent",
      description: "Chirie",
      source: "bill",
      amountCents: 150000,
      date: "2026-11-01",
    }),
  ];
  it("matches the subscription payment the bank booked a day later", () =>
    expect(findRecordedPayment(t(), list, new Set())?.id).toBe("sub"));
  it("matches a bill by name and amount", () => {
    expect(
      findRecordedPayment(
        t({
          rawMerchant: "CHIRIE APARTAMENT",
          amountCents: 150000,
          date: "2026-11-02",
        }),
        list,
        new Set(),
      )?.id,
    ).toBe("rent");
  });
  it("tolerates a small currency fee", () =>
    expect(
      findRecordedPayment(t({ amountCents: 5050 }), list, new Set())?.id,
    ).toBe("sub"));
  it("does not match a different amount, a far date, another merchant, or manual expenses", () => {
    expect(
      findRecordedPayment(t({ amountCents: 6000 }), list, new Set()),
    ).toBeUndefined();
    expect(
      findRecordedPayment(t({ date: "2026-11-20" }), list, new Set()),
    ).toBeUndefined();
    expect(
      findRecordedPayment(t({ rawMerchant: "SPOTIFY" }), list, new Set()),
    ).toBeUndefined();
    expect(
      findRecordedPayment(t(), [e({ id: "man", source: "manual" })], new Set()),
    ).toBeUndefined();
  });
  it("uses each recorded payment only once", () =>
    expect(findRecordedPayment(t(), list, new Set(["sub"]))).toBeUndefined());
  it("does not compare foreign currency charges", () =>
    expect(
      findRecordedPayment(t({ currency: "EUR" }), list, new Set()),
    ).toBeUndefined());
});
