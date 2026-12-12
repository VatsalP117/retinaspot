// Point/box geometry in logical points; mirrors eval/metrics.py exactly so human
// Arena clicks are scored with the same rules as model predictions.
export type Box = readonly [number, number, number, number];

export function edgeDistance(px: number, py: number, box: Box): number {
  const [x1, y1, x2, y2] = box;
  const dx = Math.max(x1 - px, 0, px - x2);
  const dy = Math.max(y1 - py, 0, py - y2);
  return Math.hypot(dx, dy);
}

/** Closest point of the box to (px, py): where a leader line should land. */
export function nearestOnBox(px: number, py: number, box: Box): [number, number] {
  const [x1, y1, x2, y2] = box;
  return [Math.min(Math.max(px, x1), x2), Math.min(Math.max(py, y1), y2)];
}

export function center(box: Box): [number, number] {
  return [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2];
}

export function scoreClick(px: number, py: number, box: Box) {
  const edge = edgeDistance(px, py, box);
  const [cx, cy] = center(box);
  return { hit: edge === 0, edgePt: edge, centerPt: Math.hypot(px - cx, py - cy) };
}
