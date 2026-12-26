import type { IsoDate } from "./common";
/** fxRates/{YYYY-MM-DD}: official BNR rates of one day. Written only by Cloud Functions. */
export interface FxDay {
  date: IsoDate;
  source: "BNR";
  rates: Record<string, number>; // RON per 1 unit of the currency (HUF etc. already divided by their multiplier)
}
