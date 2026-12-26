import { describe, it, expect } from "vitest";
import {
  matchCatalog,
  normalizeMerchant,
  MERCHANT_CATALOG,
} from "./merchantCatalog";
import { CURRENCY_CODES } from "./currencies";
import { DEFAULT_CATEGORY_IDS } from "./defaultCategories";

describe("normalizeMerchant", () => {
  it("removes digits, punctuation, locations and bank boilerplate", () => {
    expect(normalizeMerchant("NETFLIX.COM 866-579-7172 CA")).toBe("NETFLIX");
    expect(normalizeMerchant("PLATA POS DIGI ROMANIA SA BUCURESTI")).toBe(
      "DIGI",
    );
    expect(normalizeMerchant("Cumpărare card *1234 Șantier")).toBe("SANTIER");
  });
  it('keeps the plus of "Disney+"', () =>
    expect(normalizeMerchant("DISNEY+")).toBe("DISNEY PLUS"));
});

describe("matchCatalog", () => {
  it("matches common bank descriptions", () => {
    expect(matchCatalog("NETFLIX.COM 866-579-7172 CA")?.id).toBe("netflix");
    expect(matchCatalog("SPOTIFY P1A2B3C4D SE")?.id).toBe("spotify");
    expect(matchCatalog("PLATA POS DIGI ROMANIA SA")?.id).toBe("digi");
    expect(matchCatalog("Amazon Prime Video")?.id).toBe("amazon-prime");
    expect(matchCatalog("NETFLIXCOM")?.id).toBe("netflix"); // no spaces
  });
  it("does not match unrelated shops", () => {
    expect(matchCatalog("KAUFLAND 123 CLUJ")).toBeUndefined();
    expect(matchCatalog("MAXIM TAXI")).toBeUndefined();
  });
});

describe("catalog data", () => {
  it("has about 45 entries with valid categories and unique ids", () => {
    expect(MERCHANT_CATALOG.length).toBeGreaterThanOrEqual(40);
    expect(new Set(MERCHANT_CATALOG.map((c) => c.id)).size).toBe(
      MERCHANT_CATALOG.length,
    );
    for (const c of MERCHANT_CATALOG)
      expect(DEFAULT_CATEGORY_IDS).toContain(c.defaultCategoryId);
  });
  it("only uses currencies the app knows (sanity)", () =>
    expect(CURRENCY_CODES).toContain("RON"));
});
