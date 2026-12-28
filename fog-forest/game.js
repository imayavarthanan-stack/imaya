const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

const state = {
  width: 960,
  height: 540,
  lastTime: 0,
  elapsed: 0,
  animationId: null
};

const keys = new Set();

const player = {
  x: 120,
  y: 300,
  radius: 14,
  speed: 210,
  facing: "right",
  moving: false,
  walkTime: 0,
  initialized: false
};

const environment = {
  pathPoints: [],
  trees: [],
  bushes: [],
  rocks: [],
  grass: [],
  decorations: [],
  fireflies: [],
  fogBands: []
};

// Simple deterministic pseudo-random generator so the forest layout is stable on resize
function createRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function getPathCenterY(x, width, height) {
  const t = x / Math.max(width, 1);
  return (
    height * 0.56 +
    Math.sin(t * Math.PI * 2.1 - 0.6) * (height * 0.11) +
    Math.cos(t * Math.PI * 4.0) * (height * 0.025)
  );
}

function getPathHalfWidth(height) {
  return Math.max(46, Math.min(82, height * 0.11));
}

function isNearPath(x, y, width, height, padding = 0) {
  const centerY = getPathCenterY(x, width, height);
  return Math.abs(y - centerY) < getPathHalfWidth(height) + padding;
}

function buildEnvironment() {
  const { width, height } = state;
  const rng = createRng(40921);

  environment.pathPoints = [];
  environment.trees = [];
  environment.bushes = [];
  environment.rocks = [];
  environment.grass = [];
  environment.decorations = [];
  environment.fireflies = [];
  environment.fogBands = [];

  // 1. Winding walking path waypoints across the forest
  const segments = 48;
  for (let i = 0; i <= segments; i++) {
    const x = (i / segments) * width;
    const y = getPathCenterY(x, width, height);
    environment.pathPoints.push({ x, y });
  }

  // 2. Dark forest trees (kept clear of the navigable path)
  const treeCount = Math.floor((width * height) / 14500);
  for (let i = 0; i < treeCount; i++) {
    const x = rng() * width;
    const y = rng() * height;
    if (isNearPath(x, y, width, height, 44)) continue;

    environment.trees.push({
      x,
      y,
      trunkRadius: 9 + rng() * 7,
      canopyRadius: 34 + rng() * 34,
      hueShift: rng(),
      swayOffset: rng() * Math.PI * 2
    });
  }
  environment.trees.sort((a, b) => a.y - b.y);

  // 3. Bushes flanking the path and nestled near trees
  const bushCount = Math.floor((width * height) / 19000);
  for (let i = 0; i < bushCount; i++) {
    const x = rng() * width;
    const y = rng() * height;
    if (isNearPath(x, y, width, height, 14)) continue;

    environment.bushes.push({
      x,
      y,
      radius: 12 + rng() * 14,
      lobes: 3 + Math.floor(rng() * 3),
      tone: rng()
    });
  }

  // 4. Rocks (mostly off-path, with a few small pebbles near the edge)
  const rockCount = Math.floor((width * height) / 36000);
  for (let i = 0; i < rockCount; i++) {
    const x = rng() * width;
    const y = rng() * height;
    if (isNearPath(x, y, width, height, 10)) continue;

    environment.rocks.push({
      x,
      y,
      rx: 8 + rng() * 14,
      ry: 6 + rng() * 10,
      angle: (rng() - 0.5) * 0.9,
      shade: rng()
    });
  }

  // 5. Grass tufts scattered across the forest floor
  const grassCount = Math.floor((width * height) / 4800);
  for (let i = 0; i < grassCount; i++) {
    const x = rng() * width;
    const y = rng() * height;
    if (isNearPath(x, y, width, height, -6)) continue;

    environment.grass.push({
      x,
      y,
      blades: 3 + Math.floor(rng() * 3),
      height: 6 + rng() * 8,
      swayOffset: rng() * Math.PI * 2
    });
  }

  // 6. Environmental decorations: fallen logs and glowing mushrooms
  const logCount = 5;
  for (let i = 0; i < logCount; i++) {
    const x = width * (0.1 + rng() * 0.8);
    const y = rng() * height;
    if (isNearPath(x, y, width, height, 34)) continue;

    environment.decorations.push({
      type: "log",
      x,
      y,
      length: 44 + rng() * 34,
      thickness: 8 + rng() * 5,
      angle: (rng() - 0.5) * 1.1
    });
  }

  const mushroomClusters = 10;
  for (let i = 0; i < mushroomClusters; i++) {
    const x = rng() * width;
    const y = rng() * height;
    if (isNearPath(x, y, width, height, 18)) continue;

    environment.decorations.push({
      type: "mushrooms",
      x,
      y,
      count: 2 + Math.floor(rng() * 3),
      phase: rng() * Math.PI * 2
    });
  }

  // 7. Ambient fireflies drifting near the path
  const fireflyCount = 24;
  for (let i = 0; i < fireflyCount; i++) {
    environment.fireflies.push({
      x: rng() * width,
      y: rng() * height,
      radius: 1.5 + rng() * 2,
      speedX: (rng() - 0.5) * 14,
      speedY: (rng() - 0.5) * 10,
      phase: rng() * Math.PI * 2
    });
  }

  // 8. Drifting fog bands for atmospheric depth
  for (let i = 0; i < 6; i++) {
    environment.fogBands.push({
      x: rng() * width,
      y: (i / 5) * height,
      width: width * (0.45 + rng() * 0.35),
      height: height * (0.16 + rng() * 0.14),
      speed: 8 + rng() * 14,
      alpha: 0.035 + rng() * 0.04
    });
  }
}

function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = window.innerWidth;
  const height = window.innerHeight;

  state.width = width;
  state.height = height;

  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  buildEnvironment();

  if (!player.initialized) {
    player.x = Math.max(player.radius + 32, width * 0.1);
    player.y = getPathCenterY(player.x, width, height);
    player.initialized = true;
  } else {
    player.x = Math.min(Math.max(player.x, player.radius), width - player.radius);
    player.y = Math.min(Math.max(player.y, player.radius), height - player.radius);
  }
}

function resolveCircleCollision(px, py, pRadius, ox, oy, oRadius) {
  const dx = px - ox;
  const dy = py - oy;
  const distSq = dx * dx + dy * dy;
  const minDist = pRadius + oRadius;

  if (distSq >= minDist * minDist) {
    return { x: px, y: py, collided: false };
  }

  const dist = Math.sqrt(distSq);
  if (dist === 0) {
    return { x: px + minDist, y: py, collided: true };
  }

  const push = minDist - dist;
  return {
    x: px + (dx / dist) * push,
    y: py + (dy / dist) * push,
    collided: true
  };
}

function resolveObstacleCollisions(x, y) {
  let rx = x;
  let ry = y;
  const pRadius = player.radius * 0.85;

  // Run two passes to prevent wedging between adjacent obstacles
  for (let pass = 0; pass < 2; pass++) {
    // Collide with tree trunks
    for (const tree of environment.trees) {
      const hit = resolveCircleCollision(rx, ry, pRadius, tree.x, tree.y, tree.trunkRadius + 2);
      rx = hit.x;
      ry = hit.y;
    }

    // Collide with rocks
    for (const rock of environment.rocks) {
      const rockRadius = Math.max(rock.rx, rock.ry) * 0.85;
      const hit = resolveCircleCollision(rx, ry, pRadius, rock.x, rock.y, rockRadius);
      rx = hit.x;
      ry = hit.y;
    }
  }

  // Clamp inside canvas boundaries after collision push-out
  const padX = player.radius + 4;
  const padY = player.radius + 4;
  rx = Math.min(Math.max(rx, padX), state.width - padX);
  ry = Math.min(Math.max(ry, padY), state.height - padY);

  return { x: rx, y: ry };
}

function updatePlayer(dt) {
  let dx = 0;
  let dy = 0;

  if (keys.has("KeyW") || keys.has("ArrowUp")) dy -= 1;
  if (keys.has("KeyS") || keys.has("ArrowDown")) dy += 1;
  if (keys.has("KeyA") || keys.has("ArrowLeft")) dx -= 1;
  if (keys.has("KeyD") || keys.has("ArrowRight")) dx += 1;

  if (dx !== 0 || dy !== 0) {
    const length = Math.hypot(dx, dy);
    dx /= length;
    dy /= length;

    const moveX = dx * player.speed * dt;
    const moveY = dy * player.speed * dt;

    // Resolve horizontal and vertical axes separately for smooth edge sliding
    const afterX = resolveObstacleCollisions(player.x + moveX, player.y);
    const afterY = resolveObstacleCollisions(afterX.x, afterX.y + moveY);

    player.x = afterY.x;
    player.y = afterY.y;
    player.moving = true;
    player.walkTime += dt * 10;

    if (Math.abs(dx) > Math.abs(dy)) {
      player.facing = dx > 0 ? "right" : "left";
    } else {
      player.facing = dy > 0 ? "down" : "up";
    }
  } else {
    player.moving = false;
    const settled = resolveObstacleCollisions(player.x, player.y);
    player.x = settled.x;
    player.y = settled.y;
  }
}

function update(dt) {
  state.elapsed += dt;

  updatePlayer(dt);

  const { width, height } = state;

  for (const fly of environment.fireflies) {
    fly.x += fly.speedX * dt;
    fly.y += fly.speedY * dt;

    if (fly.x < -10) fly.x = width + 10;
    if (fly.x > width + 10) fly.x = -10;
    if (fly.y < -10) fly.y = height + 10;
    if (fly.y > height + 10) fly.y = -10;
  }

  for (const band of environment.fogBands) {
    band.x += band.speed * dt;
    if (band.x - band.width * 0.5 > width) {
      band.x = -band.width * 0.5;
    }
  }
}

function drawBackground() {
  const { width, height } = state;

  // Base dark forest ground
  const ground = ctx.createLinearGradient(0, 0, 0, height);
  ground.addColorStop(0, "#0f1a19");
  ground.addColorStop(0.5, "#152320");
  ground.addColorStop(1, "#0d1514");
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, width, height);

  // Subtle moonlight wash across the center
  const moonWash = ctx.createRadialGradient(
    width * 0.5,
    height * 0.45,
    40,
    width * 0.5,
    height * 0.45,
    Math.max(width, height) * 0.65
  );
  moonWash.addColorStop(0, "rgba(120, 155, 148, 0.14)");
  moonWash.addColorStop(1, "rgba(8, 12, 12, 0.35)");
  ctx.fillStyle = moonWash;
  ctx.fillRect(0, 0, width, height);
}

function drawWalkingPath() {
  const { height } = state;
  const points = environment.pathPoints;
  if (points.length < 2) return;

  const halfW = getPathHalfWidth(height);

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Soft mossy border
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i].x, points[i].y);
  }
  ctx.strokeStyle = "#223029";
  ctx.lineWidth = halfW * 2 + 22;
  ctx.stroke();

  // Main packed-earth path
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i].x, points[i].y);
  }
  ctx.strokeStyle = "#2c2a24";
  ctx.lineWidth = halfW * 2;
  ctx.stroke();

  // Worn lighter center trail
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i].x, points[i].y);
  }
  ctx.strokeStyle = "rgba(92, 86, 72, 0.38)";
  ctx.lineWidth = halfW * 1.15;
  ctx.stroke();

  // Subtle stepping stones along the center
  ctx.fillStyle = "rgba(74, 78, 74, 0.45)";
  for (let i = 2; i < points.length - 1; i += 4) {
    const p = points[i];
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + (i % 8 === 0 ? -10 : 10), 11, 6, (i % 5) * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawGrass() {
  const t = state.elapsed;
  ctx.strokeStyle = "#253e34";
  ctx.lineWidth = 1.5;

  for (const tuft of environment.grass) {
    const sway = Math.sin(t * 1.2 + tuft.swayOffset) * 2.2;
    for (let b = 0; b < tuft.blades; b++) {
      const offsetX = (b - (tuft.blades - 1) / 2) * 3.5;
      ctx.beginPath();
      ctx.moveTo(tuft.x + offsetX, tuft.y);
      ctx.quadraticCurveTo(
        tuft.x + offsetX + sway * 0.5,
        tuft.y - tuft.height * 0.6,
        tuft.x + offsetX + sway,
        tuft.y - tuft.height
      );
      ctx.stroke();
    }
  }
}

function drawDecorations() {
  const t = state.elapsed;

  for (const item of environment.decorations) {
    if (item.type === "log") {
      ctx.save();
      ctx.translate(item.x, item.y);
      ctx.rotate(item.angle);

      // Shadow
      ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
      ctx.beginPath();
      ctx.roundRect(-item.length / 2 + 2, -item.thickness / 2 + 4, item.length, item.thickness, 4);
      ctx.fill();

      // Bark
      ctx.fillStyle = "#31241c";
      ctx.beginPath();
      ctx.roundRect(-item.length / 2, -item.thickness / 2, item.length, item.thickness, 4);
      ctx.fill();

      // Moss strip
      ctx.fillStyle = "rgba(44, 78, 58, 0.65)";
      ctx.beginPath();
      ctx.roundRect(-item.length * 0.3, -item.thickness / 2, item.length * 0.45, item.thickness * 0.45, 2);
      ctx.fill();

      ctx.restore();
    } else if (item.type === "mushrooms") {
      const pulse = 0.6 + 0.4 * Math.sin(t * 2.2 + item.phase);
      for (let i = 0; i < item.count; i++) {
        const mx = item.x + (i - 1) * 7;
        const my = item.y + (i % 2 === 0 ? -2 : 3);

        // Soft glow
        const glow = ctx.createRadialGradient(mx, my - 3, 1, mx, my - 3, 11);
        glow.addColorStop(0, `rgba(120, 230, 195, ${0.32 * pulse})`);
        glow.addColorStop(1, "rgba(120, 230, 195, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(mx, my - 3, 11, 0, Math.PI * 2);
        ctx.fill();

        // Stem & cap
        ctx.fillStyle = "#b8d0c7";
        ctx.fillRect(mx - 1, my - 2, 2, 4);
        ctx.fillStyle = "#7adcc0";
        ctx.beginPath();
        ctx.arc(mx, my - 3, 3.2, Math.PI, 0);
        ctx.fill();
      }
    }
  }
}

function drawRocks() {
  for (const rock of environment.rocks) {
    ctx.save();
    ctx.translate(rock.x, rock.y);
    ctx.rotate(rock.angle);

    // Ground shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.beginPath();
    ctx.ellipse(3, 4, rock.rx, rock.ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Stone body
    const tone = Math.floor(58 + rock.shade * 26);
    ctx.fillStyle = `rgb(${tone}, ${tone + 6}, ${tone + 5})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, rock.rx, rock.ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle top highlight
    ctx.fillStyle = "rgba(180, 200, 195, 0.14)";
    ctx.beginPath();
    ctx.ellipse(-rock.rx * 0.25, -rock.ry * 0.28, rock.rx * 0.45, rock.ry * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

function drawBushes() {
  for (const bush of environment.bushes) {
    // Shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.3)";
    ctx.beginPath();
    ctx.ellipse(bush.x + 2, bush.y + 5, bush.radius * 1.15, bush.radius * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();

    const baseColor = bush.tone > 0.5 ? "#172d25" : "#1b3329";
    ctx.fillStyle = baseColor;
    for (let i = 0; i < bush.lobes; i++) {
      const angle = (i / bush.lobes) * Math.PI * 2;
      const lx = bush.x + Math.cos(angle) * (bush.radius * 0.42);
      const ly = bush.y + Math.sin(angle) * (bush.radius * 0.3);
      ctx.beginPath();
      ctx.arc(lx, ly, bush.radius * 0.65, 0, Math.PI * 2);
      ctx.fill();
    }

    // Highlight crown
    ctx.fillStyle = "rgba(70, 120, 96, 0.22)";
    ctx.beginPath();
    ctx.arc(bush.x - bush.radius * 0.18, bush.y - bush.radius * 0.22, bush.radius * 0.42, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTrees() {
  const t = state.elapsed;

  for (const tree of environment.trees) {
    const sway = Math.sin(t * 0.7 + tree.swayOffset) * 2.5;

    // Ground shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.38)";
    ctx.beginPath();
    ctx.ellipse(tree.x + 8, tree.y + 10, tree.canopyRadius * 0.92, tree.canopyRadius * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();

    // Trunk
    ctx.fillStyle = "#201a16";
    ctx.beginPath();
    ctx.arc(tree.x, tree.y, tree.trunkRadius, 0, Math.PI * 2);
    ctx.fill();

    // Outer dark canopy
    ctx.fillStyle = tree.hueShift > 0.5 ? "#0d1b18" : "#10201c";
    ctx.beginPath();
    ctx.arc(tree.x + sway * 0.6, tree.y - 6, tree.canopyRadius, 0, Math.PI * 2);
    ctx.fill();

    // Mid canopy layer
    ctx.fillStyle = tree.hueShift > 0.5 ? "#132923" : "#162e26";
    ctx.beginPath();
    ctx.arc(tree.x + sway - tree.canopyRadius * 0.12, tree.y - 10, tree.canopyRadius * 0.72, 0, Math.PI * 2);
    ctx.fill();

    // Subtle moonlight rim
    ctx.fillStyle = "rgba(130, 175, 162, 0.08)";
    ctx.beginPath();
    ctx.arc(tree.x + sway - tree.canopyRadius * 0.22, tree.y - 14, tree.canopyRadius * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawAtmosphere() {
  const { width, height, elapsed } = state;

  // Drifting fog bands
  for (const band of environment.fogBands) {
    const grad = ctx.createRadialGradient(
      band.x,
      band.y,
      band.height * 0.1,
      band.x,
      band.y,
      band.width * 0.55
    );
    grad.addColorStop(0, `rgba(175, 205, 200, ${band.alpha})`);
    grad.addColorStop(1, "rgba(175, 205, 200, 0)");

    ctx.fillStyle = grad;
    ctx.fillRect(band.x - band.width * 0.6, band.y - band.height, band.width * 1.2, band.height * 2);
  }

  // Glowing fireflies
  for (const fly of environment.fireflies) {
    const alpha = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(elapsed * 2.4 + fly.phase));
    const glow = ctx.createRadialGradient(fly.x, fly.y, 0.5, fly.x, fly.y, fly.radius * 5);
    glow.addColorStop(0, `rgba(215, 245, 165, ${alpha * 0.85})`);
    glow.addColorStop(1, "rgba(215, 245, 165, 0)");

    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(fly.x, fly.y, fly.radius * 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgba(240, 255, 200, ${alpha})`;
    ctx.beginPath();
    ctx.arc(fly.x, fly.y, fly.radius * 0.65, 0, Math.PI * 2);
    ctx.fill();
  }

  // Atmospheric vignette
  const vignette = ctx.createRadialGradient(
    width * 0.5,
    height * 0.5,
    Math.min(width, height) * 0.32,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.72
  );
  vignette.addColorStop(0, "rgba(0, 0, 0, 0)");
  vignette.addColorStop(1, "rgba(4, 8, 9, 0.62)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);
}

function drawPlayer() {
  const { x, y, facing, moving, walkTime } = player;
  const bob = moving ? Math.sin(walkTime * 2) * 2.2 : Math.sin(state.elapsed * 2.4) * 0.8;
  const stride = moving ? Math.sin(walkTime) * 4.5 : 0;

  ctx.save();
  ctx.translate(x, y);

  // Soft warm lantern aura around the player
  const lanternOffsetX = facing === "left" ? -13 : facing === "right" ? 13 : 9;
  const lanternOffsetY = facing === "up" ? -8 : facing === "down" ? 6 : 2;
  const glow = ctx.createRadialGradient(
    lanternOffsetX,
    lanternOffsetY + bob,
    4,
    lanternOffsetX,
    lanternOffsetY + bob,
    92
  );
  glow.addColorStop(0, "rgba(255, 214, 130, 0.28)");
  glow.addColorStop(0.5, "rgba(240, 175, 90, 0.08)");
  glow.addColorStop(1, "rgba(240, 175, 90, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(lanternOffsetX, lanternOffsetY + bob, 92, 0, Math.PI * 2);
  ctx.fill();

  // Ground shadow
  ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
  ctx.beginPath();
  ctx.ellipse(0, 12, 13, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Animated feet/boots
  ctx.fillStyle = "#1c1816";
  ctx.beginPath();
  ctx.ellipse(-4, 9 + stride * 0.4, 3.8, 2.8, 0, 0, Math.PI * 2);
  ctx.ellipse(4, 9 - stride * 0.4, 3.8, 2.8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cloak body
  ctx.fillStyle = "#2b4248";
  ctx.beginPath();
  ctx.moveTo(0, -14 + bob);
  ctx.quadraticCurveTo(13, -4 + bob, 11, 9 + bob);
  ctx.quadraticCurveTo(0, 12 + bob, -11, 9 + bob);
  ctx.quadraticCurveTo(-13, -4 + bob, 0, -14 + bob);
  ctx.fill();

  // Cloak trim highlight
  ctx.strokeStyle = "#486b72";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Hooded head
  ctx.fillStyle = "#23363b";
  ctx.beginPath();
  ctx.arc(0, -10 + bob, 8.5, 0, Math.PI * 2);
  ctx.fill();

  // Directional face / eyes when not facing away
  if (facing !== "up") {
    const faceOffsetX = facing === "left" ? -3 : facing === "right" ? 3 : 0;
    const faceOffsetY = facing === "down" ? -8.5 : -9.5;
    ctx.fillStyle = "#d9c7b2";
    ctx.beginPath();
    ctx.ellipse(faceOffsetX, faceOffsetY + bob, 4.2, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#162022";
    ctx.beginPath();
    ctx.arc(faceOffsetX - 1.5, faceOffsetY + bob, 0.9, 0, Math.PI * 2);
    ctx.arc(faceOffsetX + 1.5, faceOffsetY + bob, 0.9, 0, Math.PI * 2);
    ctx.fill();
  }

  // Lantern in hand
  ctx.fillStyle = "#ffd98a";
  ctx.beginPath();
  ctx.arc(lanternOffsetX, lanternOffsetY + bob, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#5c4a2e";
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.restore();
}

function render() {
  ctx.clearRect(0, 0, state.width, state.height);

  drawBackground();
  drawWalkingPath();
  drawGrass();
  drawDecorations();
  drawRocks();
  drawBushes();
  drawPlayer();
  drawTrees();
  drawAtmosphere();
}

function gameLoop(timestamp) {
  const dt = state.lastTime ? Math.min((timestamp - state.lastTime) / 1000, 0.05) : 0;
  state.lastTime = timestamp;

  update(dt);
  render();

  state.animationId = window.requestAnimationFrame(gameLoop);
}

function initGame() {
  if (!canvas || !ctx) {
    console.error("Failed to initialize Fog Forest: 2D canvas context unavailable.");
    return;
  }

  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);

  window.addEventListener("keydown", (event) => {
    if (
      event.code === "ArrowUp" ||
      event.code === "ArrowDown" ||
      event.code === "ArrowLeft" ||
      event.code === "ArrowRight"
    ) {
      event.preventDefault();
    }
    keys.add(event.code);
  });

  window.addEventListener("keyup", (event) => {
    keys.delete(event.code);
  });

  window.addEventListener("blur", () => {
    keys.clear();
  });

  console.log("Fog Forest Phase 05 — Collision detection initialized.");
  state.animationId = window.requestAnimationFrame(gameLoop);
}

window.addEventListener("DOMContentLoaded", initGame);
