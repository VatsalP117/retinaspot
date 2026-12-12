/**
 * Fictional, PII-free data pools shared by scenes. Names are generated from neutral
 * word parts so no real company or person is depicted.
 */

import type { Rng } from "./rng.ts";

const CO_A = [
  "Alder", "Brightwater", "Copperline", "Driftwood", "Emberly", "Fernhill", "Granite", "Harbor",
  "Ironbark", "Juniper", "Kestrel", "Lumen", "Maplewood", "Northgate", "Oakridge", "Pinecrest",
  "Quarry", "Riverside", "Saltmarsh", "Thistle", "Upland", "Valebrook", "Willowmere", "Yarrow",
] as const;
const CO_B = ["Ltd", "Co", "Labs", "Group", "Studio", "Works", "Partners", "Supply", "Systems", "Foods"] as const;

const FIRST = [
  "Ava", "Ben", "Chloe", "Dev", "Elena", "Felix", "Grace", "Hugo", "Iris", "Jonah", "Kira", "Leo",
  "Maya", "Nico", "Omar", "Priya", "Quinn", "Rosa", "Sam", "Tara", "Umar", "Vera", "Wes", "Yuki",
] as const;
const LAST_INITIAL = "ABCDEFGHJKLMNPRSTVW";

export const REGIONS = ["North", "South", "East", "West", "Central", "EMEA", "APAC", "LATAM"] as const;
export const PRODUCTS = [
  "Starter Plan", "Pro Plan", "Team Plan", "Add-on Seats", "Support Pack", "Onboarding",
  "Hardware Kit", "Data Export", "API Credits", "Training Day",
] as const;
export const STATUSES = ["Paid", "Open", "Overdue", "Draft", "Void"] as const;
export const CHANNELS = ["Direct", "Partner", "Online", "Reseller"] as const;

/** `n` distinct fictional company names. */
export function companies(rng: Rng, n: number): string[] {
  const all: string[] = [];
  for (const a of CO_A) for (const b of CO_B) all.push(`${a} ${b}`);
  return rng.sample(all, n);
}

/** `n` distinct fictional person names like "Maya R.". */
export function people(rng: Rng, n: number): string[] {
  const all: string[] = [];
  for (const f of FIRST) for (const l of LAST_INITIAL) all.push(`${f} ${l}.`);
  return rng.sample(all, n);
}

export function money(v: number): string {
  return v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function isoDate(rng: Rng, year = 2026): string {
  const m = rng.int(1, 12);
  const d = rng.int(1, 28);
  return `${year}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Spreadsheet column letters: 0 -> A, 25 -> Z, 26 -> AA. */
export function colLetter(i: number): string {
  let s = "";
  let n = i + 1;
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}
