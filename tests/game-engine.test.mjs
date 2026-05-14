import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_ANGLE,
  MIN_ANGLE,
  PROJECTILE_RADIUS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  clamp,
  computeShotVelocity,
  createInitialGame,
  createSeededRandom,
  getMuzzlePosition,
  getTerrainHeightAt,
  projectileHitsCannon,
  projectileHitsTerrain,
  projectileIsOutOfBounds,
  stepProjectile
} from "../apps/server/src/game-engine.mjs";

test("clamp keeps values inside the given range", () => {
  assert.equal(clamp(-5, MIN_ANGLE, MAX_ANGLE), MIN_ANGLE);
  assert.equal(clamp(90, MIN_ANGLE, MAX_ANGLE), MAX_ANGLE);
  assert.equal(clamp(40, MIN_ANGLE, MAX_ANGLE), 40);
});

test("seeded games create stable terrain and cannon positions", () => {
  const first = createInitialGame(12345);
  const second = createInitialGame(12345);

  assert.deepEqual(first.terrain.points, second.terrain.points);
  assert.deepEqual(first.cannons, second.cannons);
});

test("terrain is generated within world bounds", () => {
  const game = createInitialGame(2026);

  for (const point of game.terrain.points) {
    assert.ok(point.x >= 0 && point.x <= WORLD_WIDTH);
    assert.ok(point.y >= WORLD_HEIGHT * 0.35 && point.y <= WORLD_HEIGHT * 0.9);
  }
});

test("cannons are placed on the terrain surface", () => {
  const game = createInitialGame(7);

  for (const cannon of game.cannons) {
    assert.equal(cannon.y, getTerrainHeightAt(game.terrain, cannon.x));
  }
});

test("shot velocity points toward the opponent side", () => {
  const game = createInitialGame(99);
  const leftVelocity = computeShotVelocity(game.cannons[0], 500);
  const rightVelocity = computeShotVelocity(game.cannons[1], 500);

  assert.ok(leftVelocity.vx > 0);
  assert.ok(rightVelocity.vx < 0);
  assert.ok(leftVelocity.vy < 0);
  assert.ok(rightVelocity.vy < 0);
});

test("projectile stepping applies gravity", () => {
  const projectile = { x: 10, y: 20, vx: 100, vy: -200, age: 0 };
  const next = stepProjectile(projectile, 0.5, 100);

  assert.equal(next.x, 60);
  assert.equal(next.vy, -150);
  assert.equal(next.y, -55);
  assert.equal(next.age, 0.5);
});

test("terrain and cannon collision helpers detect hits", () => {
  const game = createInitialGame(55);
  const cannon = game.cannons[0];
  const muzzle = getMuzzlePosition(cannon);
  const terrainY = getTerrainHeightAt(game.terrain, cannon.x);

  assert.ok(muzzle.y < terrainY);
  assert.equal(projectileHitsTerrain({ x: cannon.x, y: terrainY + 2 }, game.terrain), true);
  assert.equal(projectileHitsCannon({ x: cannon.x, y: cannon.y - 24 }, cannon), true);
});

test("projectile leaves play once it fully crosses horizontal world bounds", () => {
  const insideLeft = { x: -PROJECTILE_RADIUS, y: WORLD_HEIGHT / 2 };
  const outsideLeft = { x: -PROJECTILE_RADIUS - 0.01, y: WORLD_HEIGHT / 2 };
  const insideRight = { x: WORLD_WIDTH + PROJECTILE_RADIUS, y: WORLD_HEIGHT / 2 };
  const outsideRight = { x: WORLD_WIDTH + PROJECTILE_RADIUS + 0.01, y: WORLD_HEIGHT / 2 };

  assert.equal(projectileIsOutOfBounds(insideLeft), false);
  assert.equal(projectileIsOutOfBounds(outsideLeft), true);
  assert.equal(projectileIsOutOfBounds(insideRight), false);
  assert.equal(projectileIsOutOfBounds(outsideRight), true);
});

test("projectile bounds allow high arcs but stop below the world", () => {
  const highArc = { x: WORLD_WIDTH / 2, y: -WORLD_HEIGHT + 1 };
  const tooHighToRecover = { x: WORLD_WIDTH / 2, y: -WORLD_HEIGHT - 0.01 };
  const belowWorld = { x: WORLD_WIDTH / 2, y: WORLD_HEIGHT + PROJECTILE_RADIUS + 0.01 };

  assert.equal(projectileIsOutOfBounds(highArc), false);
  assert.equal(projectileIsOutOfBounds(tooHighToRecover), true);
  assert.equal(projectileIsOutOfBounds(belowWorld), true);
});

test("seeded random creates repeatable sequences", () => {
  const first = createSeededRandom(42);
  const second = createSeededRandom(42);

  assert.equal(first(), second());
  assert.equal(first(), second());
});
