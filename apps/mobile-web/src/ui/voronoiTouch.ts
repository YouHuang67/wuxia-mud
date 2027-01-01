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
  readonly disabled: boolean;
}

export const VORONOI_MAX_RADIUS_PX = 22;

export function findVoronoiNearestTarget<T = HTMLElement>(
  x: number,
  y: number,
  candidates: readonly VoronoiCandidate<T>[],
  maxRadiusPx: number = VORONOI_MAX_RADIUS_PX,
): VoronoiHitResult<T> | null {
  let best: VoronoiHitResult<T> | null = null;
  let bestE = 0;
  let bestD = 0;
  for (const c of candidates) {
    for (const r of c.rects) {
      if (r.right <= r.left || r.bottom <= r.top) continue;
      const e = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
      if (e > maxRadiusPx + 1e-6) continue;
      const d = Math.hypot(x - (r.left + r.right) / 2, y - (r.top + r.bottom) / 2);
      if (!best || e < bestE - 1e-6 || (Math.abs(e - bestE) <= 1e-6 && d < bestD - 1e-6)) {
        best = { id: c.id, payload: c.payload, disabled: c.disabled === true };
        bestE = e;
        bestD = d;
      }
    }
  }
  return best;
}
