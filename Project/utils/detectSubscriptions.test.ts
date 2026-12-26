import { describe, it, expect } from "vitest";
import {
  detectSubscriptions,
  type DetectableTransaction,
} from "./detectSubscriptions";
import { sandboxTransactions, sampleStatementCsv } from "./sandboxBank";
import { parseBankCsv } from "./csvImport";

let n = 0;
const tx = (
  date: string,
  cents: number,
  merchant: string,
  currency = "RON",
): DetectableTransaction => ({
  externalId: `t${++n}`,
  date,
  amountCents: cents,
  rawMerchant: merchant,
  currency,
});
const TODAY = "2026-11-20";

describe("detectSubscriptions", () => {
  it("finds a known monthly service and rolls the next date forward", () => {
    const r = detectSubscriptions(
      [
        tx("2026-08-05", 4999, "NETFLIX.COM"),
        tx("2026-09-05", 4999, "NETFLIX.COM"),
        tx("2026-10-05", 4999, "NETFLIX.COM"),
        tx("2026-11-05", 4999, "NETFLIX.COM"),
      ],
      TODAY,
    );
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({
      name: "Netflix",
      catalogId: "netflix",
      cycle: "monthly",
      amountCents: 4999,
      lastChargeDate: "2026-11-05",
      nextDueDate: "2026-12-05",
      confidence: "high",
      categoryId: "entertainment",
    });
    expect(r[0]!.transactionIds).toHaveLength(4);
  });

  it("needs 3 charges for monthly and weekly, but only 2 for yearly", () => {
    expect(
      detectSubscriptions(
        [tx("2026-10-05", 4999, "NETFLIX"), tx("2026-11-05", 4999, "NETFLIX")],
        TODAY,
      ),
    ).toEqual([]);
    expect(
      detectSubscriptions(
        [tx("2026-10-31", 900, "SOME GYM"), tx("2026-11-07", 900, "SOME GYM")],
        TODAY,
      ),
    ).toEqual([]);
    const yearly = detectSubscriptions(
      [
        tx("2025-11-10", 29900, "NORDVPN.COM"),
        tx("2026-11-10", 29900, "NORDVPN.COM"),
      ],
      TODAY,
    );
    expect(yearly[0]).toMatchObject({
      cycle: "yearly",
      nextDueDate: "2027-11-10",
    });
  });

  it("detects weekly charges", () => {
    const r = detectSubscriptions(
      [
        tx("2026-11-02", 500, "BOLT PLUS"),
        tx("2026-11-09", 500, "BOLT PLUS"),
        tx("2026-11-16", 500, "BOLT PLUS"),
      ],
      TODAY,
    );
    expect(r[0]).toMatchObject({ cycle: "weekly", nextDueDate: "2026-11-23" });
  });

  it("tolerates weekends and month length (28 to 33 day gaps)", () => {
    const r = detectSubscriptions(
      [
        tx("2026-08-31", 3000, "MY CLUB"),
        tx("2026-10-02", 3000, "MY CLUB"),
        tx("2026-10-30", 3000, "MY CLUB"),
        tx("2026-11-30", 3000, "MY CLUB"),
      ],
      "2026-12-01",
    );
    expect(r[0]?.cycle).toBe("monthly");
  });

  it("ignores shops with varying amounts and irregular dates", () => {
    const r = detectSubscriptions(
      [
        tx("2026-09-02", 8750, "KAUFLAND 1"),
        tx("2026-09-19", 4210, "KAUFLAND 1"),
        tx("2026-10-03", 15300, "KAUFLAND 1"),
        tx("2026-11-14", 2100, "KAUFLAND 1"),
      ],
      TODAY,
    );
    expect(r).toEqual([]);
  });

  it("ignores charges that are regular in amount but not in time", () => {
    const r = detectSubscriptions(
      [
        tx("2026-09-01", 1000, "CAFE"),
        tx("2026-09-03", 1000, "CAFE"),
        tx("2026-10-20", 1000, "CAFE"),
      ],
      TODAY,
    );
    expect(r).toEqual([]);
  });

  it("tolerates a price rise for a known service and proposes the latest price", () => {
    const r = detectSubscriptions(
      [
        tx("2026-08-05", 4000, "SPOTIFY"),
        tx("2026-09-05", 4000, "SPOTIFY"),
        tx("2026-10-05", 4800, "SPOTIFY"),
        tx("2026-11-05", 4800, "SPOTIFY"),
      ],
      TODAY,
    );
    expect(r[0]!.amountCents).toBe(4800);
  });

  it("does not propose a subscription that stopped (probably cancelled)", () => {
    const r = detectSubscriptions(
      [
        tx("2026-04-05", 4999, "NETFLIX"),
        tx("2026-05-05", 4999, "NETFLIX"),
        tx("2026-06-05", 4999, "NETFLIX"),
      ],
      TODAY,
    );
    expect(r).toEqual([]);
  });

  it("keeps currencies apart", () => {
    const r = detectSubscriptions(
      [
        tx("2026-09-05", 1000, "SPOTIFY", "EUR"),
        tx("2026-10-05", 1000, "SPOTIFY", "EUR"),
        tx("2026-11-05", 1000, "SPOTIFY", "EUR"),
        tx("2026-09-06", 1000, "SPOTIFY", "RON"),
      ],
      TODAY,
    );
    expect(r).toHaveLength(1);
    expect(r[0]!.currency).toBe("EUR");
  });

  it('an unknown merchant is never "high", so a person decides', () => {
    const r = detectSubscriptions(
      [
        "2026-05-28",
        "2026-06-28",
        "2026-07-28",
        "2026-08-28",
        "2026-09-28",
        "2026-10-28",
      ].map((d) => tx(d, 60000, "CHIRIE APARTAMENT")),
      TODAY,
    );
    expect(r[0]!.confidence).toBe("medium");
    expect(r[0]!.name).toBe("Chirie Apartament");
  });

  it("ignores incoming money and works on an empty list", () => {
    expect(detectSubscriptions([], TODAY)).toEqual([]);
    expect(
      detectSubscriptions(
        [
          tx("2026-09-05", -5000, "SALARY"),
          tx("2026-10-05", -5000, "SALARY"),
          tx("2026-11-05", -5000, "SALARY"),
        ],
        TODAY,
      ),
    ).toEqual([]);
  });

  it("never proposes a date in the past, and orders by confidence", () => {
    const r = detectSubscriptions(sandboxTransactions(TODAY), TODAY);
    for (const d of r) expect(d.nextDueDate >= TODAY).toBe(true);
    expect(r.map((d) => d.score)).toEqual(
      [...r.map((d) => d.score)].sort((a, b) => b - a),
    );
  });
});

describe("sandbox bank", () => {
  const r = detectSubscriptions(sandboxTransactions(TODAY), TODAY);
  it("contains the subscriptions it promises and nothing else", () => {
    expect(r.map((d) => d.name).sort()).toEqual(
      [
        "Chirie Apartament",
        "Digi (internet, mobile, TV)",
        "NordVPN",
        "Netflix",
        "Spotify",
        "World Class (gym)",
      ].sort(),
    );
  });
  it("does not propose shops or the cancelled HBO Max", () => {
    const names = r.map((d) => d.name).join(" ");
    expect(names).not.toMatch(/Kaufland|Lidl|Starbucks|HBO/i);
  });
  it("keeps the EUR subscriptions in EUR and picks the latest gym price", () => {
    expect(r.find((d) => d.name === "Spotify")).toMatchObject({
      currency: "EUR",
      amountCents: 1999,
    });
    expect(r.find((d) => d.name.startsWith("World Class"))!.amountCents).toBe(
      16000,
    );
    expect(r.find((d) => d.name === "NordVPN")).toMatchObject({
      cycle: "yearly",
      currency: "EUR",
    });
  });
});

describe("sample statement", () => {
  it("imports without errors and gives the same proposals as the sandbox bank", () => {
    const parsed = parseBankCsv(sampleStatementCsv(TODAY));
    expect(parsed.invalidRows).toEqual([]);
    expect(parsed.incoming).toHaveLength(1);
    const names = detectSubscriptions(parsed.transactions, TODAY)
      .map((d) => d.name)
      .sort();
    expect(names).toEqual(
      detectSubscriptions(sandboxTransactions(TODAY), TODAY)
        .map((d) => d.name)
        .sort(),
    );
  });
});
