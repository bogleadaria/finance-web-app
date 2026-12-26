import type { Transaction } from "../app/types/transaction";
import { isSupportedCurrency } from "./currencies";

export interface InvalidRow {
  line: number;
  reason: string;
  raw: string;
}
export interface CsvParseResult {
  transactions: (Transaction & { currency: string })[];
  invalidRows: InvalidRow[];
  /** Money coming in (salary, refunds), with positive amounts. Imported as income. */
  incoming: (Transaction & { currency: string })[];
  totalRows: number;
}
export interface CsvOptions {
  /** Most banks export money out as negative numbers. Set true if yours exports expenses as positive. */
  outflowIsPositive?: boolean;
  defaultCurrency?: string;
}

/** Splits CSV text into rows of cells. Handles quotes, escaped quotes and newlines inside quotes. */
/** Reads file bytes as UTF-8, or as Windows-1250 when they are not valid UTF-8 (older Romanian bank exports). */
export function decodeCsv(buffer: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder("windows-1250").decode(buffer);
  }
}

export function parseCsv(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === delimiter) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      if (row.some((x) => x.trim() !== "")) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim() !== "")) rows.push(row);
  return rows;
}

export function detectDelimiter(text: string): string {
  const first =
    text
      .replace(/^\uFEFF/, "")
      .split(/\r?\n/)
      .find((l) => l.trim()) ?? "";
  const best = [",", ";", "\t", "|"]
    .map((d) => [d, first.split(d).length - 1] as const)
    .sort((a, b) => b[1] - a[1])[0]!;
  return best[1] > 0 ? best[0] : ",";
}

const MONTHS: Record<string, number> = {
  ian: 1,
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  mai: 5,
  may: 5,
  iun: 6,
  jun: 6,
  iul: 7,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  noi: 11,
  nov: 11,
  dec: 12,
};

/**
 * Accepts YYYY-MM-DD, YYYY/MM/DD, DD.MM.YYYY, DD/MM/YYYY, DD-MM-YYYY, ISO timestamps and dates with the month
 * written out in Romanian or English ("15 decembrie 2026", "15 Dec 2026"). Day first for the numeric forms.
 */
export function parseDate(value: string): string | null {
  const v = value.trim();
  let y: number, m: number, d: number;
  let match: RegExpMatchArray | null;
  if ((match = v.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/)))
    [y, m, d] = [+match[1]!, +match[2]!, +match[3]!];
  else if (
    (match = v.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?:[T\s].*)?$/))
  )
    [d, m, y] = [+match[1]!, +match[2]!, +match[3]!];
  else if (
    (match = v
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .match(/^(\d{1,2})\s+([A-Za-z]{3,})\.?\s+(\d{4})$/))
  ) {
    const month = MONTHS[match[2]!.slice(0, 3).toLowerCase()];
    if (!month) return null;
    [d, m, y] = [+match[1]!, month, +match[3]!];
  } else return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  )
    return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/**
 * Banks put a lot into one description cell. ING Romania, for example, writes several lines:
 * "Cumparare POS / Data finalizarii... / Numar card:**** 2617 / Tranzactie la:PROFI TIMISOARA ( RO TIMISOARA / ..."
 * This returns just the merchant ("PROFI TIMISOARA"). A single-line description is returned unchanged.
 */
export function extractMerchant(description: string): string {
  const lines = description
    .replace(/\r/g, "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length <= 1) return description.trim();
  const labels = [
    /^Tranzactie la\s*:\s*(.+)$/i,
    /^Comerciant\s*:\s*(.+)$/i,
    /^Merchant\s*:\s*(.+)$/i,
    /^Beneficiar\s*:\s*(.+)$/i,
    /^Ordonator\s*:\s*(.+)$/i,
    /^Terminal\s*:\s*(.+)$/i,
  ];
  for (const re of labels) {
    for (const line of lines) {
      const m = line.match(re);
      if (m?.[1]?.trim())
        return m[1]
          .replace(/\s*\(.*$/, "")
          .replace(/\s+/g, " ")
          .trim(); // drop "( RO TIMISOARA"
    }
  }
  return lines[0]!.replace(/\s+/g, " ");
}

/** "1.234,56" -> 123456, "1,234.56" -> 123456, "-15,99" -> -1599, "(15.99)" -> -1599. Returns null when not a number. */
export function parseAmountCents(value: string): number | null {
  let v = value.trim().replace(/[A-Za-z\s\u00a0€$£]/g, "");
  if (!v) return null;
  let negative = false;
  if (/^\(.*\)$/.test(v)) {
    negative = true;
    v = v.slice(1, -1);
  }
  if (v.startsWith("-")) {
    negative = true;
    v = v.slice(1);
  } else if (v.startsWith("+")) v = v.slice(1);
  if (v.endsWith("-")) {
    negative = true;
    v = v.slice(0, -1);
  }
  // digits with optional thousands groups of exactly 3, then optional 1-2 decimals: rejects "1.2.3.4"
  if (!/^(\d+|\d{1,3}([.,]\d{3})+)([.,]\d{1,2})?$/.test(v)) return null;
  const lastComma = v.lastIndexOf(",");
  const lastDot = v.lastIndexOf(".");
  const decimalSep = lastComma > lastDot ? "," : lastDot > lastComma ? "." : "";
  if (decimalSep) {
    const idx = v.lastIndexOf(decimalSep);
    const frac = v.slice(idx + 1);
    // "1,234" or "1.234" with exactly 3 digits and a single separator is a thousands separator
    const single = v.split(decimalSep).length === 2;
    if (single && frac.length === 3 && !(lastComma >= 0 && lastDot >= 0))
      v = v.replace(/[.,]/g, "");
    else v = v.slice(0, idx).replace(/[.,]/g, "") + "." + frac;
  }
  if (!/^\d+(\.\d{1,2})?$/.test(v)) return null;
  const cents = Math.round(Number(v) * 100);
  return negative ? -cents : cents;
}

const HEADERS = {
  date: [
    "date",
    "data",
    "booking date",
    "transaction date",
    "data tranzactie",
    "data procesarii",
    "data operatiunii",
    "value date",
    "posting date",
  ],
  description: [
    "description",
    "details",
    "merchant",
    "beneficiary",
    "detalii",
    "detalii tranzactie",
    "descriere",
    "narrative",
    "payee",
    "name",
    "comerciant",
    "reference",
  ],
  amount: ["amount", "suma", "value", "valoare", "sum", "transaction amount"],
  debit: [
    "debit",
    "withdrawal",
    "withdrawals",
    "paid out",
    "out",
    "retras",
    "suma debit",
    "debit amount",
  ],
  credit: [
    "credit",
    "deposit",
    "deposits",
    "paid in",
    "in",
    "depus",
    "suma credit",
    "credit amount",
  ],
  currency: ["currency", "moneda", "valuta", "ccy"],
} as const;

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
const find = (header: string[], names: readonly string[]) =>
  header.findIndex((h) => names.includes(norm(h)));

/** FNV-1a hash, hex. Used for ids that must be stable between imports of the same file. */
function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

interface Columns {
  date: number;
  description: number;
  amount: number;
  debit: number;
  credit: number;
  currency: number;
}

/** A header row has a date, a description and an amount (or debit) column. */
function readHeader(row: string[]): Columns | null {
  const col = {
    date: find(row, HEADERS.date),
    description: find(row, HEADERS.description),
    amount: find(row, HEADERS.amount),
    debit: find(row, HEADERS.debit),
    credit: find(row, HEADERS.credit),
    currency: find(row, HEADERS.currency),
  };
  return col.date >= 0 &&
    col.description >= 0 &&
    (col.amount >= 0 || col.debit >= 0)
    ? col
    : null;
}

const HEADER_SEARCH_ROWS = 40;

/**
 * Converts a bank statement CSV into common transactions. Bad rows are reported, never silently dropped.
 * Many banks put account information above the table, so the header row is searched in the first rows,
 * and the delimiter is the one that produces a header.
 */
export function parseBankCsv(
  text: string,
  options: CsvOptions = {},
): CsvParseResult {
  const result: CsvParseResult = {
    transactions: [],
    invalidRows: [],
    incoming: [],
    totalRows: 0,
  };

  const first = detectDelimiter(text);
  const delimiters = [
    first,
    ...[",", ";", "\t", "|"].filter((d) => d !== first),
  ];
  let rows: string[][] = [];
  let headerIndex = -1;
  let col: Columns | null = null;
  for (const d of delimiters) {
    rows = parseCsv(text, d);
    for (
      let i = 0;
      i < Math.min(rows.length, HEADER_SEARCH_ROWS) && !col;
      i++
    ) {
      const c = readHeader(rows[i]!);
      if (c) {
        col = c;
        headerIndex = i;
      }
    }
    if (col) break;
  }
  if (rows.length < 2) {
    result.invalidRows.push({
      line: 1,
      reason: "The file has no data rows.",
      raw: rows[0]?.join(",") ?? "",
    });
    return result;
  }
  if (!col) {
    result.invalidRows.push({
      line: 1,
      raw: rows[0]?.join(",").slice(0, 120) ?? "",
      reason:
        "Could not find a header row with date, description and amount (or debit and credit) columns.",
    });
    return result;
  }

  const seen = new Map<string, number>(); // identical rows on the same day get different ids
  const body = rows.slice(headerIndex + 1);

  // Some exports spread one transaction over several rows: the extra rows only have text in the description.
  // They are joined to the row above before anything is read.
  const joined: { cells: string[]; line: number }[] = [];
  body.forEach((cells, i) => {
    const line = headerIndex + i + 2;
    const onlyDescription =
      (cells[col!.date] ?? "").trim() === "" &&
      (cells[col!.description] ?? "").trim() !== "" &&
      cells.every((c, idx) => idx === col!.description || c.trim() === "");
    const last = joined[joined.length - 1];
    if (onlyDescription && last)
      last.cells[col!.description] =
        `${last.cells[col!.description] ?? ""}\n${cells[col!.description]}`;
    else joined.push({ cells: [...cells], line });
  });

  for (const { cells, line } of joined) {
    const raw = cells
      .join(",")
      .replace(/\s*\n\s*/g, " | ")
      .slice(0, 200);
    const bad = (reason: string) =>
      result.invalidRows.push({ line, reason, raw });
    const dateText = (cells[col.date] ?? "").trim();
    const amountText = (cells[col.amount] ?? "").trim();
    // Statements repeat the header on every page. A row that is a header again is not a transaction.
    if (readHeader(cells)) continue;
    // No date means it is not a transaction: a blank line, an opening balance or a page total
    if (!dateText) continue;
    const isNumber = (i: number) =>
      i >= 0 && parseAmountCents(cells[i] ?? "") !== null;
    const hasAmount =
      isNumber(col.amount) || isNumber(col.debit) || isNumber(col.credit);
    result.totalRows++;

    const date = parseDate(dateText);
    if (!date) {
      if (!hasAmount) {
        result.totalRows--;
        continue;
      } // text-only line, e.g. "Sold final"
      bad("Invalid or missing date.");
      continue;
    }
    const fullDescription = (cells[col.description] ?? "").trim();
    if (!fullDescription) {
      bad("Missing description.");
      continue;
    }
    const description = extractMerchant(fullDescription);
    if (!description) {
      bad("Missing description.");
      continue;
    }

    let cents: number | null;
    if (col.amount >= 0 && amountText !== "") {
      cents = parseAmountCents(amountText);
      if (cents === null) {
        bad("Invalid amount.");
        continue;
      }
      if (cents === 0) {
        bad("The amount is zero.");
        continue;
      }
      if (options.outflowIsPositive) cents = -cents;
    } else {
      const debit =
        col.debit >= 0 ? parseAmountCents(cells[col.debit] ?? "") : null;
      const credit =
        col.credit >= 0 ? parseAmountCents(cells[col.credit] ?? "") : null;
      if (debit) cents = -Math.abs(debit);
      else if (credit) cents = Math.abs(credit);
      else {
        bad("Invalid or missing amount.");
        continue;
      }
    }
    const currency = (
      (col.currency >= 0 ? cells[col.currency] : "") ||
      options.defaultCurrency ||
      "RON"
    )
      .trim()
      .toUpperCase();
    if (!isSupportedCurrency(currency)) {
      bad(`Unsupported currency ${currency}.`);
      continue;
    }

    // The id uses the full text (card and authorisation numbers make real purchases unique)
    const base = `${date}|${-cents}|${currency}|${fullDescription.toUpperCase()}`; // the sign keeps income and spending apart
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    const externalId = `csv_${hash(base)}_${n}`;
    const oneLine = fullDescription
      .replace(/\s*\n\s*/g, " · ")
      .replace(/\s+/g, " ");
    const details =
      oneLine !== description ? { details: oneLine.slice(0, 300) } : {};
    if (cents > 0)
      result.incoming.push({
        externalId,
        date,
        amountCents: cents,
        rawMerchant: description,
        currency,
        direction: "in",
        ...details,
      });
    else
      result.transactions.push({
        externalId,
        date,
        amountCents: -cents,
        rawMerchant: description,
        currency,
        ...details,
      });
  }
  return result;
}
