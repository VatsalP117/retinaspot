import { useEffect, useState } from "react";

export type View = "explore" | "leaderboard" | "frontier" | "arena";
export const VIEWS: { id: View; label: string }[] = [
  { id: "explore", label: "Crosshair" },
  { id: "leaderboard", label: "Slices" },
  { id: "frontier", label: "Frontier" },
  { id: "arena", label: "Arena" },
];

export interface Route {
  view: View;
  params: URLSearchParams;
}

function parse(): Route {
  const [path = "", query = ""] = window.location.hash.replace(/^#\/?/, "").split("?");
  const view = (VIEWS.find((v) => v.id === path)?.id ?? "explore") as View;
  return { view, params: new URLSearchParams(query) };
}

export function useRoute(): Route {
  const [route, setRoute] = useState(parse);
  useEffect(() => {
    const on = () => setRoute(parse());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}

export function href(view: View, params?: Record<string, string>): string {
  const q = params ? new URLSearchParams(params).toString() : "";
  return `#/${view}${q ? `?${q}` : ""}`;
}
