import type { Firestore } from "firebase-admin/firestore";
import type { FxDay } from "../app/types/fx";
import type { FxStore } from "./fxRates";

/** FxStore on Firestore (Admin SDK): fxRates/{date} for days and fxMeta/years for download times. */
export function firestoreFxStore(db: Firestore): FxStore {
  const days = db.collection("fxRates");
  const meta = db.doc("fxMeta/years");
  return {
    async getDay(date) {
      const snap = await days.doc(date).get();
      return snap.exists ? (snap.data() as FxDay) : null;
    },
    async latestOnOrBefore(date) {
      const q = await days
        .where("date", "<=", date)
        .orderBy("date", "desc")
        .limit(1)
        .get();
      return q.empty ? null : (q.docs[0]!.data() as FxDay);
    },
    async saveDays(list) {
      for (let i = 0; i < list.length; i += 400) {
        const batch = db.batch();
        for (const d of list.slice(i, i + 400)) batch.set(days.doc(d.date), d);
        await batch.commit();
      }
    },
    async getYearFetchedAt(year) {
      const data = (await meta.get()).data() as
        | Record<string, string>
        | undefined;
      return data?.[String(year)] ?? null;
    },
    async setYearFetchedAt(year, iso) {
      await meta.set({ [String(year)]: iso }, { merge: true });
    },
  };
}

/** Plain download used in production. BNR answers an HTML page to unknown clients, so send a User-Agent. */
export async function fetchTextFromBnr(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 BillBuddy",
      Accept: "application/xml",
    },
  });
  if (!res.ok) throw new Error(`BNR responded with ${res.status}`);
  return res.text();
}
