import type { ModelSummary, RetinaSpotAtlasDataBundle, Sample } from "./generated/bundle.ts";
import { seriesColor, type Theme } from "./lib/colors.ts";

export interface Ctx {
  bundle: RetinaSpotAtlasDataBundle;
  dataBase: string;
  sampleById: Map<string, Sample>;
  theme: Theme;
  color: (m: ModelSummary | string) => string;
  model: (id: string) => ModelSummary | undefined;
  /** Models shown in Explore / Arena comparisons (persisted). */
  enabled: Set<string>;
  setEnabled: (ids: Iterable<string>) => void;
  navigate: (path: string, params?: Record<string, string | undefined>) => void;
  imageUrl: (s: Sample) => string;
}

export interface View {
  el: HTMLElement;
  dispose?: () => void;
}

export type ViewFn = (ctx: Ctx, params: URLSearchParams) => View;

const ENABLED_KEY = "rs-enabled-models";

export function makeCtx(
  bundle: RetinaSpotAtlasDataBundle,
  dataBase: string,
  theme: Theme,
  navigate: Ctx["navigate"],
): Ctx {
  const byId = new Map(bundle.models.map((m) => [m.model_id, m]));
  let stored: string[] | null = null;
  try {
    stored = JSON.parse(localStorage.getItem(ENABLED_KEY) ?? "null") as string[] | null;
  } catch {
    stored = null;
  }
  const enabled = new Set(
    (stored ?? bundle.models.map((m) => m.model_id)).filter((id) => byId.has(id)),
  );
  if (enabled.size === 0) bundle.models.forEach((m) => enabled.add(m.model_id));

  const ctx: Ctx = {
    bundle,
    dataBase,
    sampleById: new Map(bundle.samples.map((s) => [s.id, s])),
    theme,
    color: (m) => {
      const model = typeof m === "string" ? byId.get(m) : m;
      return model ? seriesColor(model.color, ctx.theme) : "#888888";
    },
    model: (id) => byId.get(id),
    enabled,
    setEnabled: (ids) => {
      enabled.clear();
      for (const id of ids) enabled.add(id);
      try {
        localStorage.setItem(ENABLED_KEY, JSON.stringify([...enabled]));
      } catch {
        /* private mode: keep in memory */
      }
    },
    navigate,
    imageUrl: (s) => `${dataBase}${s.image_path}`,
  };
  return ctx;
}

/** Models in bundle order (stable) filtered to the enabled set. */
export function shownModels(ctx: Ctx): ModelSummary[] {
  return ctx.bundle.models.filter((m) => ctx.enabled.has(m.model_id));
}
