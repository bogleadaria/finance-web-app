import type { Transaction } from "../app/types/transaction";

type Tx = Transaction & { currency: string };

const iso = (d: Date) => d.toISOString().slice(0, 10);
const monthsAgo = (today: string, n: number, day: number) => {
  const t = new Date(`${today}T00:00:00Z`);
  const d = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() - n, 1));
  const last = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
  ).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return iso(d);
};

/**
 * A pretend bank account for demos and tests ("Sandbox Bank"): the same kind of data a real bank API returns.
 * Dates are relative to `today`, so the detected subscriptions always have a sensible next due date.
 * Contains recurring charges (Netflix, Spotify in EUR, internet, gym, a price rise, a yearly VPN)
 * and ordinary purchases that must NOT be proposed.
 */
export function sandboxTransactions(today: string): Tx[] {
  const out: Tx[] = [];
  let n = 0;
  const add = (
    date: string,
    cents: number,
    merchant: string,
    currency = "RON",
  ) =>
    out.push({
      externalId: `sandbox_${String(++n).padStart(4, "0")}`,
      date,
      amountCents: cents,
      rawMerchant: merchant,
      currency,
    });

  for (let m = 5; m >= 0; m--) {
    add(monthsAgo(today, m, 5), 4999, "NETFLIX.COM 866-579-7172 CA");
    add(monthsAgo(today, m, 12), 1999, "SPOTIFY P1A2B3C4D SE", "EUR");
    add(monthsAgo(today, m, 3), 4000, "PLATA POS DIGI ROMANIA SA BUCURESTI");
    add(
      monthsAgo(today, m, 1),
      m >= 3 ? 14000 : 16000,
      "WORLD CLASS BUCURESTI POS",
    ); // price rise
    add(monthsAgo(today, m, 28), 60000, "CHIRIE APARTAMENT"); // rent: regular but private, only proposed as a low-confidence item
    // everyday purchases: irregular days and amounts, must not be detected
    [4, 13, 26].forEach((day, i) =>
      add(
        monthsAgo(today, m, day),
        3200 + ((m * 7 + i * 13) % 11) * 1130,
        "KAUFLAND 123 CLUJ",
      ),
    );
    [9, 22].forEach((day, i) =>
      add(
        monthsAgo(today, m, day),
        1800 + ((m * 5 + i * 3) % 7) * 970,
        "LIDL ROMANIA 4567",
      ),
    );
    [6, 11, 19, 29].forEach((day, i) =>
      add(
        monthsAgo(today, m, day),
        1100 + ((m * 3 + i * 5) % 6) * 410,
        "STARBUCKS COFFEE",
      ),
    );
  }
  // yearly: two charges, one year apart (the latest 20 days ago)
  const lastYear = new Date(`${today}T00:00:00Z`);
  lastYear.setUTCDate(lastYear.getUTCDate() - 20);
  const prevYear = new Date(lastYear);
  prevYear.setUTCDate(prevYear.getUTCDate() - 365);
  add(iso(prevYear), 29900, "NORDVPN.COM 1-NL", "EUR");
  add(iso(lastYear), 29900, "NORDVPN.COM 1-NL", "EUR");
  // a cancelled subscription: charged until 4 months ago, must not be proposed
  for (let m = 9; m >= 4; m--) add(monthsAgo(today, m, 9), 3500, "HBO MAX");
  return out.filter((t) => t.date <= today);
}

/**
 * A downloadable sample statement for trying the CSV import. Dates are relative to `today`, because
 * subscriptions that stopped long ago are (correctly) not proposed, so a fixed file would go stale.
 */
export function sampleStatementCsv(today: string): string {
  const rows = sandboxTransactions(today).sort((a, b) =>
    a.date.localeCompare(b.date),
  );
  const lines = rows.map(
    (t) =>
      `${t.date},"${t.rawMerchant}",-${(t.amountCents / 100).toFixed(2)},${t.currency}`,
  );
  lines.push(`${today},"SALARIU ACME SRL",4500.00,RON`); // money in is ignored by the import
  return ["Date,Description,Amount,Currency", ...lines].join("\n");
}
