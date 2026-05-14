# Cannon Shooter

Cannon Shooter is a 2D, turn-based 1v1 browser game. Two cannons face each other across a randomly generated landscape. Players adjust their firing angle, hold the spacebar to charge a shot, and release to fire a cannonball through simple projectile physics.

## Version

Current coding version: `v0.4`

The project uses Git tags for release-style milestones:

- `v0.1`: first playable browser version
- `v0.2`: projectile boundary fix and cannon aiming/visual improvements
- `v0.3`: random starting player, player health, and multi-hit rounds
- `v0.4`: randomized turn-start cannon angles to reduce repeat-shot advantage
- `v0.5+`: minor gameplay and interface improvements
- `v1.0`: first complete stable version

## Tech Stack

The v0.4 stack stays close to the web platform:

- HTML
- CSS
- JavaScript modules
- Canvas 2D API
- Node.js built-in HTTP server
- Node.js built-in test runner

No frontend framework, rendering library, or server framework is used in v0.4.

## Architecture

```text
cannon_shooter/
  README.md
  package.json
  apps/
    server/
      src/
        server.mjs
        game-engine.mjs
      public/
        index.html
        styles.css
        app.js
  tests/
    game-engine.test.mjs
```

The server serves static browser assets. The browser owns the game loop, input handling, rendering, and local turn state. Shared gameplay rules live in `apps/server/src/game-engine.mjs`, which allows the same terrain and physics logic to be tested from Node.js.

## Gameplay Scope for v0.4

- Local 1v1 turn-based play on one browser window
- Left cannon faces right
- Right cannon faces left
- Random player starts each new map
- Randomized cannon angle at each turn start
- Arrow keys adjust the active cannon angle
- Holding space charges shot strength
- Releasing space fires the cannonball
- Short visible aim direction hint and shot power
- Cannonball gravity and terrain collision
- Projectile cleanup at world boundaries
- Player health and multi-hit rounds
- Random terrain generation on each new map
- Cartoon cannon visual style
- Reducing the opponent cannon to zero health wins the round

## Later Versions

Planned ideas for later versions include:

- Destructible terrain where cannonballs remove chunk-shaped parts of the map
- Terrain damage changing future shot paths, cannon positions, and round outcomes
- Wind and environmental effects
- Multiple cannon sprites
- Online multiplayer with WebSockets
- Match lobby and rematch flow
- Better terrain themes and scenery variation
- Sound effects and music

## Running Locally

```bash
npm run dev
```

Then open:

```text
http://127.0.0.1:4173
```

## Testing

```bash
npm test
```
