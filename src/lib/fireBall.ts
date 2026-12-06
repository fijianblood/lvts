// Draws the Hand Tracker ball: plain orange, or a fireball with a flame trail
// after a punch. Used by src/pages/HandTrackerPage.tsx.

import type { Game } from './handGame';

export interface TrailPoint { x: number; y: number }

/** How many past positions the flame trail keeps. */
const TRAIL = 14;

/** Adds the ball's position to the flame trail while it burns; empties it when it doesn't. */
export function updateTrail(trail: TrailPoint[], g: Game): TrailPoint[] {
  if (!g.fire) return trail.length ? [] : trail;
  const next = [...trail, { x: g.ball.x, y: g.ball.y }];
  return next.length > TRAIL ? next.slice(next.length - TRAIL) : next;
}

function flame(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, alpha: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(255,245,180,${alpha})`);
  g.addColorStop(0.35, `rgba(255,170,30,${alpha * 0.9})`);
  g.addColorStop(0.7, `rgba(235,60,10,${alpha * 0.6})`);
  g.addColorStop(1, 'rgba(180,20,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

export function drawBall(ctx: CanvasRenderingContext2D, g: Game, trail: TrailPoint[]) {
  const { x, y, r } = g.ball;
  if (!g.fire) {
    ctx.fillStyle = 'orange';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  // The fire fades over its last second.
  const strength = Math.min(1, g.fire / 60);
  ctx.save();
  // Flame trail: older points are smaller, fainter and flicker more.
  trail.forEach((p, i) => {
    const t = (i + 1) / trail.length;
    const jitter = (1 - t) * r * 0.6;
    flame(ctx, p.x + (Math.random() - 0.5) * jitter, p.y + (Math.random() - 0.5) * jitter, r * (0.6 + 1.2 * t), 0.85 * t * strength);
  });
  // Flames licking off the ball.
  for (let i = 0; i < 6; i++) {
    const a = Math.random() * Math.PI * 2;
    const d = r * (0.6 + Math.random() * 0.7);
    flame(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d, r * (0.55 + Math.random() * 0.55), 0.85 * strength);
  }
  ctx.restore();

  // The burning ball: hot core, glowing edge.
  ctx.save();
  ctx.shadowColor = `rgba(255,120,0,${strength})`;
  ctx.shadowBlur = 30 * strength;
  const core = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
  core.addColorStop(0, '#fffbe6');
  core.addColorStop(0.4, '#ffc531');
  core.addColorStop(1, '#ff4d00');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
