import { useEffect, useState } from "react";
import type { Bundle } from "./types";

export const DATA_BASE = "data/";

export type LoadState = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; bundle: Bundle };

export function useBundle(): LoadState {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  useEffect(() => {
    let alive = true;
    fetch(`${DATA_BASE}bundle.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`bundle.json: HTTP ${r.status}`);
        return r.json() as Promise<Bundle>;
      })
      .then((bundle) => {
        if (bundle.schema_version !== "1.0.0") throw new Error(`Unsupported bundle schema ${bundle.schema_version}`);
        // Stable model order = slot order (color follows the model, never its rank).
        if (alive) setState({ status: "ready", bundle });
      })
      .catch((e: unknown) => alive && setState({ status: "error", message: e instanceof Error ? e.message : String(e) }));
    return () => {
      alive = false;
    };
  }, []);
  return state;
}

export const imageUrl = (path: string) => `${DATA_BASE}${path}`;
