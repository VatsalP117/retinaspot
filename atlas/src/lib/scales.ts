export interface Scale {
  (v: number): number;
  ticks: number[];
}

export function linearScale(d0: number, d1: number, r0: number, r1: number, count = 5): Scale {
  const f = ((v: number) => r0 + ((v - d0) / (d1 - d0 || 1)) * (r1 - r0)) as Scale;
  f.ticks = niceTicks(d0, d1, count);
  return f;
}

/** Log10 scale; ticks at 1-2-5 steps inside the domain. */
export function logScale(d0: number, d1: number, r0: number, r1: number): Scale {
  const l0 = Math.log10(d0);
  const l1 = Math.log10(d1);
  const f = ((v: number) => r0 + ((Math.log10(v) - l0) / (l1 - l0 || 1)) * (r1 - r0)) as Scale;
  const ticks: number[] = [];
  for (let e = Math.floor(l0); e <= Math.ceil(l1); e++) {
    for (const m of [1, 2, 5]) {
      const t = m * 10 ** e;
      if (t >= d0 * 0.999 && t <= d1 * 1.001) ticks.push(t);
    }
  }
  f.ticks = ticks;
  return f;
}

export function niceTicks(d0: number, d1: number, count = 5): number[] {
  const span = d1 - d0;
  if (!(span > 0)) return [d0];
  const raw = span / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 2.5, 5, 10].find((m) => m * mag >= raw) ?? 10) * mag;
  const out: number[] = [];
  for (let t = Math.ceil(d0 / step) * step; t <= d1 + step * 1e-9; t += step) {
    out.push(Number(t.toFixed(10)));
  }
  return out;
}

/** Log-scale domain padded to whole 1-2-5 steps around the data. */
export function logDomain(values: readonly number[]): [number, number] {
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const steps = [1, 2, 5, 10];
  const down = (v: number) => {
    const e = 10 ** Math.floor(Math.log10(v));
    return ([...steps].reverse().find((m) => m * e <= v) ?? 1) * e;
  };
  const up = (v: number) => {
    const e = 10 ** Math.floor(Math.log10(v));
    return (steps.find((m) => m * e >= v) ?? 10) * e;
  };
  return [down(lo * 0.8), up(hi * 1.25)];
}
