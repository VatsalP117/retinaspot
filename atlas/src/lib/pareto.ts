export interface ParetoPoint {
  id: string;
  latency: number; // lower is better
  accuracy: number; // higher is better
}

/** Non-dominated points, sorted by latency (fastest first). */
export function paretoFrontier<T extends ParetoPoint>(points: readonly T[]): T[] {
  const sorted = [...points].sort((a, b) => a.latency - b.latency || b.accuracy - a.accuracy);
  const front: T[] = [];
  let best = -Infinity;
  for (const p of sorted) {
    if (p.accuracy > best) {
      front.push(p);
      best = p.accuracy;
    }
  }
  return front;
}
