import {
  MAX_ANGLE,
  MAX_POWER,
  MIN_ANGLE,
  MIN_POWER,
  PROJECTILE_RADIUS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  applyCannonDamage,
  clamp,
  computeShotVelocity,
  createInitialGame,
  getOpponentIndex,
  getWinnerIndex,
  getMuzzlePosition,
  projectileHitsCannon,
  projectileHitsTerrain,
  projectileIsOutOfBounds,
  selectTurnStartAngle,
  stepProjectile
} from "/game-engine.mjs";

const canvas = document.querySelector("#game");
const context = canvas.getContext("2d");
const turnLabel = document.querySelector("#turnLabel");
const stateLabel = document.querySelector("#stateLabel");
const angleLabel = document.querySelector("#angleLabel");
const powerLabel = document.querySelector("#powerLabel");
const powerFill = document.querySelector("#powerFill");
const playerOneHealth = document.querySelector("#playerOneHealth");
const playerTwoHealth = document.querySelector("#playerTwoHealth");
const playerOneHealthText = document.querySelector("#playerOneHealthText");
const playerTwoHealthText = document.querySelector("#playerTwoHealthText");
const newMapButton = document.querySelector("#newMapButton");

const initialGame = createInitialGame();

const state = {
  game: initialGame,
  activePlayerIndex: initialGame.startingPlayerIndex,
  phase: "aiming",
  chargeTime: 0,
  currentPower: 0,
  projectile: null,
  winnerIndex: null,
  impact: null,
  lastFrameTime: 0,
  scenery: createScenery()
};

function createScenery() {
  const hueShift = Math.random();

  return {
    skyTop: hueShift > 0.5 ? "#8ecae6" : "#a8d6e8",
    skyBottom: hueShift > 0.5 ? "#f1d59b" : "#e7efd0",
    mountainBack: hueShift > 0.5 ? "#6e8c97" : "#788d82",
    mountainFront: hueShift > 0.5 ? "#46656f" : "#536f57",
    sunX: 130 + Math.random() * 220,
    sunY: 92 + Math.random() * 42
  };
}

function startNewGame() {
  const game = createInitialGame(Date.now());

  state.game = game;
  state.activePlayerIndex = game.startingPlayerIndex;
  state.phase = "aiming";
  state.chargeTime = 0;
  state.currentPower = 0;
  state.projectile = null;
  state.winnerIndex = null;
  state.impact = null;
  state.scenery = createScenery();
  updateHud();
}

function getActiveCannon() {
  return state.game.cannons[state.activePlayerIndex];
}

function getOpponentCannon() {
  const opponentIndex = getOpponentIndex(state.activePlayerIndex, state.game.cannons.length);
  return state.game.cannons[opponentIndex];
}

function adjustAngle(direction) {
  if (state.phase !== "aiming" && state.phase !== "charging") {
    return;
  }

  const cannon = getActiveCannon();
  cannon.angle = clamp(cannon.angle + direction * 2, MIN_ANGLE, MAX_ANGLE);
  updateHud();
}

function beginCharge() {
  if (state.phase !== "aiming" || state.winnerIndex !== null) {
    return;
  }

  state.phase = "charging";
  state.chargeTime = 0;
  state.currentPower = MIN_POWER;
  updateHud();
}

function releaseShot() {
  if (state.phase !== "charging") {
    return;
  }

  const cannon = getActiveCannon();
  const muzzle = getMuzzlePosition(cannon);
  const velocity = computeShotVelocity(cannon, state.currentPower);

  state.projectile = {
    x: muzzle.x,
    y: muzzle.y,
    vx: velocity.vx,
    vy: velocity.vy,
    age: 0,
    trail: [{ x: muzzle.x, y: muzzle.y }]
  };
  state.phase = "firing";
  updateHud();
}

function finishTurn() {
  if (state.winnerIndex !== null) {
    return;
  }

  state.activePlayerIndex = state.activePlayerIndex === 0 ? 1 : 0;
  getActiveCannon().angle = selectTurnStartAngle(getActiveCannon().angle);
  state.phase = "aiming";
  state.currentPower = 0;
  state.chargeTime = 0;
  updateHud();
}

function updateCharge(deltaSeconds) {
  if (state.phase !== "charging") {
    return;
  }

  state.chargeTime += deltaSeconds;
  const cycleSeconds = 1.45;
  const progress = (state.chargeTime % cycleSeconds) / cycleSeconds;
  const wave = progress < 0.5 ? progress * 2 : 2 - progress * 2;
  state.currentPower = MIN_POWER + wave * (MAX_POWER - MIN_POWER);
}

function updateProjectile(deltaSeconds) {
  if (!state.projectile) {
    return;
  }

  state.projectile = stepProjectile(state.projectile, deltaSeconds);
  state.projectile.trail = [...state.projectile.trail.slice(-34), { x: state.projectile.x, y: state.projectile.y }];

  const opponentIndex = getOpponentIndex(state.activePlayerIndex, state.game.cannons.length);
  const opponent = getOpponentCannon();

  if (state.projectile.age > 0.12 && projectileHitsCannon(state.projectile, opponent)) {
    state.impact = { x: opponent.x, y: opponent.y - 24, timer: 0.7 };
    state.game.cannons = applyCannonDamage(state.game.cannons, opponentIndex);
    state.projectile = null;

    const winnerIndex = getWinnerIndex(state.game.cannons);

    if (winnerIndex !== null) {
      state.winnerIndex = winnerIndex;
      state.phase = "ended";
      updateHud();
      return;
    }

    finishTurn();
    return;
  }

  if (projectileHitsTerrain(state.projectile, state.game.terrain)) {
    state.impact = { x: state.projectile.x, y: state.projectile.y, timer: 0.45 };
    state.projectile = null;
    finishTurn();
    return;
  }

  if (projectileIsOutOfBounds(state.projectile, WORLD_WIDTH, WORLD_HEIGHT)) {
    state.projectile = null;
    finishTurn();
  }
}

function resizeCanvas() {
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = Math.max(1, Math.floor(rect.width * dpr));
  canvas.height = Math.max(1, Math.floor(rect.height * dpr));
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function withWorldTransform(draw) {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / WORLD_WIDTH, rect.height / WORLD_HEIGHT);
  const offsetX = (rect.width - WORLD_WIDTH * scale) / 2;
  const offsetY = (rect.height - WORLD_HEIGHT * scale) / 2;

  context.save();
  context.translate(offsetX, offsetY);
  context.scale(scale, scale);
  context.beginPath();
  context.rect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  context.clip();
  draw();
  context.restore();
}

function clearCanvas() {
  const rect = canvas.getBoundingClientRect();
  context.clearRect(0, 0, rect.width, rect.height);
}

function drawBackground() {
  const sky = context.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
  sky.addColorStop(0, state.scenery.skyTop);
  sky.addColorStop(0.78, state.scenery.skyBottom);
  sky.addColorStop(1, "#d8c18d");
  context.fillStyle = sky;
  context.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

  context.fillStyle = "rgba(255, 245, 191, 0.86)";
  context.beginPath();
  context.arc(state.scenery.sunX, state.scenery.sunY, 34, 0, Math.PI * 2);
  context.fill();

  drawMountainLayer(145, state.scenery.mountainBack, 0.74);
  drawMountainLayer(230, state.scenery.mountainFront, 0.86);
}

function drawMountainLayer(baseY, color, alpha) {
  context.save();
  context.globalAlpha = alpha;
  context.fillStyle = color;
  context.beginPath();
  context.moveTo(0, WORLD_HEIGHT);
  context.lineTo(0, baseY + 180);

  for (let x = 0; x <= WORLD_WIDTH + 120; x += 120) {
    const peakY = baseY + Math.sin(x * 0.017 + state.game.seed * 0.001) * 38 + (x % 240 === 0 ? -52 : 12);
    context.lineTo(x + 60, peakY);
    context.lineTo(x + 120, baseY + 180);
  }

  context.lineTo(WORLD_WIDTH, WORLD_HEIGHT);
  context.closePath();
  context.fill();
  context.restore();
}

function drawTerrain() {
  const terrain = state.game.terrain;
  const ground = context.createLinearGradient(0, WORLD_HEIGHT * 0.45, 0, WORLD_HEIGHT);
  ground.addColorStop(0, "#6aa75b");
  ground.addColorStop(0.18, "#557f42");
  ground.addColorStop(1, "#4b382f");

  context.fillStyle = ground;
  context.beginPath();
  context.moveTo(0, WORLD_HEIGHT);
  context.lineTo(terrain.points[0].x, terrain.points[0].y);

  for (const point of terrain.points) {
    context.lineTo(point.x, point.y);
  }

  context.lineTo(WORLD_WIDTH, WORLD_HEIGHT);
  context.closePath();
  context.fill();

  context.strokeStyle = "#83c565";
  context.lineWidth = 5;
  context.lineJoin = "round";
  context.beginPath();
  context.moveTo(terrain.points[0].x, terrain.points[0].y);

  for (const point of terrain.points) {
    context.lineTo(point.x, point.y);
  }

  context.stroke();

  context.fillStyle = "rgba(56, 42, 34, 0.42)";
  for (let index = 0; index < terrain.points.length - 1; index += 2) {
    const point = terrain.points[index];
    context.fillRect(point.x + 18, point.y + 34, 28, 7);
    context.fillRect(point.x + 58, point.y + 76, 18, 5);
  }
}

function drawAimGuide(cannon) {
  if (state.phase === "firing" || state.phase === "ended") {
    return;
  }

  const muzzle = getMuzzlePosition(cannon);
  const velocity = computeShotVelocity(cannon, clamp(state.currentPower || 480, MIN_POWER, MAX_POWER));
  const points = [];
  let sample = {
    x: muzzle.x,
    y: muzzle.y,
    vx: velocity.vx * 0.72,
    vy: velocity.vy * 0.72,
    age: 0
  };

  for (let index = 0; index < 8; index += 1) {
    sample = stepProjectile(sample, 0.07);
    points.push(sample);
  }

  context.save();
  context.strokeStyle = cannon.color;
  context.globalAlpha = 0.64;
  context.setLineDash([8, 8]);
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(muzzle.x, muzzle.y);

  for (const point of points) {
    context.lineTo(point.x, point.y);
  }

  context.stroke();
  context.restore();
}

function drawCannon(cannon, isActive) {
  const pivot = {
    x: cannon.x,
    y: cannon.y - 24
  };
  const muzzle = getMuzzlePosition(cannon);
  const barrelAngle = Math.atan2(muzzle.y - pivot.y, muzzle.x - pivot.x);
  const barrelLength = Math.hypot(muzzle.x - pivot.x, muzzle.y - pivot.y);

  if (isActive && state.phase !== "ended") {
    drawAimGuide(cannon);
  }

  context.save();

  context.fillStyle = "rgba(22, 20, 18, 0.24)";
  context.beginPath();
  context.ellipse(cannon.x, cannon.y + 2, 44, 9, 0, 0, Math.PI * 2);
  context.fill();

  context.strokeStyle = "#261d1a";
  context.lineWidth = 7;
  context.lineCap = "round";
  context.beginPath();
  context.moveTo(cannon.x - 34, cannon.y - 10);
  context.lineTo(cannon.x + 34, cannon.y - 10);
  context.stroke();

  context.fillStyle = "#241f1f";
  context.beginPath();
  context.arc(cannon.x - 24, cannon.y - 9, 16, 0, Math.PI * 2);
  context.arc(cannon.x + 24, cannon.y - 9, 16, 0, Math.PI * 2);
  context.fill();

  context.strokeStyle = "#111";
  context.lineWidth = 3;
  context.beginPath();
  context.arc(cannon.x - 24, cannon.y - 9, 16, 0, Math.PI * 2);
  context.arc(cannon.x + 24, cannon.y - 9, 16, 0, Math.PI * 2);
  context.stroke();

  context.fillStyle = "#6a4a32";
  context.beginPath();
  context.arc(cannon.x - 24, cannon.y - 9, 7, 0, Math.PI * 2);
  context.arc(cannon.x + 24, cannon.y - 9, 7, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = cannon.color;
  context.beginPath();
  context.roundRect(cannon.x - 38, cannon.y - 35, 76, 25, 10);
  context.fill();

  context.fillStyle = "rgba(255, 255, 255, 0.22)";
  context.beginPath();
  context.roundRect(cannon.x - 27, cannon.y - 31, 54, 6, 4);
  context.fill();

  context.fillStyle = "rgba(0, 0, 0, 0.16)";
  context.beginPath();
  context.roundRect(cannon.x - 36, cannon.y - 21, 72, 9, 5);
  context.fill();

  context.translate(pivot.x, pivot.y);
  context.rotate(barrelAngle);

  const barrelGradient = context.createLinearGradient(0, -16, 0, 16);
  barrelGradient.addColorStop(0, "#4c5961");
  barrelGradient.addColorStop(0.45, "#252b30");
  barrelGradient.addColorStop(1, "#111416");

  context.fillStyle = barrelGradient;
  context.strokeStyle = "#0f1214";
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(-12, -13);
  context.quadraticCurveTo(barrelLength * 0.55, -17, barrelLength + 9, -12);
  context.lineTo(barrelLength + 9, 12);
  context.quadraticCurveTo(barrelLength * 0.55, 17, -12, 13);
  context.closePath();
  context.fill();
  context.stroke();

  context.fillStyle = "#14181b";
  context.beginPath();
  context.ellipse(barrelLength + 10, 0, 8, 14, 0, 0, Math.PI * 2);
  context.fill();

  context.strokeStyle = "#63717a";
  context.lineWidth = 4;
  context.beginPath();
  context.ellipse(barrelLength + 7, 0, 9, 15, 0, 0, Math.PI * 2);
  context.stroke();

  context.strokeStyle = "rgba(255, 255, 255, 0.22)";
  context.lineWidth = 3;
  context.lineCap = "round";
  context.beginPath();
  context.moveTo(-2, -8);
  context.quadraticCurveTo(barrelLength * 0.45, -11, barrelLength - 3, -7);
  context.stroke();

  context.restore();
}

function drawCannonHealth(cannon) {
  const maxHealth = cannon.maxHealth || 1;
  const healthRatio = clamp(cannon.health / maxHealth, 0, 1);
  const barWidth = 58;
  const barHeight = 8;
  const x = cannon.x - barWidth / 2;
  const y = cannon.y - 70;

  context.save();
  context.fillStyle = "rgba(19, 22, 24, 0.7)";
  context.beginPath();
  context.roundRect(x, y, barWidth, barHeight, 4);
  context.fill();

  if (healthRatio > 0) {
    context.fillStyle = cannon.health <= 1 ? "#f1b84b" : cannon.color;
    context.beginPath();
    context.roundRect(x, y, barWidth * healthRatio, barHeight, 4);
    context.fill();
  }

  context.strokeStyle = "rgba(255, 255, 255, 0.35)";
  context.lineWidth = 1.5;
  context.strokeRect(x, y, barWidth, barHeight);
  context.restore();
}

function drawProjectile() {
  if (!state.projectile) {
    return;
  }

  context.save();

  if (state.projectile.trail.length > 1) {
    context.strokeStyle = "rgba(42, 37, 33, 0.34)";
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(state.projectile.trail[0].x, state.projectile.trail[0].y);

    for (const point of state.projectile.trail) {
      context.lineTo(point.x, point.y);
    }

    context.stroke();
  }

  context.fillStyle = "#211d1b";
  context.beginPath();
  context.arc(state.projectile.x, state.projectile.y, PROJECTILE_RADIUS, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = "rgba(255, 236, 191, 0.72)";
  context.beginPath();
  context.arc(state.projectile.x - 2, state.projectile.y - 3, 2, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

function drawImpact(deltaSeconds) {
  if (!state.impact) {
    return;
  }

  state.impact.timer -= deltaSeconds;
  const radius = (1 - state.impact.timer) * 36 + 18;
  const alpha = clamp(state.impact.timer, 0, 1);

  context.save();
  context.globalAlpha = alpha;
  context.strokeStyle = "#fff1bd";
  context.lineWidth = 5;
  context.beginPath();
  context.arc(state.impact.x, state.impact.y, radius, 0, Math.PI * 2);
  context.stroke();
  context.restore();

  if (state.impact.timer <= 0) {
    state.impact = null;
  }
}

function drawWinnerBanner() {
  if (state.winnerIndex === null) {
    return;
  }

  const winner = state.game.cannons[state.winnerIndex];
  context.save();
  context.fillStyle = "rgba(19, 22, 24, 0.78)";
  context.fillRect(WORLD_WIDTH / 2 - 168, 88, 336, 74);
  context.strokeStyle = winner.color;
  context.lineWidth = 4;
  context.strokeRect(WORLD_WIDTH / 2 - 168, 88, 336, 74);
  context.fillStyle = "#fff4d7";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.font = "700 30px system-ui, sans-serif";
  context.fillText(`${winner.label} wins`, WORLD_WIDTH / 2, 126);
  context.restore();
}

function draw(deltaSeconds) {
  clearCanvas();

  withWorldTransform(() => {
    drawBackground();
    drawTerrain();

    for (let index = 0; index < state.game.cannons.length; index += 1) {
      drawCannon(state.game.cannons[index], index === state.activePlayerIndex);
    }

    for (const cannon of state.game.cannons) {
      drawCannonHealth(cannon);
    }

    drawProjectile();
    drawImpact(deltaSeconds);
    drawWinnerBanner();
  });
}

function updateHealthReadout(container, label, cannon, textElement) {
  container.replaceChildren();
  container.setAttribute("aria-label", `${label} health ${cannon.health} of ${cannon.maxHealth}`);
  textElement.textContent = `${cannon.health}/${cannon.maxHealth}`;

  for (let index = 0; index < cannon.maxHealth; index += 1) {
    const pip = document.createElement("span");
    pip.className = index < cannon.health ? "health-pip" : "health-pip empty";
    pip.setAttribute("aria-hidden", "true");
    container.append(pip);
  }
}

function updateHud() {
  const active = getActiveCannon();
  const displayedPower = state.phase === "charging" ? state.currentPower : 0;
  const [playerOne, playerTwo] = state.game.cannons;

  turnLabel.textContent = state.winnerIndex === null ? active.label : state.game.cannons[state.winnerIndex].label;
  stateLabel.textContent = state.winnerIndex === null ? labelForPhase(state.phase) : "Winner";
  angleLabel.textContent = Math.round(active.angle);
  powerLabel.textContent = Math.round((displayedPower / MAX_POWER) * 100);
  powerFill.style.width = `${clamp((displayedPower / MAX_POWER) * 100, 0, 100)}%`;
  updateHealthReadout(playerOneHealth, "Player 1", playerOne, playerOneHealthText);
  updateHealthReadout(playerTwoHealth, "Player 2", playerTwo, playerTwoHealthText);
}

function labelForPhase(phase) {
  if (phase === "charging") {
    return "Charging";
  }

  if (phase === "firing") {
    return "Shot away";
  }

  return "Turn";
}

function animationLoop(timestamp) {
  const deltaSeconds = state.lastFrameTime ? Math.min((timestamp - state.lastFrameTime) / 1000, 0.034) : 0;
  state.lastFrameTime = timestamp;

  updateCharge(deltaSeconds);
  updateProjectile(deltaSeconds);
  updateHud();
  draw(deltaSeconds);

  requestAnimationFrame(animationLoop);
}

window.addEventListener("keydown", (event) => {
  if (event.code === "ArrowUp" || event.code === "ArrowRight") {
    event.preventDefault();
    adjustAngle(1);
  }

  if (event.code === "ArrowDown" || event.code === "ArrowLeft") {
    event.preventDefault();
    adjustAngle(-1);
  }

  if (event.code === "Space" && !event.repeat) {
    event.preventDefault();
    beginCharge();
  }

  if (event.code === "Enter" && state.winnerIndex !== null) {
    event.preventDefault();
    startNewGame();
  }
});

window.addEventListener("keyup", (event) => {
  if (event.code === "Space") {
    event.preventDefault();
    releaseShot();
  }
});

newMapButton.addEventListener("click", startNewGame);
window.addEventListener("resize", resizeCanvas);

resizeCanvas();
updateHud();
requestAnimationFrame(animationLoop);
