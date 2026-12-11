import type { Point } from '../types/trace';

export interface CurvedPathResult {
  d: string;
  start: Point;
  ctrl: Point;
  end: Point;
  mid: Point;
  length: number;
}

/**
 * Computes a clean quadratic Bezier path between two circular nodes,
 * clipped neatly to their outer circumferences with an optional perpendicular curve offset.
 */
export function computeNodeEdgePath(
  from: Point,
  to: Point,
  fromRadius: number,
  toRadius: number,
  curveOffset = 0
): CurvedPathResult {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);

  // Self-loop edge
  if (dist < 1) {
    const r = fromRadius;
    const sx = from.x + r * 0.65;
    const sy = from.y - r * 0.75;
    const ex = from.x - r * 0.65;
    const ey = from.y - r * 0.75;
    const cx = from.x;
    const cy = from.y - r * 3.1;
    return {
      d: `M ${sx} ${sy} Q ${cx} ${cy} ${ex} ${ey}`,
      start: { x: sx, y: sy },
      ctrl: { x: cx, y: cy },
      end: { x: ex, y: ey },
      mid: { x: cx, y: cy + r * 0.85 },
      length: r * 5.2,
    };
  }

  const ux = dx / dist;
  const uy = dy / dist;
  // Normal perpendicular vector
  const nx = -uy;
  const ny = ux;

  // Midpoint + curve bulge
  const mx = (from.x + to.x) / 2 + nx * curveOffset;
  const my = (from.y + to.y) / 2 + ny * curveOffset;

  // Clip start along tangent toward control point
  const sdx = mx - from.x;
  const sdy = my - from.y;
  const sDist = Math.hypot(sdx, sdy) || 1;
  const start: Point = {
    x: from.x + (sdx / sDist) * (fromRadius + 4),
    y: from.y + (sdy / sDist) * (fromRadius + 4),
  };

  // Clip end along tangent from control point
  const edx = to.x - mx;
  const edy = to.y - my;
  const eDist = Math.hypot(edx, edy) || 1;
  const end: Point = {
    x: to.x - (edx / eDist) * (toRadius + 7),
    y: to.y - (edy / eDist) * (toRadius + 7),
  };

  const mid = quadraticPointAt(start, { x: mx, y: my }, end, 0.5);
  const approxLen = Math.hypot(mx - start.x, my - start.y) + Math.hypot(end.x - mx, end.y - my);

  return {
    d: `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${end.x.toFixed(1)} ${end.y.toFixed(1)}`,
    start,
    ctrl: { x: mx, y: my },
    end,
    mid,
    length: approxLen,
  };
}

/**
 * Computes a smooth S-curve or arched path for tree branches (Manim cubic Bezier feel).
 */
export function computeTreeBranchPath(from: Point, to: Point, radius: number): CurvedPathResult {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy) || 1;
  const start: Point = {
    x: from.x + (dx / dist) * (radius + 2),
    y: from.y + (dy / dist) * (radius + 2),
  };
  const end: Point = {
    x: to.x - (dx / dist) * (radius + 6),
    y: to.y - (dy / dist) * (radius + 6),
  };
  const cy = (start.y + end.y) * 0.5;
  const ctrl: Point = { x: (start.x + end.x) / 2, y: cy };
  const d = `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} C ${start.x.toFixed(1)} ${cy.toFixed(1)}, ${end.x.toFixed(1)} ${cy.toFixed(1)}, ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
  return {
    d,
    start,
    ctrl,
    end,
    mid: ctrl,
    length: dist * 1.15,
  };
}

/**
 * Evaluates a point on a quadratic Bezier curve at parameter t in [0, 1].
 */
export function quadraticPointAt(p0: Point, p1: Point, p2: Point, t: number): Point {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
  };
}

/**
 * Manim smooth-in-out easing curve (quintic smoothstep).
 */
export function manimSmooth(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * c * (c * (c * 6 - 15) + 10);
}

/**
 * Builds opposing swap arc control points for two swapping array elements.
 */
export function computeSwapArc(from: Point, to: Point, arcHeight: number): { d: string; ctrl: Point } {
  const mx = (from.x + to.x) / 2;
  const my = (from.y + to.y) / 2 + arcHeight;
  return {
    d: `M ${from.x.toFixed(1)} ${from.y.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${to.x.toFixed(1)} ${to.y.toFixed(1)}`,
    ctrl: { x: mx, y: my },
  };
}
