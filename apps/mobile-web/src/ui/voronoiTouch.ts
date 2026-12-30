export interface RectBox {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export interface VoronoiCandidate<T = HTMLElement> {
  readonly id: string;
  readonly payload: T;
  readonly rects: readonly RectBox[];
  readonly disabled?: boolean;
}

export interface VoronoiHitResult<T = HTMLElement> {
  readonly id: string;
  readonly payload: T;
  readonly edgeDistance: number;
  readonly centroidDistance: number;
  readonly disabled: boolean;
}

export const VORONOI_MAX_RADIUS_PX = 22;

export function pointToRectEdgeDistance(x: number, y: number, r: RectBox): number {
  return Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
}

export function pointToRectCentroidDistance(x: number, y: number, r: RectBox): number {
  return Math.hypot(x - (r.left + r.right) / 2, y - (r.top + r.bottom) / 2);
}

export function findVoronoiNearestTarget<T = HTMLElement>(
  x: number,
  y: number,
  candidates: readonly VoronoiCandidate<T>[],
  maxRadiusPx: number = VORONOI_MAX_RADIUS_PX,
): VoronoiHitResult<T> | null {
  let best: VoronoiHitResult<T> | null = null;
  const EPS = 1e-6;
  for (const c of candidates) {
    for (const r of c.rects) {
      if (r.right <= r.left || r.bottom <= r.top) continue;
      const e = pointToRectEdgeDistance(x, y, r);
      if (e > maxRadiusPx + EPS) continue;
      const d = pointToRectCentroidDistance(x, y, r);
      if (!best || e < best.edgeDistance - EPS || (Math.abs(e - best.edgeDistance) <= EPS && d < best.centroidDistance - EPS)) {
        best = { id: c.id, payload: c.payload, edgeDistance: e, centroidDistance: d, disabled: c.disabled === true };
      }
    }
  }
  return best;
}

export function extractVisibleClientRects(el: HTMLElement, vp?: RectBox): RectBox[] {
  const cr = Array.from(el.getClientRects());
  return (cr.length > 0 ? cr : [el.getBoundingClientRect()]).filter(
    (r) =>
      r.right > r.left &&
      r.bottom > r.top &&
      (!vp || (r.bottom >= vp.top && r.top <= vp.bottom && r.right >= vp.left && r.left <= vp.right)),
  );
}
