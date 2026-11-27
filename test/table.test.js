import { describe, it, expect } from 'vitest';
import { CONFIG } from '../src/config.js';
import { createInitialBalls } from '../src/table.js';

describe('Table & Initial Ball Placement', () => {
  const balls = createInitialBalls(CONFIG);
  const { width, height } = CONFIG.table;
  const R = CONFIG.ball.radius;

  it('should create 22 balls total (15 red, 6 color, 1 cue)', () => {
    expect(balls).toHaveLength(22);
    expect(balls.filter((b) => b.color === 'red')).toHaveLength(15);
    expect(balls.filter((b) => b.color === 'white')).toHaveLength(1);
    expect(balls.filter((b) => !['red', 'white'].includes(b.color))).toHaveLength(6);
  });

  it('should place all balls strictly inside the table bounds', () => {
    for (const b of balls) {
      expect(b.x).toBeGreaterThanOrEqual(R);
      expect(b.x).toBeLessThanOrEqual(width - R);
      expect(b.y).toBeGreaterThanOrEqual(R);
      expect(b.y).toBeLessThanOrEqual(height - R);
    }
  });

  it('should not overlap any two balls', () => {
    const minDist = 2 * R;
    for (let i = 0; i < balls.length; i++) {
      for (let j = i + 1; j < balls.length; j++) {
        const dx = balls[i].x - balls[j].x;
        const dy = balls[i].y - balls[j].y;
        const dist = Math.hypot(dx, dy);
        expect(dist).toBeGreaterThanOrEqual(minDist - 1e-6);
      }
    }
  });
});
