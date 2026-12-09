import { createContext, useContext } from "react";
import type { ThemeName } from "./lib/colors";
import { useBundle } from "./lib/data";
import { VIEWS, href, useRoute } from "./lib/route";
import { useTheme } from "./lib/theme";
import type { Bundle } from "./lib/types";
import { Arena } from "./views/Arena";
import { Explorer } from "./views/Explorer";
import { Frontier } from "./views/Frontier";
import { Leaderboard } from "./views/Leaderboard";

const ThemeCtx = createContext<ThemeName>("dark");
export const useThemeName = () => useContext(ThemeCtx);

export function App() {
  const state = useBundle();
  const route = useRoute();
  const [theme, toggleTheme] = useTheme();

  return (
    <ThemeCtx.Provider value={theme}>
      <div className="flex min-h-full flex-col">
        <header className="sticky top-0 z-30 flex h-12 items-center gap-3 border-b border-ring bg-plane/95 px-3 backdrop-blur sm:gap-6 sm:px-5">
          <a href={href("explore")} className="flex items-center gap-2 font-semibold tracking-tight">
            <Reticle />
            <span className="hidden sm:inline">RetinaSpot</span>
            <span className="hidden text-ink-2 sm:inline">Atlas</span>
          </a>
          <nav className="flex gap-1 overflow-x-auto" aria-label="Views">
            {VIEWS.map((v) => (
              <a
                key={v.id}
                href={href(v.id)}
                aria-current={route.view === v.id ? "page" : undefined}
                className="rounded-md px-2.5 py-1.5 text-sm text-ink-2 hover:text-ink aria-[current=page]:bg-surface-2 aria-[current=page]:text-ink"
              >
                {v.label}
              </a>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            {state.status === "ready" && <DatasetBadge bundle={state.bundle} />}
            <button
              type="button"
              onClick={toggleTheme}
              className="chip"
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
            >
              {theme === "dark" ? "Dark" : "Light"}
            </button>
          </div>
        </header>
        <main className="flex min-h-0 flex-1 flex-col">
          {state.status === "loading" && <Centered>Loading bundle…</Centered>}
          {state.status === "error" && (
            <Centered>
              <p className="font-medium">Could not load the Atlas data.</p>
              <p className="mt-1 text-sm text-ink-2">{state.message}</p>
              <p className="mt-3 text-sm text-ink-2">
                Generate it with <code className="num">retinaspot build-atlas-data --out atlas/public/data</code>.
              </p>
            </Centered>
          )}
          {state.status === "ready" &&
            (route.view === "explore" ? (
              <Explorer bundle={state.bundle} params={route.params} />
            ) : route.view === "leaderboard" ? (
              <Leaderboard bundle={state.bundle} />
            ) : route.view === "frontier" ? (
              <Frontier bundle={state.bundle} />
            ) : (
              <Arena bundle={state.bundle} params={route.params} />
            ))}
        </main>
      </div>
    </ThemeCtx.Provider>
  );
}

function DatasetBadge({ bundle }: { bundle: Bundle }) {
  return (
    <span className="num hidden text-xs text-ink-2 md:inline">
      {bundle.dataset_version} · {bundle.samples.length} tasks · {bundle.models.length} models
    </span>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="m-auto max-w-md p-8 text-center">{children}</div>;
}

function Reticle() {
  return (
    <svg width="18" height="18" viewBox="0 0 16 16" aria-hidden="true" className="text-good">
      <circle cx="8" cy="8" r="5" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M8 0v5M8 11v5M0 8h5M11 8h5" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}
