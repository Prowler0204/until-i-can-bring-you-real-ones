import { lerp, clamp } from '../botany/rng';

/**
 * The paper wrap's silhouette, shared by the layout (which keeps stems and heads inside it) and by
 * the wrap, ribbon and accessory builders (which draw it). Pure numbers, no three.js.
 *
 * The wrap is gathered at the binding (y = 0), narrows to WRAP_BOTTOM below it, and opens upward as
 * a cone. Its rim is high at the back (−z) and low at the front (+z) so the flowers face the viewer.
 */
export interface WrapBounds {
  radius: number;
  top: number;
}

export const WRAP_BOTTOM = -0.2;
export const R_BOTTOM = 0.026;
export const R_BIND = 0.04;

/** Radius of the wrap at height y. */
export function wrapRadiusAt(y: number, b: WrapBounds, layer = 0) {
  const rTop = Math.max(0.09, b.radius * 0.95 + 0.02) * (1 + layer * 0.05);
  if (y <= 0) return lerp(R_BOTTOM, R_BIND, clamp((y - WRAP_BOTTOM) / -WRAP_BOTTOM, 0, 1)) * (1 + layer * 0.08);
  const yTop = Math.max(0.1, b.top * 0.62);
  const t = clamp(y / yTop, 0, 1.3);
  return (R_BIND + (rTop - R_BIND) * Math.pow(t, 0.72)) * (1 + layer * 0.04);
}

export const wrapBackTop = (b: WrapBounds) => Math.max(0.1, b.top * 0.72);
export const wrapFrontTop = (b: WrapBounds) => Math.min(0.05, wrapBackTop(b) * 0.32);

/** How far toward the back a direction is: 1 straight back (−z), 0 straight front (+z). */
export const backness = (x: number, z: number) => {
  const l = Math.hypot(x, z);
  return l < 1e-6 ? 0.5 : (1 - z / l) / 2;
};

/** Height of the (outer layer's) rim above the point (x, z), before ruffles and curl. */
export function wrapRimAt(x: number, z: number, b: WrapBounds) {
  return lerp(wrapFrontTop(b), wrapBackTop(b), Math.pow(backness(x, z), 0.8));
}

/** True when a point sits under the paper, outside the cone: a stem or leaf there would pierce it. */
export function piercesWrap(x: number, y: number, z: number, b: WrapBounds, margin = 0) {
  if (y > wrapRimAt(x, z, b) + 0.01) return false;
  return Math.hypot(x, z) + margin > wrapRadiusAt(y, b) * 0.92;
}
