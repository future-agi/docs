/**
 * Geometry of the lifecycle loop, shared by the drawing (LoopRing.astro) and
 * the station links laid over it (LifecycleLoop.astro), so the two never drift.
 * Units are viewBox units; angles are SVG angles (0 = 3 o'clock, clockwise).
 */
export const W = 680;
export const H = 580;
export const CX = 340;
export const CY = 290;
/** The ring. */
export const R = 244;
/** The return lane, inside the ring. */
export const RL = 204;
/** Baseline of the lane's label. */
export const RT = 213;
/** Tick marks, outside the ring. */
export const RK = 268;

export const ORDER = ['build', 'test', 'deploy', 'monitor'] as const;
export const ANGLE: Record<string, number> = { build: 225, test: 315, deploy: 45, monitor: 135 };

const f = (n: number) => Math.round(n * 100) / 100;

export const pt = (deg: number, r: number): [number, number] => {
  const a = (deg * Math.PI) / 180;
  return [f(CX + r * Math.cos(a)), f(CY + r * Math.sin(a))];
};
export const P = (deg: number, r: number) => pt(deg, r).join(' ');
export const arcTo = (deg: number, r: number) => `A ${r} ${r} 0 0 1 ${P(deg, r)}`;

/** A station's position as a share of the stage width (the stage keeps W:H). */
export function stationPos(id: string) {
  const [x, y] = pt(ANGLE[id], R);
  return { x: f((x / W) * 100), y: f((y / W) * 100) };
}

/** The ring's centre height, as a share of the stage width. */
export const centerY = f((CY / W) * 100);
export const stageRatio = `${W} / ${H}`;
/** Radius of the free area inside the lane, as a share of the stage width (the script measures panels against it). */
export const innerRadius = f(((RL - 12) / W) * 100);

export const FAIL_CAPTION = 'Production failures come back as tests';
