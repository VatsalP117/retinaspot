import "./style.css";
import type { RetinaSpotAtlasDataBundle } from "./generated/bundle.ts";
import type { Theme } from "./lib/colors.ts";
import { type Ctx, makeCtx, type View, type ViewFn } from "./store.ts";
import { h, hideTip } from "./ui.ts";
import { arenaView } from "./views/arena.ts";
import { exploreView } from "./views/explore.ts";
import { frontierView } from "./views/frontier.ts";
import { leaderboardView } from "./views/leaderboard.ts";

const ROUTES: ReadonlyArray<{ path: string; label: string; view: ViewFn }> = [
  { path: "explore", label: "Explore", view: exploreView },
  { path: "leaderboard", label: "Leaderboard", view: leaderboardView },
  { path: "frontier", label: "Frontier & drift", view: frontierView },
  { path: "arena", label: "Speed-click arena", view: arenaView },
];

const DATA_BASE = `${import.meta.env.BASE_URL}data/`;
const app = document.getElementById("app") as HTMLDivElement;

function currentTheme(): Theme {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

function parseHash(): { path: string; params: URLSearchParams } {
  const raw = location.hash.replace(/^#\/?/, "");
  const [path = "", query = ""] = raw.split("?");
  return { path: ROUTES.some((r) => r.path === path) ? path : "explore", params: new URLSearchParams(query) };
}

function navigate(path: string, params: Record<string, string | undefined> = {}): void {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") q.set(k, v);
  const qs = q.toString();
  const next = `#/${path}${qs ? `?${qs}` : ""}`;
  if (location.hash === next) render();
  else location.hash = next;
}

let ctx: Ctx | null = null;
let current: View | null = null;
let currentPath = "";
const main = h("main", { class: "mx-auto w-full max-w-[1600px] px-3 pb-10 sm:px-5" });
const nav = h("nav", { class: "flex gap-1 overflow-x-auto", "aria-label": "Views" });
const meta = h("span", { class: "num hidden text-[11px] text-ink-3 lg:inline" });

function themeButton(): HTMLButtonElement {
  const btn = h("button", {
    class: "chip",
    type: "button",
    title: "Toggle light / dark",
    "aria-label": "Toggle light or dark theme",
  });
  const label = () => {
    btn.textContent = currentTheme() === "dark" ? "Light" : "Dark";
  };
  label();
  btn.addEventListener("click", () => {
    const next: Theme = currentTheme() === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("rs-theme", next);
    } catch {
      /* ignore */
    }
    label();
    if (ctx) {
      ctx.theme = next;
      render(true);
    }
  });
  return btn;
}

function header(): HTMLElement {
  return h(
    "header",
    {
      class:
        "sticky top-0 z-20 mb-4 border-b border-line bg-page/90 backdrop-blur supports-[backdrop-filter]:bg-page/75",
    },
    h(
      "div",
      { class: "mx-auto flex max-w-[1600px] items-center gap-3 px-3 py-2.5 sm:gap-5 sm:px-5" },
      h(
        "a",
        { href: "#/explore", class: "flex flex-none items-center gap-2 text-sm font-semibold tracking-tight" },
        logo(),
        h("span", {}, "RetinaSpot ", h("span", { class: "font-normal text-ink-2" }, "Atlas")),
      ),
      nav,
      h("div", { class: "ml-auto flex flex-none items-center gap-3" }, meta, themeButton()),
    ),
  );
}

function logo(): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 32 32");
  svg.setAttribute("width", "18");
  svg.setAttribute("height", "18");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML =
    '<circle cx="16" cy="16" r="8.5" fill="none" stroke="var(--focus)" stroke-width="2.5"/>' +
    '<path d="M16 2v8M16 22v8M2 16h8M22 16h8" stroke="var(--ink)" stroke-width="2.5" stroke-linecap="round"/>';
  return svg;
}

function renderNav(active: string): void {
  nav.replaceChildren(
    ...ROUTES.map((r) =>
      h(
        "a",
        {
          href: `#/${r.path}`,
          class: `whitespace-nowrap rounded-md px-2.5 py-1.5 text-[13px] transition-colors ${
            r.path === active ? "bg-raised text-ink" : "text-ink-2 hover:text-ink"
          }`,
          "aria-current": r.path === active ? "page" : null,
        },
        r.label,
      ),
    ),
  );
}

function render(force = false): void {
  if (!ctx) return;
  const { path, params } = parseHash();
  renderNav(path);
  hideTip();
  // Views keep their own state across hash changes of the same path (e.g. selection);
  // re-create only on path change or forced refresh (theme switch).
  if (current && path === currentPath && !force && current.el.dataset.keepAlive === "1") {
    current.el.dispatchEvent(new CustomEvent("rs:params", { detail: params }));
    return;
  }
  current?.dispose?.();
  const route = ROUTES.find((r) => r.path === path) ?? ROUTES[0];
  if (!route) return;
  current = route.view(ctx, params);
  currentPath = path;
  main.replaceChildren(current.el);
  document.title = `${route.label}: RetinaSpot Atlas`;
}

function emptyState(err: unknown): HTMLElement {
  return h(
    "div",
    { class: "panel mx-auto mt-16 max-w-xl p-6 text-sm leading-6" },
    h("h1", { class: "mb-2 text-base font-semibold" }, "No Atlas data yet"),
    h(
      "p",
      { class: "text-ink-2" },
      "The Atlas reads a static bundle from ",
      h("code", { class: "num" }, "public/data/bundle.json"),
      ". Build one from cached eval results (no model calls):",
    ),
    h(
      "pre",
      { class: "num mt-3 overflow-x-auto rounded-md bg-raised p-3 text-xs" },
      "uv run retinaspot build-atlas-data --split dev \\\n  --results results --out atlas/public/data",
    ),
    h("p", { class: "mt-3 text-xs text-ink-3" }, String(err)),
  );
}

async function boot(): Promise<void> {
  app.replaceChildren(header(), main);
  renderNav(parseHash().path);
  main.append(h("p", { class: "mt-16 text-center text-sm text-ink-2" }, "Loading bundle…"));
  try {
    const res = await fetch(`${DATA_BASE}bundle.json`);
    if (!res.ok) throw new Error(`GET ${DATA_BASE}bundle.json -> HTTP ${res.status}`);
    const bundle = (await res.json()) as RetinaSpotAtlasDataBundle;
    ctx = makeCtx(bundle, DATA_BASE, currentTheme(), navigate);
    meta.textContent = `${bundle.dataset_version} · ${bundle.samples.length} tasks · ${bundle.models.length} models`;
    addEventListener("hashchange", () => render());
    render();
  } catch (err) {
    main.replaceChildren(emptyState(err));
  }
}

void boot();
