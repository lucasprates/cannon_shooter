export const WORLD_WIDTH = 1100;
export const WORLD_HEIGHT = 620;
export const GRAVITY = 560;
export const MIN_ANGLE = 8;
export const MAX_ANGLE = 78;
export const TURN_START_MIN_ANGLE_CHANGE = 12;
export const MIN_POWER = 180;
export const MAX_POWER = 780;
export const CANNON_RADIUS = 28;
export const PROJECTILE_RADIUS = 7;
export const MAX_HEALTH = 3;
export const HIT_DAMAGE = 1;

export function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

export function createSeededRandom(seed) {
  let state = seed >>> 0;

  return function random() {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function createTerrain(width = WORLD_WIDTH, height = WORLD_HEIGHT, random = Math.random) {
  const pointCount = 15;
  const spacing = width / (pointCount - 1);
  const points = [];
  let ground = height * (0.7 + random() * 0.08);

  for (let index = 0; index < pointCount; index += 1) {
    const x = Math.round(index * spacing);
    const edgeLift = index < 2 || index > pointCount - 3 ? height * 0.05 : 0;
    const centerHill = Math.sin((index / (pointCount - 1)) * Math.PI) * height * (0.08 + random() * 0.08);
    const wobble = (random() - 0.5) * height * 0.14;

    ground = clamp(ground + wobble - centerHill * 0.16, height * 0.45, height * 0.84);
    points.push({
      x,
      y: Math.round(clamp(ground - centerHill + edgeLift, height * 0.36, height * 0.86))
    });
  }

  points[0].x = 0;
  points[pointCount - 1].x = width;

  return smoothTerrain({ width, height, points });
}

function smoothTerrain(terrain) {
  const smoothed = terrain.points.map((point, index, points) => {
    if (index === 0 || index === points.length - 1) {
      return point;
    }

    const previous = points[index - 1];
    const next = points[index + 1];
    return {
      x: point.x,
      y: Math.round(previous.y * 0.25 + point.y * 0.5 + next.y * 0.25)
    };
  });

  return {
    ...terrain,
    points: smoothed
  };
}

export function getTerrainHeightAt(terrain, xPosition) {
  const x = clamp(xPosition, 0, terrain.width);
  const points = terrain.points;

  for (let index = 0; index < points.length - 1; index += 1) {
    const left = points[index];
    const right = points[index + 1];

    if (x >= left.x && x <= right.x) {
      const progress = (x - left.x) / (right.x - left.x || 1);
      return left.y + (right.y - left.y) * progress;
    }
  }

  return points[points.length - 1].y;
}

export function placeCannons(terrain) {
  const leftX = Math.round(terrain.width * 0.09);
  const rightX = Math.round(terrain.width * 0.91);

  return [
    {
      id: "player-one",
      label: "Player 1",
      side: "left",
      x: leftX,
      y: getTerrainHeightAt(terrain, leftX),
      angle: 38,
      color: "#cf4e36",
      maxHealth: MAX_HEALTH,
      health: MAX_HEALTH
    },
    {
      id: "player-two",
      label: "Player 2",
      side: "right",
      x: rightX,
      y: getTerrainHeightAt(terrain, rightX),
      angle: 38,
      color: "#2a6fbb",
      maxHealth: MAX_HEALTH,
      health: MAX_HEALTH
    }
  ];
}

export function selectStartingPlayer(random = Math.random) {
  return random() < 0.5 ? 0 : 1;
}

export function selectTurnStartAngle(previousAngle = null, random = Math.random) {
  const angleRange = MAX_ANGLE - MIN_ANGLE;

  for (let attempt = 0; attempt < 12; attempt += 1) {
    const angle = Math.round(MIN_ANGLE + random() * angleRange);

    if (previousAngle === null || Math.abs(angle - previousAngle) >= TURN_START_MIN_ANGLE_CHANGE) {
      return clamp(angle, MIN_ANGLE, MAX_ANGLE);
    }
  }

  const fallbackDirection = previousAngle > (MIN_ANGLE + MAX_ANGLE) / 2 ? -1 : 1;
  return clamp(previousAngle + fallbackDirection * TURN_START_MIN_ANGLE_CHANGE, MIN_ANGLE, MAX_ANGLE);
}

export function createInitialGame(seed = Date.now(), width = WORLD_WIDTH, height = WORLD_HEIGHT) {
  const random = createSeededRandom(seed);
  const terrain = createTerrain(width, height, random);
  const cannons = placeCannons(terrain).map((cannon) => ({
    ...cannon,
    angle: selectTurnStartAngle(cannon.angle, random)
  }));

  return {
    seed,
    width,
    height,
    terrain,
    cannons,
    startingPlayerIndex: selectStartingPlayer(random)
  };
}

export function getOpponentIndex(playerIndex, playerCount = 2) {
  return (playerIndex + 1) % playerCount;
}

export function applyCannonDamage(cannons, targetIndex, damage = HIT_DAMAGE) {
  return cannons.map((cannon, index) => {
    if (index !== targetIndex) {
      return cannon;
    }

    const maxHealth = cannon.maxHealth ?? MAX_HEALTH;
    const currentHealth = cannon.health ?? maxHealth;

    return {
      ...cannon,
      maxHealth,
      health: clamp(currentHealth - damage, 0, maxHealth)
    };
  });
}

export function getWinnerIndex(cannons) {
  const aliveIndexes = cannons
    .map((cannon, index) => ((cannon.health ?? cannon.maxHealth ?? MAX_HEALTH) > 0 ? index : null))
    .filter((index) => index !== null);

  return aliveIndexes.length === 1 ? aliveIndexes[0] : null;
}

export function getCannonPivot(cannon) {
  return {
    x: cannon.x,
    y: cannon.y - 24
  };
}

export function getMuzzlePosition(cannon, barrelLength = 50) {
  const pivot = getCannonPivot(cannon);
  const radians = (cannon.angle * Math.PI) / 180;
  const direction = cannon.side === "left" ? 1 : -1;

  return {
    x: pivot.x + Math.cos(radians) * barrelLength * direction,
    y: pivot.y - Math.sin(radians) * barrelLength
  };
}

export function computeShotVelocity(cannon, power) {
  const radians = (cannon.angle * Math.PI) / 180;
  const direction = cannon.side === "left" ? 1 : -1;

  return {
    vx: Math.cos(radians) * power * direction,
    vy: -Math.sin(radians) * power
  };
}

export function stepProjectile(projectile, deltaSeconds, gravity = GRAVITY) {
  const nextVy = projectile.vy + gravity * deltaSeconds;

  return {
    ...projectile,
    age: projectile.age + deltaSeconds,
    x: projectile.x + projectile.vx * deltaSeconds,
    y: projectile.y + nextVy * deltaSeconds,
    vy: nextVy
  };
}

export function projectileHitsTerrain(projectile, terrain) {
  if (projectile.x < 0 || projectile.x > terrain.width) {
    return false;
  }

  return projectile.y + PROJECTILE_RADIUS >= getTerrainHeightAt(terrain, projectile.x);
}

export function projectileIsOutOfBounds(
  projectile,
  width = WORLD_WIDTH,
  height = WORLD_HEIGHT,
  radius = PROJECTILE_RADIUS
) {
  const horizontalMargin = radius;
  const lowerMargin = radius;

  return (
    projectile.x < -horizontalMargin ||
    projectile.x > width + horizontalMargin ||
    projectile.y < -height ||
    projectile.y > height + lowerMargin
  );
}

export function projectileHitsCannon(projectile, cannon) {
  const pivot = getCannonPivot(cannon);
  const dx = projectile.x - pivot.x;
  const dy = projectile.y - pivot.y;
  const hitDistance = CANNON_RADIUS + PROJECTILE_RADIUS;

  return Math.hypot(dx, dy) <= hitDistance;
}
