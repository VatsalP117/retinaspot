import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useThemeName } from "../App";
import { ModelKey } from "../components/bits";
import { ARENA_ROUNDS, ARENA_SECONDS, pickArenaSamples, scoreClick, summarize, type ArenaRound } from "../lib/arena";
import { modelColor } from "../lib/colors";
import { imageUrl } from "../lib/data";
import { fmtMs, fmtPt } from "../lib/format";
import { href } from "../lib/route";
import type { Bundle, Sample } from "../lib/types";

type Phase = "intro" | "play" | "done";
const FEEDBACK_MS = 600;

export function Arena({ bundle, params }: { bundle: Bundle; params: URLSearchParams }) {
  const urlSeed = Number(params.get("seed"));
  const [seed, setSeed] = useState(() => (Number.isFinite(urlSeed) && urlSeed > 0 ? urlSeed : 1 + Math.floor(Math.random() * 99999)));
  const samples = useMemo(() => pickArenaSamples(bundle.samples, seed, ARENA_ROUNDS), [bundle, seed]);
  const [phase, setPhase] = useState<Phase>("intro");
  const [rounds, setRounds] = useState<ArenaRound[]>([]);

  // Warm the image cache so round load time doesn't count against the player.
  useEffect(() => {
    for (const s of samples) new Image().src = imageUrl(s.image_path);
  }, [samples]);

  const start = () => {
    setRounds([]);
    setPhase("play");
  };
  const again = () => {
    setSeed(1 + Math.floor(Math.random() * 99999));
    setRounds([]);
    setPhase("intro");
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 p-4 sm:p-6">
      {phase === "intro" && (
        <div className="m-auto flex max-w-lg flex-col items-start gap-4">
          <span className="label">Human vs. VLM</span>
          <h1 className="text-2xl font-semibold tracking-tight">Speed-click arena</h1>
          <p className="text-ink-2">
            {ARENA_ROUNDS} tasks from the benchmark, {ARENA_SECONDS} seconds in total. Read the instruction, click the
            target. You are scored exactly like the models: a hit means your click landed inside the ground-truth box.
          </p>
          <ul className="num flex flex-col gap-1 text-sm text-ink-2">
            <li>• same screenshots and instructions the models saw</li>
            <li>• your time counts from when each screenshot appears</li>
            <li>• seed {seed} — share the link to race the same set</li>
          </ul>
          <button type="button" onClick={start} className="rounded-md bg-ink px-4 py-2 text-sm font-medium text-plane hover:opacity-90">
            Start
          </button>
        </div>
      )}
      {phase === "play" && (
        <Play
          samples={samples}
          onDone={(r) => {
            setRounds(r);
            setPhase("done");
          }}
        />
      )}
      {phase === "done" && <Results bundle={bundle} samples={samples} rounds={rounds} seed={seed} onAgain={again} />}
    </div>
  );
}

function Play({ samples, onDone }: { samples: Sample[]; onDone: (r: ArenaRound[]) => void }) {
  const [i, setI] = useState(0);
  const [rounds, setRounds] = useState<ArenaRound[]>([]);
  const [feedback, setFeedback] = useState<ArenaRound | null>(null);
  const [left, setLeft] = useState(ARENA_SECONDS * 1000);
  const shownAt = useRef<number | null>(null);
  const deadline = useRef(performance.now() + ARENA_SECONDS * 1000);
  const finished = useRef(false);
  const sample = samples[i];

  const finish = useCallback(
    (done: ArenaRound[]) => {
      if (finished.current) return;
      finished.current = true;
      // Unplayed rounds count as timeouts.
      const rest = samples.slice(done.length).map((s) => scoreClick(s, { sampleId: s.id, point: null, reactionMs: null }));
      onDone([...done, ...rest]);
    },
    [samples, onDone],
  );

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const ms = Math.max(0, deadline.current - performance.now());
      setLeft(ms);
      if (ms <= 0) finish(rounds);
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [finish, rounds]);

  const onClick = (e: React.MouseEvent<HTMLImageElement>) => {
    if (!sample || feedback || shownAt.current == null) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * sample.screen.logical_w;
    const y = ((e.clientY - rect.top) / rect.height) * sample.screen.logical_h;
    const r = scoreClick(sample, { sampleId: sample.id, point: [x, y], reactionMs: Math.round(performance.now() - shownAt.current) });
    const next = [...rounds, r];
    setRounds(next);
    setFeedback(r);
    window.setTimeout(() => {
      setFeedback(null);
      shownAt.current = null;
      if (next.length >= samples.length) finish(next);
      else setI(next.length);
    }, FEEDBACK_MS);
  };

  if (!sample) return null;
  const [x1, y1, x2, y2] = sample.target.bbox_logical;
  const W = sample.screen.logical_w;
  const H = sample.screen.logical_h;
  const pct = (v: number, d: number) => `${(v / d) * 100}%`;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="num text-sm text-ink-2">
          {i + 1}/{samples.length}
        </span>
        <p className="min-w-0 flex-1 text-base font-medium sm:text-lg">{sample.instruction}</p>
        <span className="num text-lg tabular-nums" aria-live="off">
          {(left / 1000).toFixed(1)}s
        </span>
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label="Time left" aria-valuemin={0} aria-valuemax={ARENA_SECONDS} aria-valuenow={Math.round(left / 1000)}>
        <div className="h-full bg-ink-2" style={{ width: `${(left / (ARENA_SECONDS * 1000)) * 100}%` }} />
      </div>
      <div className="relative mx-auto w-fit select-none overflow-hidden rounded-md border border-ring bg-black">
        <img
          key={sample.id}
          src={imageUrl(sample.image_path)}
          alt="Screenshot: find the target described above"
          draggable={false}
          onLoad={() => (shownAt.current = performance.now())}
          onClick={onClick}
          className="block h-auto max-h-[72vh] w-auto max-w-full cursor-crosshair"
        />
        {feedback?.point && (
          <div className="pointer-events-none absolute inset-0">
            <div
              className="absolute rounded-sm"
              style={{
                left: pct(x1, W),
                top: pct(y1, H),
                width: pct(x2 - x1, W),
                height: pct(y2 - y1, H),
                outline: "1.5px solid var(--gt)",
                boxShadow: "0 0 0 3px var(--gt-halo)",
              }}
            />
            <div
              className="absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
              style={{
                left: pct(feedback.point[0], W),
                top: pct(feedback.point[1], H),
                borderColor: feedback.hit ? "var(--good)" : "var(--bad)",
                background: "rgba(0,0,0,.35)",
              }}
            />
            <span className="num absolute top-3 left-3 rounded bg-black/80 px-2 py-1 text-sm text-white">
              {feedback.hit ? "✓ Hit" : `✗ Miss · ${fmtPt(feedback.missEdgePt)}`} · {fmtMs(feedback.reactionMs)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

function Results({
  bundle,
  samples,
  rounds,
  seed,
  onAgain,
}: {
  bundle: Bundle;
  samples: Sample[];
  rounds: ArenaRound[];
  seed: number;
  onAgain: () => void;
}) {
  const theme = useThemeName();
  const sum = useMemo(() => summarize(bundle, samples, rounds), [bundle, samples, rounds]);
  const ranked = useMemo(
    () =>
      [
        { id: "you", name: "You", hits: sum.you.hits, ms: sum.you.medianMs, color: "var(--ink)", you: true, local: true },
        ...sum.models.map((m) => ({ id: m.id, name: m.name, hits: m.hits, ms: m.medianMs, color: modelColor(m, theme), you: false, local: m.local })),
      ].sort((a, b) => b.hits - a.hits || (a.ms ?? Infinity) - (b.ms ?? Infinity)),
    [sum, theme],
  );
  const place = ranked.findIndex((r) => r.you) + 1;
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = canvas.current;
    if (c) drawShareCard(c, sum.you, ranked, sum.total, seed, theme);
  }, [sum, ranked, seed, theme]);

  const download = () => {
    const c = canvas.current;
    if (!c) return;
    const a = document.createElement("a");
    a.href = c.toDataURL("image/png");
    a.download = `retinaspot-arena-${seed}.png`;
    a.click();
  };
  const shareUrl = `${window.location.origin}${window.location.pathname}${href("arena", { seed: String(seed) })}`;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex flex-col gap-4">
        <span className="label">Result · seed {seed}</span>
        <h1 className="text-2xl font-semibold tracking-tight">
          {sum.you.hits}/{sum.total} hits · #{place} of {ranked.length}
        </h1>
        <p className="text-ink-2">
          Median reaction {fmtMs(sum.you.medianMs)}
          {sum.you.medianMissPt != null && sum.you.medianMissPt > 0 ? ` · median miss ${fmtPt(sum.you.medianMissPt)}` : ""}. Models are
          scored on the same {sum.total} tasks.
        </p>
        <table className="w-full text-sm">
          <caption className="sr-only">You compared with each model on the same tasks</caption>
          <thead>
            <tr className="border-b border-ring text-left">
              <th scope="col" className="label py-2 font-normal">
                Clicker
              </th>
              <th scope="col" className="label py-2 text-right font-normal">
                Hits
              </th>
              <th scope="col" className="label py-2 text-right font-normal">
                Median time
              </th>
            </tr>
          </thead>
          <tbody>
            {ranked.map((r) => (
              <tr key={r.id} className={`border-b border-ring last:border-0 ${r.you ? "font-medium" : ""}`}>
                <th scope="row" className="py-2 text-left font-[inherit]">
                  <span className="flex items-center gap-2">
                    {r.you ? (
                      <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true">
                        <circle cx="8" cy="8" r="5" fill="none" stroke="currentColor" strokeWidth="2" />
                        <circle cx="8" cy="8" r="1.5" fill="currentColor" />
                      </svg>
                    ) : (
                      <ModelKey model={bundle.models.find((m) => m.model_id === r.id)!} />
                    )}
                    {r.name}
                  </span>
                </th>
                <td className="num py-2 text-right">
                  {r.hits}/{sum.total}
                </td>
                <td className="num py-2 text-right text-ink-2">{fmtMs(r.ms)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={onAgain} className="rounded-md bg-ink px-4 py-2 text-sm font-medium text-plane hover:opacity-90">
            Play a new set
          </button>
          <button type="button" onClick={download} className="chip h-9 px-4">
            Download share card
          </button>
          <button type="button" onClick={() => void navigator.clipboard?.writeText(shareUrl)} className="chip h-9 px-4">
            Copy challenge link
          </button>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <span className="label">Share card</span>
        <canvas ref={canvas} className="h-auto w-full rounded-md border border-ring" role="img" aria-label={`Share card: you hit ${sum.you.hits} of ${sum.total}`} />
        <ol className="mt-2 flex flex-col gap-1 text-xs text-ink-2">
          {rounds.map((r, k) => (
            <li key={r.sampleId} className="num flex gap-2">
              <span className="w-5 text-ink-3">{k + 1}</span>
              <span className="w-14 flex-none whitespace-nowrap">{r.hit ? "✓ hit" : r.point ? "✗ miss" : "– time"}</span>
              <span className="min-w-0 flex-1 truncate">{samples[k]?.instruction}</span>
              <span>{fmtMs(r.reactionMs)}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

type Ranked = { id: string; name: string; hits: number; ms: number | null; color: string; you: boolean; local: boolean };

function drawShareCard(
  c: HTMLCanvasElement,
  you: { hits: number; medianMs: number | null },
  ranked: Ranked[],
  total: number,
  seed: number,
  theme: "dark" | "light",
) {
  const W = 1200;
  const H = 630;
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d");
  if (!ctx) return;
  const css = getComputedStyle(document.documentElement);
  const v = (n: string) => css.getPropertyValue(n).trim();
  const ink = v("--ink");
  const ink2 = v("--ink-2");
  const mono = 'ui-monospace, "SF Mono", Menlo, "DejaVu Sans Mono", monospace';
  const sans = 'system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillStyle = v("--plane");
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = ink2;
  ctx.font = `500 22px ${sans}`;
  ctx.fillText("RETINASPOT · HUMAN VS. VLM", 64, 80);
  ctx.fillStyle = ink;
  ctx.font = `600 84px ${mono}`;
  ctx.fillText(`${you.hits}/${total}`, 64, 190);
  ctx.font = `400 28px ${sans}`;
  ctx.fillStyle = ink2;
  ctx.fillText(`hits in ${ARENA_SECONDS}s · median ${fmtMs(you.medianMs)}`, 64, 236);

  const top = 300;
  const rowH = Math.min(44, (H - top - 60) / ranked.length);
  const barX = 360;
  const barW = W - barX - 160;
  ranked.forEach((r, k) => {
    const y = top + k * rowH;
    ctx.fillStyle = r.you ? ink : ink2;
    ctx.font = `${r.you ? 600 : 400} 22px ${sans}`;
    const name = r.name.length > 22 ? `${r.name.slice(0, 21)}…` : r.name;
    ctx.fillText(name, 64, y + rowH * 0.62);
    ctx.fillStyle = v("--surface-2");
    ctx.fillRect(barX, y + rowH * 0.25, barW, rowH * 0.5);
    ctx.fillStyle = r.you ? ink : r.color.startsWith("var") ? ink : r.color;
    ctx.fillRect(barX, y + rowH * 0.25, (barW * r.hits) / total, rowH * 0.5);
    ctx.fillStyle = ink;
    ctx.font = `500 22px ${mono}`;
    ctx.fillText(`${r.hits}`, barX + barW + 16, y + rowH * 0.62);
    ctx.fillStyle = ink2;
    ctx.fillText(fmtMs(r.ms), barX + barW + 56, y + rowH * 0.62);
  });
  ctx.fillStyle = ink2;
  ctx.font = `400 18px ${mono}`;
  ctx.fillText(`seed ${seed} · ${theme}`, 64, H - 28);
}
