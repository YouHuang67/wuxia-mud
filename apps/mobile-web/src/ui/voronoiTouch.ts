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

export function pointToRectEdgeDistance(x: number, y: number, rect: RectBox): number {
  const dx = Math.max(rect.left - x, 0, x - rect.right);
  const dy = Math.max(rect.top - y, 0, y - rect.bottom);
  return Math.hypot(dx, dy);
}

export function pointToRectCentroidDistance(x: number, y: number, rect: RectBox): number {
  const cx = (rect.left + rect.right) / 2;
  const cy = (rect.top + rect.bottom) / 2;
  return Math.hypot(x - cx, y - cy);
}

/**
 * Container-level 22px Voronoi Nearest-Centroid Touch Delegation (PT-E1-01 & M0-W3B-E-02):
 * - Avoids negative `::after` inset pseudo-elements that overlap vertically adjacent lines.
 * - Includes disabled (`enable_condition` unmet) spans in the Voronoi partition so tapping on or near
 *   a locked option is shielded by its own Voronoi cell and NEVER hijacked by an adjacent enabled row.
 * - Picks the unique winner with smallest Euclidean distance to rect boundary, breaking ties by centroid distance.
 */
export function findVoronoiNearestTarget<T = HTMLElement>(
  x: number,
  y: number,
  candidates: readonly VoronoiCandidate<T>[],
  maxRadiusPx: number = VORONOI_MAX_RADIUS_PX,
): VoronoiHitResult<T> | null {
  let best: VoronoiHitResult<T> | null = null;
  const EPS = 1e-6;

  for (const candidate of candidates) {
    for (const rect of candidate.rects) {
      if (rect.right <= rect.left || rect.bottom <= rect.top) continue;

      const edgeDistance = pointToRectEdgeDistance(x, y, rect);
      if (edgeDistance > maxRadiusPx + EPS) continue;

      const centroidDistance = pointToRectCentroidDistance(x, y, rect);

      if (
        best === null ||
        edgeDistance < best.edgeDistance - EPS ||
        (Math.abs(edgeDistance - best.edgeDistance) <= EPS &&
          centroidDistance < best.centroidDistance - EPS)
      ) {
        best = {
          id: candidate.id,
          payload: candidate.payload,
          edgeDistance,
          centroidDistance,
          disabled: candidate.disabled === true,
        };
      }
    }
  }

  return best;
}

export function extractVisibleClientRects(
  el: HTMLElement,
  viewportBox?: RectBox,
): RectBox[] {
  const clientRects = Array.from(el.getClientRects());
  const rawList: RectBox[] =
    clientRects.length > 0 ? clientRects : [el.getBoundingClientRect()];

  return rawList.filter((r) => {
    if (r.right <= r.left || r.bottom <= r.top) return false;
    if (!viewportBox) return true;
    return (
      r.bottom >= viewportBox.top &&
      r.top <= viewportBox.bottom &&
      r.right >= viewportBox.left &&
      r.left <= viewportBox.right
    );
  });
}
