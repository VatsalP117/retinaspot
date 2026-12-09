import { useThemeName } from "../App";
import { modelColor } from "../lib/colors";
import type { ModelSummary } from "../lib/types";

/**
 * Identity key for a model: color swatch + shape (circle = local/private,
 * diamond = cloud). Shape is the secondary encoding so identity is never color alone.
 */
export function ModelKey({ model, size = 10 }: { model: Pick<ModelSummary, "color" | "local_private">; size?: number }) {
  const theme = useThemeName();
  const c = modelColor(model, theme);
  return (
    <svg width={size + 2} height={size + 2} viewBox="-1 -1 12 12" aria-hidden="true" className="flex-none">
      {model.local_private ? (
        <circle cx="5" cy="5" r="4.5" fill={c} />
      ) : (
        <rect x="1.2" y="1.2" width="7.6" height="7.6" transform="rotate(45 5 5)" fill={c} />
      )}
    </svg>
  );
}

/** Hit / miss mark: icon carries the meaning, so it never relies on color. */
export function StatusMark({ hit, color, title }: { hit: boolean; color?: string; title?: string }) {
  const label = `${title ? `${title}: ` : ""}${hit ? "hit" : "miss"}`;
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" role="img" aria-label={label} className="flex-none">
      <title>{label}</title>
      {hit ? (
        <circle cx="6" cy="6" r="4.5" fill={color ?? "var(--good)"} />
      ) : (
        <circle cx="6" cy="6" r="4" fill="none" stroke={color ?? "var(--bad)"} strokeWidth="1.5" strokeDasharray="2 1.6" />
      )}
    </svg>
  );
}

export function Delta({ value, unit = "", digits = 1 }: { value: number; unit?: string; digits?: number }) {
  const up = value > 0.05;
  const down = value < -0.05;
  return (
    <span className={`num inline-flex items-center gap-0.5 ${up ? "text-good" : down ? "text-bad" : "text-ink-2"}`}>
      <span aria-hidden="true">{up ? "▲" : down ? "▼" : "•"}</span>
      <span className="sr-only">{up ? "up" : down ? "down" : "unchanged"}</span>
      {Math.abs(value).toFixed(digits)}
      {unit}
    </span>
  );
}
