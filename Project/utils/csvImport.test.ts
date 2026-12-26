import { describe, it, expect } from "vitest";
import {
  decodeCsv,
  parseBankCsv,
  parseAmountCents,
  parseDate,
  parseCsv,
  detectDelimiter,
  extractMerchant,
} from "./csvImport";
import { detectSubscriptions } from "./detectSubscriptions";

describe("parseAmountCents", () => {
  it("handles different decimal and thousands formats", () => {
    expect(parseAmountCents("-15.99")).toBe(-1599);
    expect(parseAmountCents("-15,99")).toBe(-1599);
    expect(parseAmountCents("1.234,56")).toBe(123456);
    expect(parseAmountCents("1,234.56")).toBe(123456);
    expect(parseAmountCents("1,234")).toBe(123400);
    expect(parseAmountCents("(15.99)")).toBe(-1599);
    expect(parseAmountCents("15.99-")).toBe(-1599);
    expect(parseAmountCents("-49,99 RON")).toBe(-4999);
    expect(parseAmountCents("12")).toBe(1200);
  });
  it("rejects text and empty values", () => {
    for (const v of ["", "abc", "1.2.3.4x"])
      expect(parseAmountCents(v)).toBeNull();
  });
});

describe("parseDate", () => {
  it("reads common formats, day first for dotted and slashed dates", () => {
    expect(parseDate("2026-03-05")).toBe("2026-03-05");
    expect(parseDate("05.03.2026")).toBe("2026-03-05");
    expect(parseDate("05/03/2026")).toBe("2026-03-05");
    expect(parseDate("2026-03-05T10:20:30Z")).toBe("2026-03-05");
  });
  it("rejects impossible dates", () => {
    expect(parseDate("31.02.2026")).toBeNull();
    expect(parseDate("hello")).toBeNull();
  });
});

describe("parseCsv", () => {
  it("handles quotes, escaped quotes, delimiters and newlines inside cells", () => {
    expect(parseCsv('a,"b,c","d ""x"""\n1,2,3', ",")).toEqual([
      ["a", "b,c", 'd "x"'],
      ["1", "2", "3"],
    ]);
    expect(parseCsv('a,"line1\nline2"\r\nb,c', ",")).toEqual([
      ["a", "line1\nline2"],
      ["b", "c"],
    ]);
  });
  it("detects the delimiter", () => {
    expect(detectDelimiter("a;b;c\n1;2;3")).toBe(";");
    expect(detectDelimiter("a\tb\n1\t2")).toBe("\t");
  });
});

describe("parseBankCsv", () => {
  const csv = `Date,Description,Amount,Currency
2026-03-05,NETFLIX.COM,-49.99,RON
2026-03-06,SALARY ACME,5000.00,RON
2026-03-07,Spotify,-19.99,EUR
05.13.2026,bad date,-1,RON
2026-03-08,,-5,RON
2026-03-09,GROCERY,abc,RON
2026-03-10,SOMETHING,-5,XYZ
2026-03-11,COFFEE,-12.50,RON
2026-03-11,COFFEE,-12.50,RON`;
  const r = parseBankCsv(csv);

  it("reads expenses and skips incoming money without an error", () => {
    expect(
      r.transactions.map((t) => [t.date, t.amountCents, t.currency]),
    ).toEqual([
      ["2026-03-05", 4999, "RON"],
      ["2026-03-07", 1999, "EUR"],
      ["2026-03-11", 1250, "RON"],
      ["2026-03-11", 1250, "RON"],
    ]);
    expect(r.incoming).toHaveLength(1);
  });
  it("reports every bad row with its line and reason", () => {
    expect(r.invalidRows.map((x) => [x.line, x.reason])).toEqual([
      [5, "Invalid or missing date."],
      [6, "Missing description."],
      [7, "Invalid amount."],
      [8, "Unsupported currency XYZ."],
    ]);
    expect(r.totalRows).toBe(9);
  });
  it("gives identical rows on the same day different ids, and the same file the same ids", () => {
    const ids = r.transactions.map((t) => t.externalId);
    expect(new Set(ids).size).toBe(ids.length);
    expect(parseBankCsv(csv).transactions.map((t) => t.externalId)).toEqual(
      ids,
    );
  });

  it("supports Romanian style files: semicolons, dd.mm.yyyy, comma decimals, debit/credit columns", () => {
    const ro = `Data tranzactie;Detalii tranzactie;Debit;Credit;Moneda\n05.03.2026;PLATA POS DIGI;40,00;;RON\n06.03.2026;Salariu;;3.500,00;RON`;
    const p = parseBankCsv(ro);
    expect(p.transactions).toHaveLength(1);
    expect(p.transactions[0]).toMatchObject({
      date: "2026-03-05",
      amountCents: 4000,
      currency: "RON",
    });
    expect(p.incoming).toHaveLength(1);
  });
  it("supports banks that export expenses as positive numbers", () => {
    const p = parseBankCsv(
      "date,description,amount\n2026-03-05,NETFLIX,49.99\n2026-03-06,REFUND,-10",
      { outflowIsPositive: true },
    );
    expect(p.transactions.map((t) => t.amountCents)).toEqual([4999]);
    expect(p.incoming).toHaveLength(1);
  });
  it("explains what is wrong when the header is not recognised or the file is empty", () => {
    expect(parseBankCsv("foo,bar\n1,2").invalidRows[0]!.reason).toMatch(
      /Could not find a header row/,
    );
    expect(parseBankCsv("").invalidRows[0]!.reason).toMatch(/no data rows/);
  });
});

describe("parseDate with written months", () => {
  it("reads Romanian and English month names", () => {
    expect(parseDate("15 decembrie 2026")).toBe("2026-12-15");
    expect(parseDate("1 ianuarie 2027")).toBe("2027-01-01");
    expect(parseDate("03 Martie 2026")).toBe("2026-03-03");
    expect(parseDate("7 iunie 2026")).toBe("2026-06-07");
    expect(parseDate("7 Dec. 2026")).toBe("2026-12-07");
    expect(parseDate("15 September 2026")).toBe("2026-09-15");
    expect(parseDate("5 februarie 2026")).toBe("2026-02-05");
    expect(parseDate("5 noiembrie 2026")).toBe("2026-11-05");
  });
  it("rejects unknown months and impossible days", () => {
    expect(parseDate("15 blah 2026")).toBeNull();
    expect(parseDate("31 februarie 2026")).toBeNull();
  });
});

describe("extractMerchant", () => {
  const ing =
    "Cumparare POS\nData finalizarii (decontarii): 15-12-2026\nNumar card:**** 2617\nTranzactie la:PROFI  TIMISOARA ( RO TIMISOARA\nData autorizarii:12-12-2026\nNumar autorizare:005612";
  it("finds the merchant in an ING Romania description", () =>
    expect(extractMerchant(ing)).toBe("PROFI TIMISOARA"));
  it("finds a beneficiary for direct debits and transfers", () => {
    expect(
      extractMerchant(
        "Debitare cont\nBeneficiar: DIGI ROMANIA SA\nDetalii: factura 123",
      ),
    ).toBe("DIGI ROMANIA SA");
  });
  it("leaves a one-line description alone", () =>
    expect(extractMerchant("  NETFLIX.COM  ")).toBe("NETFLIX.COM"));
  it("falls back to the first line when no label is found", () =>
    expect(extractMerchant("Comision lunar\nCont curent")).toBe(
      "Comision lunar",
    ));
});

describe("an ING Romania export", () => {
  const posCell = (shop: string, auth: string, card = "2617") =>
    `"Cumparare POS\nData finalizarii (decontarii): 15-12-2026\nNumar card:**** ${card}\nTranzactie la:${shop} ( RO TIMISOARA\nData autorizarii:12-12-2026\nNumar autorizare:${auth}"`;
  const ingCsv = [
    "Titular cont: DL George Bot,,,,,,",
    "Cont: RO12INGB0000999900000000,,,,,,",
    "Perioada: 01 septembrie 2026 - 15 decembrie 2026,,,,,,",
    ",,,,,,",
    "Data,,,Detalii tranzactie,Debit,Credit,",
    `15 decembrie 2026,,,${posCell("PROFI  TIMISOARA", "005612")},"25,50",,`,
    `15 decembrie 2026,,,${posCell("PROFI  TIMISOARA", "005699")},"25,50",,`,
    `12 decembrie 2026,,,"Incasare\nOrdonator: ACME SRL\nDetalii: salariu",,"4.500,00",`,
    `5 decembrie 2026,,,"Debitare cont\nBeneficiar: NETFLIX.COM\nDetalii: abonament","49,99",,`,
    `5 noiembrie 2026,,,"Debitare cont\nBeneficiar: NETFLIX.COM\nDetalii: abonament","49,99",,`,
    `5 octombrie 2026,,,"Debitare cont\nBeneficiar: NETFLIX.COM\nDetalii: abonament","49,99",,`,
    ",,,Sold final,,,",
  ].join("\n");
  const r = parseBankCsv(ingCsv);

  it("skips the account information above the header and finds the table", () => {
    expect(r.invalidRows).toEqual([]);
    expect(r.transactions).toHaveLength(5);
  });
  it("reads Romanian dates, comma decimals and the merchant of each purchase", () => {
    expect(r.transactions[0]).toMatchObject({
      date: "2026-12-15",
      amountCents: 2550,
      rawMerchant: "PROFI TIMISOARA",
      currency: "RON",
    });
    expect(r.transactions[3]).toMatchObject({
      date: "2026-11-05",
      amountCents: 4999,
      rawMerchant: "NETFLIX.COM",
    });
  });
  it("ignores incoming money and the closing balance line without errors", () =>
    expect(r.incoming).toHaveLength(1));
  it("two purchases in the same shop on the same day stay separate (different authorisation numbers)", () => {
    expect(new Set(r.transactions.map((t) => t.externalId)).size).toBe(5);
  });
  it("lets the detector find the repeating Netflix charge", () => {
    const found = detectSubscriptions(r.transactions, "2026-12-15");
    expect(found.map((d) => d.name)).toEqual(["Netflix"]);
  });
  it("also works when the file uses semicolons", () => {
    const csv = [
      "Titular cont: DL George Bot;;;;",
      "Data;;Detalii tranzactie;Debit;Credit",
      '15 decembrie 2026;;"Cumparare POS\nTranzactie la:KAUFLAND CLUJ ( RO CLUJ";"1.234,56";',
    ].join("\n");
    const p = parseBankCsv(csv);
    expect(p.invalidRows).toEqual([]);
    expect(p.transactions[0]).toMatchObject({
      amountCents: 123456,
      rawMerchant: "KAUFLAND CLUJ",
    });
  });
  it("joins a description that continues on the next rows (exports that do not quote the cell)", () => {
    const split = [
      "Data,Detalii tranzactie,Debit,Credit",
      '15 decembrie 2026,Cumparare POS,"25,50",',
      ",Numar card:**** 2617,,",
      ",Tranzactie la:LIDL CLUJ ( RO CLUJ,,",
    ].join("\n");
    const p = parseBankCsv(split);
    expect(p.transactions).toHaveLength(1);
    expect(p.transactions[0]!.rawMerchant).toBe("LIDL CLUJ");
  });
});

describe("decodeCsv", () => {
  it("reads UTF-8 and falls back to Windows-1250, which older Romanian bank exports use", () => {
    expect(decodeCsv(new TextEncoder().encode("Plată Șantier").buffer)).toBe(
      "Plată Șantier",
    );
    // "Plata ș" in windows-1250: ș = 0xBA, ă = 0xE3
    expect(
      decodeCsv(
        new Uint8Array([0x50, 0x6c, 0x61, 0x74, 0xe3, 0x20, 0xba]).buffer,
      ),
    ).toBe("Platã º".replace("ã", "ă").replace("º", "ş"));
  });

  it("skips the header that ING repeats on every page, and page totals without a date", () => {
    const csv = [
      "Titular cont: DL George Bot,,,,,,",
      "Data,,,Detalii tranzactie,,Debit,Credit",
      '15 decembrie 2026,,,"Cumparare POS\nTranzactie la:PROFI  TIMISOARA ( RO TIMISOARA",,"8,84",',
      '15 decembrie 2026,,,"Cumparare POS\nTranzactie la:KFC TIMISOARA CENTRU C3  RO  TIMISOARA",,"21,00",',
      '11 decembrie 2026,,,Incasare,,,"30,00"',
      ',,,Total pagina,,"29,84","30,00"',
      "Data,,,Detalii tranzactie,,Debit,Credit",
      '10 decembrie 2026,,,"Cumparare POS\nTranzactie la:LIDL CLUJ ( RO CLUJ",,"12,10",',
      "Data,,,Detalii tranzactie,,Debit,Credit",
    ].join("\n");
    const r = parseBankCsv(csv);
    expect(r.invalidRows).toEqual([]);
    expect(
      r.transactions.map((t) => [t.date, t.amountCents, t.rawMerchant]),
    ).toEqual([
      ["2026-12-15", 884, "PROFI TIMISOARA"],
      ["2026-12-15", 2100, "KFC TIMISOARA CENTRU C3 RO TIMISOARA"],
      ["2026-12-10", 1210, "LIDL CLUJ"],
    ]);
    expect(r.incoming).toHaveLength(1);
  });

  it("still reports a real row whose date is wrong", () => {
    const r = parseBankCsv(
      'Data,Detalii tranzactie,Debit,Credit\n32 decembrie 2026,Cumparare POS,"8,84",',
    );
    expect(r.invalidRows.map((x) => x.reason)).toEqual([
      "Invalid or missing date.",
    ]);
  });
});
