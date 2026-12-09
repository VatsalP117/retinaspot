import { useEffect, useMemo, useRef, useState } from "react";
import { useThemeName } from "../App";
import { Loupe } from "../components/Loupe";
import { ModelKey, StatusMark } from "../components/bits";
import { Viewer, type ViewerHandle, type ViewerModel } from "../components/Viewer";
import { modelColor } from "../lib/colors";
import { QUICK_FILTERS, filterSamples, type FilterState, type QuickFilter } from "../lib/filters";
import { fmtMs, fmtPt } from "../lib/format";
import { href } from "../lib/route";
import { TAGS, type Bundle, type Tag } from "../lib/types";

const PAGE = 150;

export function Explorer({ bundle, params }: { bundle: Bundle; params: URLSearchParams }) {
  const theme = useThemeName();
  const presentTags = useMemo(() => TAGS.filter((t) => bundle.samples.some((s) => s.tags.includes(t))), [bundle]);
  const [filter, setFilter] = useState<FilterState>(() => ({
    query: "",
    tags: (params.get("tag") ? [params.get("tag")] : []) as Tag[],
    quick: null,
    missedBy: params.get("missedBy"),
    models: bundle.models.map((m) => m.model_id),
  }));
  const [shown, setShown] = useState(PAGE);
  const [focused, setFocused] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const viewer = useRef<ViewerHandle>(null);

  // Keep route-driven filters in sync when navigating from other views.
  useEffect(() => {
    setFilter((f) => ({ ...f, missedBy: params.get("missedBy"), tags: (params.get("tag") ? [params.get("tag")] : f.tags) as Tag[] }));
  }, [params]);

  const results = useMemo(() => filterSamples(bundle, filter), [bundle, filter]);
  const [selectedId, setSelectedId] = useState<string | null>(params.get("id"));
  const selected = results.find((s) => s.id === selectedId) ?? results[0] ?? null;
  const index = selected ? results.indexOf(selected) : -1;

  const vmodels: ViewerModel[] = useMemo(
    () =>
      selected
        ? bundle.models
            .filter((m) => filter.models.includes(m.model_id))
            .map((m) => ({
              id: m.model_id,
              name: m.display_name,
              color: modelColor(m, theme),
              pred: bundle.predictions_by_sample[selected.id]?.[m.model_id],
            }))
        : [],
    [bundle, selected, filter.models, theme],
  );

  const step = (d: number) => {
    if (!results.length) return;
    const next = results[(index + d + results.length) % results.length]!;
    setSelectedId(next.id);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === "j" || e.key === "ArrowDown") step(1);
      else if (e.key === "k" || e.key === "ArrowUp") step(-1);
      else if (e.key === "z") viewer.current?.zoomToTarget();
      else if (e.key === "0") viewer.current?.fit();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const toggleTag = (t: Tag) =>
    setFilter((f) => ({ ...f, tags: f.tags.includes(t) ? f.tags.filter((x) => x !== t) : [...f.tags, t] }));
  const setQuick = (q: QuickFilter) => setFilter((f) => ({ ...f, quick: f.quick === q ? null : q }));
  const toggleModel = (id: string) =>
    setFilter((f) => ({
      ...f,
      models: f.models.includes(id) ? f.models.filter((x) => x !== id) : [...f.models, id],
    }));
  const missedByModel = bundle.models.find((m) => m.model_id === filter.missedBy);
  const highlight = hovered ?? focused;

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 lg:flex-none lg:h-[calc(100dvh-3rem)] lg:grid-cols-[300px_minmax(0,1fr)_340px] lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden">
      {/* Filters + task list */}
      <aside className="flex min-h-0 flex-col border-ring lg:border-r" aria-label="Tasks">
        <div className="flex flex-col gap-3 border-b border-ring p-3">
          <input
            type="search"
            value={filter.query}
            onChange={(e) => setFilter((f) => ({ ...f, query: e.target.value }))}
            placeholder="Search instructions, ids, apps"
            aria-label="Search tasks"
            className="h-8 rounded-md border border-ring bg-surface px-2.5 text-sm placeholder:text-ink-3"
          />
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Quick filters">
            {QUICK_FILTERS.map((q) => (
              <button key={q.id} type="button" className="chip" aria-pressed={filter.quick === q.id} title={q.hint} onClick={() => setQuick(q.id)}>
                {q.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Tags">
            {presentTags.map((t) => (
              <button key={t} type="button" className="chip num" aria-pressed={filter.tags.includes(t)} onClick={() => toggleTag(t)}>
                {t}
              </button>
            ))}
          </div>
          {missedByModel && (
            <div className="flex items-center justify-between rounded-md bg-surface-2 px-2.5 py-1.5 text-xs">
              <span>
                Misses of <b className="font-medium">{missedByModel.display_name}</b>
              </span>
              <a href={href("explore")} className="text-ink-2 underline">
                Clear
              </a>
            </div>
          )}
          <div className="num text-xs text-ink-2" aria-live="polite">
            {results.length} of {bundle.samples.length} tasks
          </div>
        </div>
        <ol className="hidden min-h-0 flex-1 overflow-y-auto lg:block">
          {results.slice(0, shown).map((s) => {
            const by = bundle.predictions_by_sample[s.id] ?? {};
            return (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(s.id)}
                  aria-current={s.id === selected?.id}
                  className="flex w-full flex-col gap-1 border-b border-ring px-3 py-2 text-left hover:bg-surface aria-[current=true]:bg-surface-2"
                >
                  <span className="line-clamp-2 text-[13px] leading-snug">{s.instruction}</span>
                  <span className="flex items-center gap-2">
                    <span className="num text-[11px] text-ink-3">{s.id}</span>
                    <span className="ml-auto flex gap-1" aria-label="Model results">
                      {bundle.models
                        .filter((m) => filter.models.includes(m.model_id))
                        .map((m) => (
                          <StatusMark key={m.model_id} hit={by[m.model_id]?.hit_box ?? false} color={modelColor(m, theme)} title={m.display_name} />
                        ))}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
          {results.length > shown && (
            <li className="p-3">
              <button type="button" className="chip w-full justify-center" onClick={() => setShown((n) => n + PAGE)}>
                Show {Math.min(PAGE, results.length - shown)} more
              </button>
            </li>
          )}
        </ol>
      </aside>

      {/* Viewer */}
      <section className="flex min-h-[60vh] flex-col lg:min-h-0" aria-label="Screenshot">
        {selected ? (
          <>
            <div className="flex flex-wrap items-center gap-2 border-b border-ring px-3 py-2">
              <button type="button" className="chip" onClick={() => step(-1)} aria-label="Previous task (k)">
                ←
              </button>
              <button type="button" className="chip" onClick={() => step(1)} aria-label="Next task (j)">
                →
              </button>
              <span className="num text-xs text-ink-2">
                {index + 1}/{results.length}
              </span>
              <p className="order-first w-full min-w-0 text-sm font-medium sm:order-none sm:w-auto sm:flex-1 sm:truncate" title={selected.instruction}>
                {selected.instruction}
              </p>
              <div className="ml-auto flex gap-1">
                <button type="button" className="chip" onClick={() => viewer.current?.zoomBy(1 / 1.5)} aria-label="Zoom out">
                  −
                </button>
                <button type="button" className="chip" onClick={() => viewer.current?.zoomBy(1.5)} aria-label="Zoom in">
                  +
                </button>
                <button type="button" className="chip" onClick={() => viewer.current?.zoomToTarget()} title="Zoom to target (z)">
                  Target
                </button>
                <button type="button" className="chip" onClick={() => viewer.current?.fit()} title="Fit (0)">
                  Fit
                </button>
              </div>
            </div>
            <div className="relative min-h-0 flex-1">
              <Viewer sample={selected} models={vmodels} focused={highlight} onHover={setHovered} handle={viewer} />
            </div>
          </>
        ) : (
          <div className="m-auto p-8 text-sm text-ink-2">No tasks match these filters.</div>
        )}
      </section>

      {/* Details */}
      <aside className="flex min-h-0 flex-col gap-4 overflow-y-auto border-ring p-4 lg:border-l" aria-label="Task details">
        <div className="flex flex-col gap-2">
          <span className="label">Models</span>
          <ul className="flex flex-col gap-1">
            {bundle.models.map((m) => {
              const on = filter.models.includes(m.model_id);
              const p = selected ? bundle.predictions_by_sample[selected.id]?.[m.model_id] : undefined;
              return (
                <li
                  key={m.model_id}
                  className="flex items-center gap-2 rounded-md px-1.5 py-1 text-sm hover:bg-surface aria-[current=true]:bg-surface-2"
                  aria-current={focused === m.model_id}
                  onMouseEnter={() => on && setHovered(m.model_id)}
                  onMouseLeave={() => setHovered(null)}
                >
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() => toggleModel(m.model_id)}
                    aria-label={`Show ${m.display_name}`}
                    style={{ accentColor: modelColor(m, theme) }}
                  />
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    onClick={() => setFocused((f) => (f === m.model_id ? null : m.model_id))}
                  >
                    <ModelKey model={m} />
                    <span className="truncate">{m.display_name}</span>
                  </button>
                  {p && on && (
                    <span className="num flex items-center gap-1.5 text-xs text-ink-2">
                      <StatusMark hit={p.hit_box} />
                      {p.hit_box ? "hit" : p.miss_edge_pt == null ? p.parse_status.replace("_", " ") : fmtPt(p.miss_edge_pt)}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>

        {selected && (
          <>
            <Loupe sample={selected} models={vmodels} focused={highlight} />
            <div className="flex flex-col gap-2 text-sm">
              <span className="label">Task</span>
              <p>{selected.instruction}</p>
              <dl className="num grid grid-cols-[88px_1fr] gap-x-2 gap-y-1 text-xs">
                <dt className="text-ink-2">id</dt>
                <dd>{selected.id}</dd>
                <dt className="text-ink-2">app</dt>
                <dd>
                  {selected.app_name} · {selected.theme}
                </dd>
                <dt className="text-ink-2">target</dt>
                <dd className="break-words">
                  {selected.target.role}
                  {selected.target.label ? ` “${selected.target.label}”` : ""}
                </dd>
                <dt className="text-ink-2">box (pt)</dt>
                <dd>{selected.target.bbox_logical.map((v) => Math.round(v)).join(", ")}</dd>
                <dt className="text-ink-2">area</dt>
                <dd>{Math.round(selected.target.area_pt2)} pt²</dd>
                <dt className="text-ink-2">screen</dt>
                <dd>
                  {selected.screen.logical_w}×{selected.screen.logical_h} pt @{selected.screen.scale_factor}×
                </dd>
              </dl>
              <div className="flex flex-wrap gap-1">
                {selected.tags.map((t) => (
                  <span key={t} className="num rounded bg-surface-2 px-1.5 py-0.5 text-[11px] text-ink-2">
                    {t}
                  </span>
                ))}
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <span className="label">Raw outputs</span>
              {vmodels.map((m) => (
                <details key={m.id} className="rounded-md border border-ring text-xs">
                  <summary className="flex cursor-pointer items-center gap-2 px-2 py-1.5">
                    <span className="h-2 w-2 rounded-full" style={{ background: m.color }} />
                    <span className="truncate">{m.name}</span>
                    <span className="num ml-auto text-ink-2">{fmtMs(m.pred?.latency_ms)}</span>
                  </summary>
                  <pre className="num border-t border-ring px-2 py-1.5 break-words whitespace-pre-wrap text-ink-2">
                    {m.pred?.raw_output ?? "—"}
                    {"\n"}status: {m.pred?.parse_status ?? "—"}
                  </pre>
                </details>
              ))}
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
