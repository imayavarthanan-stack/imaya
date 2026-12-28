const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");
const landmarkBadge = document.getElementById("landmark-badge");
const visibilityStatus = document.getElementById("visibility-status");
const navStatus = document.getElementById("nav-status");
const navHint = document.getElementById("nav-hint");
const hudLevel = document.getElementById("hud-level");
const hudScore = document.getElementById("hud-score");
const hudTimer = document.getElementById("hud-timer");
const hudProgress = document.getElementById("hud-progress");
const hudResource = document.getElementById("hud-resource");
const hudResourceRow = document.getElementById("hud-resource-row");
const onboardingHint = document.getElementById("onboarding-hint");
const victoryOverlay = document.getElementById("victory-overlay");
const victoryLevel = document.getElementById("victory-level");
const victoryLandmarks = document.getElementById("victory-landmarks");
const victoryTime = document.getElementById("victory-time");
const victoryScore = document.getElementById("victory-score");
const continueBtn = document.getElementById("continue-btn");
const replayBtn = document.getElementById("replay-btn");
const menuBtn = document.getElementById("menu-btn");
const restartHudBtn = document.getElementById("restart-hud-btn");
const startOverlay = document.getElementById("start-overlay");
const startBtn = document.getElementById("start-btn");

const MAX_RESOURCE = 100;
const FLARE_COST = 20;
const FLARE_DURATION = 4.5;

const state = {
  width: 960,
  height: 540,
  lastTime: 0,
  elapsed: 0,
  animationId: null,
  fogDensity: 0.12,
  visibilityLevel: "Clear",
  level: 1,
  score: 0,
  timeRemaining: 120,
  resource: 60,
  flareTimer: 0,
  hasMoved: false,
  started: false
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

// Lightweight procedural Web Audio sound effects (no external files required)
let audioCtx = null;

function playTone(freq, duration, type = "sine", volume = 0.08, slideTo = null) {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    if (!audioCtx) audioCtx = new AudioContextClass();
    if (audioCtx.state === "suspended") audioCtx.resume();

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, audioCtx.currentTime + duration);
    }

    gain.gain.setValueAtTime(volume, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  } catch {
    // Ignore audio errors if blocked by browser autoplay policy
  }
}

function playLandmarkChime() {
  playTone(523.25, 0.22, "triangle", 0.08);
  setTimeout(() => playTone(659.25, 0.28, "triangle", 0.07), 90);
}

function playSwitchSound() {
  playTone(320, 0.26, "sine", 0.09, 640);
}

function playFlareSound() {
  playTone(220, 0.35, "sawtooth", 0.05, 520);
}

function playVictorySound() {
  playTone(523.25, 0.25, "triangle", 0.08);
  setTimeout(() => playTone(659.25, 0.25, "triangle", 0.08), 110);
  setTimeout(() => playTone(783.99, 0.42, "triangle", 0.09), 220);
}

const environment = {
  pathPoints: [],
  trees: [],
  bushes: [],
  rocks: [],
  grass: [],
  decorations: [],
  landmarks: [],
  switches: [],
  fireflies: [],
  fogBands: []
};

let nearbySwitchId = null;
let fogReliefBonus = 0;

// Persistent landmark definitions stored by normalized position (0..1)
// so they remain consistent across resizes and fog changes.
const LANDMARK_DEFS = [
  {
    id: "trail-lantern-west",
    name: "West Trail Lantern",
    type: "lantern",
    nx: 0.22,
    nyOffset: -1,
    radius: 10,
    identifyRadius: 110
  },
  {
    id: "crossroads-signboard",
    name: "Old Crossroads Signboard",
    type: "signboard",
    nx: 0.42,
    nyOffset: -1.15,
    radius: 12,
    identifyRadius: 115
  },
  {
    id: "ancient-oak",
    name: "Ancient Hollow Oak",
    type: "distinctive-tree",
    nx: 0.6,
    nyOffset: 1.45,
    radius: 22,
    identifyRadius: 135
  },
  {
    id: "moss-monolith",
    name: "Standing Moss Monolith",
    type: "large-rock",
    nx: 0.76,
    nyOffset: -1.3,
    radius: 20,
    identifyRadius: 125
  },
  {
    id: "east-lantern-gate",
    name: "East Watch Lantern",
    type: "lantern",
    nx: 0.89,
    nyOffset: 1.05,
    radius: 10,
    identifyRadius: 110
  }
];

const L2_LANDMARK_DEFS = [
  {
    id: "l2-entry-lantern",
    name: "Deepwood Entry Lantern",
    type: "lantern",
    nx: 0.14,
    nyOffset: -1.0,
    radius: 10,
    identifyRadius: 105
  },
  {
    id: "l2-north-signpost",
    name: "Hollow Fork Signboard",
    type: "signboard",
    nx: 0.29,
    nyOffset: 1.25,
    radius: 12,
    identifyRadius: 110
  },
  {
    id: "l2-whispering-oak",
    name: "Whispering Elder Oak",
    type: "distinctive-tree",
    nx: 0.45,
    nyOffset: -1.35,
    radius: 22,
    identifyRadius: 125
  },
  {
    id: "l2-rune-stone",
    name: "Shattered Rune Stone",
    type: "large-rock",
    nx: 0.61,
    nyOffset: 1.35,
    radius: 20,
    identifyRadius: 120
  },
  {
    id: "l2-watch-oak",
    name: "Twin Canopy Sentinel",
    type: "distinctive-tree",
    nx: 0.77,
    nyOffset: -1.25,
    radius: 22,
    identifyRadius: 125
  },
  {
    id: "l2-sanctuary-gate",
    name: "Sanctuary Exit Lantern",
    type: "lantern",
    nx: 0.91,
    nyOffset: 0.95,
    radius: 10,
    identifyRadius: 110
  }
];

let activeLandmarkId = null;

// Ordered navigation route from starting landmark -> intermediate -> exit
const NAVIGATION_ROUTE = [
  "trail-lantern-west",
  "crossroads-signboard",
  "ancient-oak",
  "moss-monolith",
  "east-lantern-gate"
];

const L2_NAVIGATION_ROUTE = [
  "l2-entry-lantern",
  "l2-north-signpost",
  "l2-whispering-oak",
  "l2-rune-stone",
  "l2-watch-oak",
  "l2-sanctuary-gate"
];

function getActiveLandmarkDefs() {
  return state.level === 2 ? L2_LANDMARK_DEFS : LANDMARK_DEFS;
}

function getActiveRoute() {
  return state.level === 2 ? L2_NAVIGATION_ROUTE : NAVIGATION_ROUTE;
}

const navigation = {
  currentIndex: 0,
  reachedIds: new Set(),
  completed: false,
  exitWarning: ""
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
  if (state.level === 2) {
    // Deeper, tighter S-curve trail for Level 2
    return (
      height * 0.52 +
      Math.sin(t * Math.PI * 3.1 + 0.4) * (height * 0.16) +
      Math.cos(t * Math.PI * 5.2) * (height * 0.03)
    );
  }
  return (
    height * 0.56 +
    Math.sin(t * Math.PI * 2.1 - 0.6) * (height * 0.11) +
    Math.cos(t * Math.PI * 4.0) * (height * 0.025)
  );
}

function getPathHalfWidth(height) {
  const base = Math.max(46, Math.min(82, height * 0.11));
  return state.level === 2 ? base * 0.88 : base;
}

function isNearPath(x, y, width, height, padding = 0) {
  const centerY = getPathCenterY(x, width, height);
  return Math.abs(y - centerY) < getPathHalfWidth(height) + padding;
}

function buildEnvironment() {
  const { width, height } = state;
  const isLevel2 = state.level === 2;
  const rng = createRng(isLevel2 ? 88217 : 40921);

  environment.pathPoints = [];
  environment.trees = [];
  environment.bushes = [];
  environment.rocks = [];
  environment.grass = [];
  environment.decorations = [];
  environment.landmarks = [];
  environment.switches = [];
  environment.fireflies = [];
  environment.fogBands = [];
  nearbySwitchId = null;
  fogReliefBonus = 0;

  // 0. Distinctive landmarks at unique, persistent positions relative to the path
  const halfW = getPathHalfWidth(height);
  for (const def of getActiveLandmarkDefs()) {
    const x = width * def.nx;
    const pathY = getPathCenterY(x, width, height);
    const y = Math.min(Math.max(pathY + def.nyOffset * (halfW + 34), 48), height - 48);

    environment.landmarks.push({
      id: def.id,
      name: def.name,
      type: def.type,
      x,
      y,
      radius: def.radius,
      identifyRadius: def.identifyRadius
    });
  }

  // Interactive fog-clearing switches placed near the trail
  const switchPositions = isLevel2
    ? [
        { id: "sw-l2-1", name: "West Brazier Switch", nx: 0.22, offset: -0.7 },
        { id: "sw-l2-2", name: "Midwood Relay Switch", nx: 0.53, offset: 0.72 },
        { id: "sw-l2-3", name: "East Beacon Switch", nx: 0.84, offset: -0.7 }
      ]
    : [
        { id: "sw-l1-1", name: "Trail Brazier Switch", nx: 0.34, offset: 0.72 },
        { id: "sw-l1-2", name: "Ridge Beacon Switch", nx: 0.69, offset: -0.72 }
      ];

  for (const sw of switchPositions) {
    const x = width * sw.nx;
    const y = Math.min(
      Math.max(getPathCenterY(x, width, height) + sw.offset * (halfW + 18), 44),
      height - 44
    );
    environment.switches.push({
      id: sw.id,
      name: sw.name,
      x,
      y,
      radius: 10,
      interactRadius: 68,
      activated: false
    });
  }

  // 1. Winding walking path across the forest
  const segments = 56;
  for (let i = 0; i <= segments; i++) {
    const x = (i / segments) * width;
    const y = getPathCenterY(x, width, height);
    environment.pathPoints.push({ x, y });
  }

  // 2. Dark forest trees (denser and closer to the path in Level 2)
  const treeDivisor = isLevel2 ? 10500 : 14500;
  const treeClearance = isLevel2 ? 32 : 44;
  const treeCount = Math.floor((width * height) / treeDivisor);
  for (let i = 0; i < treeCount; i++) {
    const x = rng() * width;
    const y = rng() * height;
    if (isNearPath(x, y, width, height, treeClearance)) continue;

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
  const bushCount = Math.floor((width * height) / (isLevel2 ? 14500 : 19000));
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

  // 4. Rocks (additional obstacles in Level 2)
  const rockCount = Math.floor((width * height) / (isLevel2 ? 22000 : 36000));
  for (let i = 0; i < rockCount; i++) {
    const x = rng() * width;
    const y = rng() * height;
    if (isNearPath(x, y, width, height, isLevel2 ? 6 : 10)) continue;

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
  const logCount = isLevel2 ? 8 : 5;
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

  const mushroomClusters = isLevel2 ? 15 : 10;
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

    // Collide with solid landmarks
    for (const landmark of environment.landmarks) {
      const hit = resolveCircleCollision(rx, ry, pRadius, landmark.x, landmark.y, landmark.radius);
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

    if (!state.hasMoved) {
      state.hasMoved = true;
      if (onboardingHint) onboardingHint.classList.add("hidden");
    }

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

function identifyNearestLandmark() {
  let nearest = null;
  let nearestDist = Infinity;

  for (const landmark of environment.landmarks) {
    const dist = Math.hypot(player.x - landmark.x, player.y - landmark.y);
    if (dist <= landmark.identifyRadius && dist < nearestDist) {
      nearest = landmark;
      nearestDist = dist;
    }
  }

  const nextId = nearest ? nearest.id : null;
  if (nextId !== activeLandmarkId) {
    activeLandmarkId = nextId;
    if (landmarkBadge) {
      if (nearest) {
        landmarkBadge.textContent = `Landmark: ${nearest.name}`;
        landmarkBadge.classList.add("visible");
      } else {
        landmarkBadge.classList.remove("visible");
      }
    }
  }
}

function checkNearbySwitch() {
  let closest = null;
  let closestDist = Infinity;

  for (const sw of environment.switches) {
    if (sw.activated) continue;
    const dist = Math.hypot(player.x - sw.x, player.y - sw.y);
    if (dist <= sw.interactRadius && dist < closestDist) {
      closest = sw;
      closestDist = dist;
    }
  }

  nearbySwitchId = closest ? closest.id : null;
  if (landmarkBadge && !navigation.completed) {
    if (closest) {
      landmarkBadge.textContent = `Press E to activate ${closest.name}`;
      landmarkBadge.classList.add("visible");
    } else if (!activeLandmarkId) {
      landmarkBadge.classList.remove("visible");
    }
  }
}

function activateNearbySwitch() {
  if (navigation.completed || !nearbySwitchId) return;
  const sw = environment.switches.find((item) => item.id === nearbySwitchId);
  if (!sw || sw.activated) return;

  sw.activated = true;
  nearbySwitchId = null;

  // Environmental effect: thin the fog and reward the player
  fogReliefBonus = Math.min(0.32, fogReliefBonus + 0.12);
  state.fogDensity = Math.max(0.06, state.fogDensity - 0.2);
  state.score += 50;
  if (state.level >= 2) {
    state.resource = Math.min(MAX_RESOURCE, state.resource + 15);
  }

  if (landmarkBadge) {
    landmarkBadge.textContent = `${sw.name} activated! Fog thinned (+50 pts)`;
    landmarkBadge.classList.add("visible");
  }
  playSwitchSound();
}

function triggerLanternFlare() {
  if (navigation.completed || state.level < 2) return;

  if (state.resource < FLARE_COST) {
    if (landmarkBadge) {
      landmarkBadge.textContent = "Not enough lantern fuel!";
      landmarkBadge.classList.add("visible");
    }
    return;
  }

  state.resource = Math.max(0, state.resource - FLARE_COST);
  state.flareTimer = FLARE_DURATION;
  state.fogDensity = Math.max(0.05, state.fogDensity - 0.35);

  if (landmarkBadge) {
    landmarkBadge.textContent = `Lantern Flare active! (${Math.round(state.resource)}/${MAX_RESOURCE} fuel left)`;
    landmarkBadge.classList.add("visible");
  }
  playFlareSound();
}

function updateFog(dt) {
  if (state.flareTimer > 0) {
    state.flareTimer = Math.max(0, state.flareTimer - dt);
  }

  // Level 1 uses a gentler, slower fog cycle; Level 2 is faster and denser.
  const period = state.level === 2 ? 26 : 36;
  const cycle = Math.sin(state.elapsed * ((Math.PI * 2) / period) - Math.PI / 2);
  const maxFog = Math.max(0.28, (state.level === 2 ? 0.86 : 0.66) - fogReliefBonus);
  const minFog = Math.max(0.05, (state.level === 2 ? 0.24 : 0.08) - fogReliefBonus * 0.5);
  const flareReduction = state.flareTimer > 0 ? 0.42 : 0;
  const targetDensity = Math.max(
    0.05,
    minFog + ((cycle + 1) * 0.5) * (maxFog - minFog) - flareReduction
  );
  state.fogDensity += (targetDensity - state.fogDensity) * Math.min(1, dt * 3);

  let level = "Clear";
  if (state.fogDensity >= 0.62) {
    level = "Heavy Fog";
  } else if (state.fogDensity >= 0.34) {
    level = "Misty";
  }

  if (level !== state.visibilityLevel) {
    state.visibilityLevel = level;
  }

  if (visibilityStatus) {
    const pct = Math.round(state.fogDensity * 100);
    visibilityStatus.textContent = `Visibility: ${state.visibilityLevel} (${pct}% fog)`;
  }
}

function getCompassDirection(dx, dy) {
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (angle >= -22.5 && angle < 22.5) return "East";
  if (angle >= 22.5 && angle < 67.5) return "Southeast";
  if (angle >= 67.5 && angle < 112.5) return "South";
  if (angle >= 112.5 && angle < 157.5) return "Southwest";
  if (angle >= -67.5 && angle < -22.5) return "Northeast";
  if (angle >= -112.5 && angle < -67.5) return "North";
  if (angle >= -157.5 && angle < -112.5) return "Northwest";
  return "West";
}

function showFailureScreen(title, subtitle) {
  navigation.completed = true;
  keys.clear();

  if (victoryOverlay) victoryOverlay.classList.add("gameover");
  const titleEl = document.getElementById("victory-title");
  const subtitleEl = document.getElementById("victory-subtitle");
  if (titleEl) titleEl.textContent = title;
  if (subtitleEl) subtitleEl.textContent = subtitle;
  if (startBtn) {
    startBtn.addEventListener("click", () => {
      state.started = true;
      if (startOverlay) startOverlay.classList.add("hidden");
      playTone(440, 0.25, "triangle", 0.07, 660);
    });
  }
  if (continueBtn) {
    continueBtn.textContent = "Try Again";
    continueBtn.style.display = "none";
  }
  if (victoryLevel) victoryLevel.textContent = String(state.level);
  if (victoryLandmarks) {
    victoryLandmarks.textContent = `${navigation.reachedIds.size}/${getActiveRoute().length}`;
  }
  if (victoryTime) {
    victoryTime.textContent = formatTime(state.timeRemaining);
  }
  if (victoryScore) {
    victoryScore.textContent = String(state.score);
  }
  if (victoryOverlay) {
    victoryOverlay.classList.remove("hidden");
  }
}

function showVictoryScreen() {
  const route = getActiveRoute();
  if (victoryOverlay) victoryOverlay.classList.remove("gameover");
  const titleEl = document.getElementById("victory-title");
  const subtitleEl = document.getElementById("victory-subtitle");
  if (titleEl) {
    titleEl.textContent = state.level === 2 ? "Forest Cleared!" : "Level 1 Complete!";
  }
  if (subtitleEl) {
    subtitleEl.textContent = state.level === 2
      ? "You escaped the Deep Fog Forest!"
      : "You navigated through the Fog Forest.";
  }
  if (startBtn) {
    startBtn.addEventListener("click", () => {
      state.started = true;
      if (startOverlay) startOverlay.classList.add("hidden");
      playTone(440, 0.25, "triangle", 0.07, 660);
    });
  }
  if (continueBtn) {
    continueBtn.textContent = state.level === 2 ? "Play Again" : "Continue to Level 2";
    continueBtn.style.display = "inline-block";
  }
  if (victoryLevel) victoryLevel.textContent = String(state.level);
  if (victoryLandmarks) {
    victoryLandmarks.textContent = `${navigation.reachedIds.size}/${route.length}`;
  }
  if (victoryTime) {
    victoryTime.textContent = formatTime(state.timeRemaining);
  }
  if (victoryScore) {
    victoryScore.textContent = String(state.score);
  }
  if (victoryOverlay) {
    victoryOverlay.classList.remove("hidden");
  }
}

function resetLevel(targetLevel, resetScore = false) {
  state.level = targetLevel;
  state.timeRemaining = targetLevel === 2 ? 110 : 120;
  state.resource = 60;
  state.flareTimer = 0;
  state.fogDensity = targetLevel === 2 ? 0.28 : 0.12;
  state.visibilityLevel = "Clear";
  if (resetScore) {
    state.score = 0;
  }

  navigation.currentIndex = 0;
  navigation.reachedIds.clear();
  navigation.completed = false;
  navigation.exitWarning = "";
  activeLandmarkId = null;
  nearbySwitchId = null;
  fogReliefBonus = 0;

  buildEnvironment();

  keys.clear();
  player.x = Math.max(player.radius + 32, state.width * (targetLevel === 2 ? 0.08 : 0.1));
  player.y = getPathCenterY(player.x, state.width, state.height);
  player.facing = "right";
  player.moving = false;

  if (victoryOverlay) {
    victoryOverlay.classList.add("hidden");
    victoryOverlay.classList.remove("gameover");
  }
  if (landmarkBadge) landmarkBadge.classList.remove("visible");

  const levelSubtitle = document.querySelector("#hud p");
  if (levelSubtitle) {
    levelSubtitle.textContent = targetLevel === 2
      ? "Level 2 — Deep Fog"
      : "Level 1 — Guided Trail";
  }

  if (targetLevel === 1 && onboardingHint && resetScore) {
    state.hasMoved = false;
    onboardingHint.classList.remove("hidden");
  }
}

function startLevel2() {
  if (state.level === 2) {
    resetLevel(1, true);
    return;
  }
  resetLevel(2, false);
}

function updateNavigation() {
  const route = getActiveRoute();

  if (navigation.completed) {
    if (navStatus) navStatus.textContent = `Level ${state.level} Complete! (${route.length}/${route.length})`;
    if (navHint) navHint.textContent = "You guided your way safely through the Fog Forest.";
    return;
  }

  const targetId = route[navigation.currentIndex];
  const target = environment.landmarks.find((l) => l.id === targetId);
  const exitLandmark = environment.landmarks.find(
    (l) => l.id === route[route.length - 1]
  );

  if (!target) return;

  const distToTarget = Math.hypot(player.x - target.x, player.y - target.y);
  const reachRadius = Math.max(48, target.radius + player.radius + 26);

  if (distToTarget <= reachRadius) {
    navigation.reachedIds.add(target.id);
    navigation.exitWarning = "";
    state.score += 100;

    if (navigation.currentIndex < route.length - 1) {
      navigation.currentIndex += 1;
      playLandmarkChime();
    } else {
      navigation.completed = true;
      state.score += Math.floor(state.timeRemaining) * 2;
      playVictorySound();
      if (landmarkBadge) {
        landmarkBadge.textContent = "Exit Reached — Forest Cleared!";
        landmarkBadge.classList.add("visible");
      }
      showVictoryScreen();
      return;
    }
  } else if (
    exitLandmark &&
    target.id !== exitLandmark.id &&
    Math.hypot(player.x - exitLandmark.x, player.y - exitLandmark.y) <=
      exitLandmark.radius + player.radius + 32
  ) {
    // Prevent completing the level before reaching all required landmarks
    navigation.exitWarning = `Follow the route first: reach ${target.name}.`;
  } else {
    navigation.exitWarning = "";
  }

  const nextId = route[navigation.currentIndex];
  const nextTarget = environment.landmarks.find((l) => l.id === nextId);
  if (!nextTarget) return;

  const stepNum = navigation.currentIndex + 1;
  const total = route.length;
  const isExit = navigation.currentIndex === total - 1;
  const label = isExit ? "Exit" : "Objective";

  if (navStatus) {
    navStatus.textContent = `${label}: ${nextTarget.name} (${stepNum}/${total})`;
  }

  if (navHint) {
    if (navigation.exitWarning) {
      navHint.textContent = navigation.exitWarning;
    } else {
      const dx = nextTarget.x - player.x;
      const dy = nextTarget.y - player.y;
      const dist = Math.round(Math.hypot(dx, dy));
      const dir = getCompassDirection(dx, dy);

  // Check failure conditions: timer expired or Level 2 fuel depleted
  if (!navigation.completed) {
    if (state.timeRemaining <= 0) {
      showFailureScreen(
        "Time's Up!",
        "The fog swallowed the trail before you reached the exit."
      );
      return;
    }
    if (state.level === 2 && state.resource <= 0 && state.flareTimer <= 0) {
      showFailureScreen(
        "Lantern Extinguished!",
        "You ran out of lantern fuel in the deep fog."
      );
      return;
    }
  }

  if (state.flareTimer > 0) {
    navHint.textContent = `Flare Active! Head ${dir} (${dist}px away).`;
  } else if (state.visibilityLevel === "Heavy Fog" && dist > 180) {
    navHint.textContent = "Hint obscured by heavy fog — press [F] for a Flare.";
  } else if (state.visibilityLevel === "Misty") {
    navHint.textContent = `Hint: Head ${dir} through the mist.`;
  } else {
    navHint.textContent = `Hint: Head ${dir} (${dist}px away).`;
  }
    }
  }
}

function formatTime(seconds) {
  const clamped = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function updateHud(dt) {
  if (state.started && !navigation.completed && state.timeRemaining > 0) {
    state.timeRemaining = Math.max(0, state.timeRemaining - dt);
  }

  // Drain resource only during Level 2
  if (state.started && state.level >= 2 && !navigation.completed) {
    state.resource = Math.max(0, state.resource - dt * 1.4);
  }

  if (hudLevel) hudLevel.textContent = String(state.level);
  if (hudScore) hudScore.textContent = String(state.score);
  if (hudTimer) hudTimer.textContent = formatTime(state.timeRemaining);
  if (hudProgress) {
    hudProgress.textContent = `${navigation.reachedIds.size}/${getActiveRoute().length}`;
  }
  if (hudResource) {
    hudResource.textContent = `${Math.round(state.resource)}/${MAX_RESOURCE}`;
  }
  if (hudResourceRow) {
    hudResourceRow.classList.toggle("inactive", state.level < 2);
  }
}

function update(dt) {
  state.elapsed += dt;

  if (state.started && !navigation.completed) {
    updatePlayer(dt);
    identifyNearestLandmark();
    checkNearbySwitch();
    updateFog(dt);
  }
  updateNavigation();
  updateHud(dt);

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

function drawLandmarks() {
  const t = state.elapsed;

  const route = getActiveRoute();
  const nextTargetId = navigation.completed
    ? null
    : route[navigation.currentIndex];

  for (const landmark of environment.landmarks) {
    const isIdentified = landmark.id === activeLandmarkId;
    const isNextTarget = landmark.id === nextTargetId;
    const isReached = navigation.reachedIds.has(landmark.id);
    const pulse = 0.78 + 0.22 * Math.sin(t * 2.6 + landmark.x * 0.01);

    ctx.save();
    ctx.translate(landmark.x, landmark.y);

    if (isNextTarget) {
      // Objective beacon ring (dimmer in heavy fog to make navigation harder)
      const alphaScale = state.visibilityLevel === "Heavy Fog" ? 0.35 : 0.85;
      ctx.strokeStyle = `rgba(255, 217, 138, ${alphaScale * pulse})`;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, landmark.radius + 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (isReached) {
      ctx.strokeStyle = "rgba(125, 225, 175, 0.55)";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, landmark.radius + 10, 0, Math.PI * 2);
      ctx.stroke();
    } else if (isIdentified) {
      // Subtle highlight ring for the currently identified landmark
      ctx.strokeStyle = `rgba(215, 240, 210, ${0.42 * pulse})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, landmark.radius + 10, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (landmark.type === "lantern") {
      // Warm beacon glow that cuts clearly through the fog
      const glow = ctx.createRadialGradient(0, -18, 4, 0, -18, 105);
      glow.addColorStop(0, `rgba(255, 212, 118, ${0.42 * pulse})`);
      glow.addColorStop(0.5, `rgba(255, 180, 80, ${0.14 * pulse})`);
      glow.addColorStop(1, "rgba(255, 180, 80, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, -18, 105, 0, Math.PI * 2);
      ctx.fill();

      // Base shadow & iron post
      ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
      ctx.beginPath();
      ctx.ellipse(0, 8, 10, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "#2b2f31";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 6);
      ctx.lineTo(0, -24);
      ctx.lineTo(9, -24);
      ctx.stroke();

      // Hanging lantern glass
      ctx.fillStyle = "#ffe29a";
      ctx.fillRect(5, -21, 8, 10);
      ctx.strokeStyle = "#3c3022";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(5, -21, 8, 10);

      // Clearly label the visible exit destination
      if (landmark.id === route[route.length - 1]) {
        ctx.font = "bold 11px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = "rgba(255, 226, 154, 0.92)";
        ctx.fillText("EXIT", 0, -34);
      }
    } else if (landmark.type === "signboard") {
      // Shadow
      ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
      ctx.beginPath();
      ctx.ellipse(0, 10, 14, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Wooden post
      ctx.fillStyle = "#4c3624";
      ctx.fillRect(-3, -24, 6, 32);

      // Angled wooden direction boards
      ctx.fillStyle = "#7a5838";
      ctx.beginPath();
      ctx.moveTo(-20, -22);
      ctx.lineTo(14, -22);
      ctx.lineTo(22, -17);
      ctx.lineTo(14, -12);
      ctx.lineTo(-20, -12);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#2f2014";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = "#6a4b30";
      ctx.beginPath();
      ctx.moveTo(16, -9);
      ctx.lineTo(-14, -9);
      ctx.lineTo(-22, -4);
      ctx.lineTo(-14, 1);
      ctx.lineTo(16, 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (landmark.type === "distinctive-tree") {
      // Pale silver-cyan aura for high contrast through fog
      const aura = ctx.createRadialGradient(0, -10, 12, 0, -10, 74);
      aura.addColorStop(0, `rgba(140, 225, 200, ${0.18 * pulse})`);
      aura.addColorStop(1, "rgba(140, 225, 200, 0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, -10, 74, 0, Math.PI * 2);
      ctx.fill();

      // Wide ancient shadow
      ctx.fillStyle = "rgba(0, 0, 0, 0.48)";
      ctx.beginPath();
      ctx.ellipse(6, 12, 46, 26, 0, 0, Math.PI * 2);
      ctx.fill();

      // Thick gnarled trunk
      ctx.fillStyle = "#3a2e25";
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fill();

      // Glowing hollow rune ring
      ctx.strokeStyle = `rgba(140, 235, 205, ${0.55 * pulse})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.stroke();

      // Distinctive pale-emerald canopy
      ctx.fillStyle = "#1f4238";
      ctx.beginPath();
      ctx.arc(0, -14, 42, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#2b594b";
      ctx.beginPath();
      ctx.arc(-8, -20, 28, 0, Math.PI * 2);
      ctx.fill();
    } else if (landmark.type === "large-rock") {
      // Standing monolith shadow
      ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
      ctx.beginPath();
      ctx.ellipse(5, 10, 26, 12, 0, 0, Math.PI * 2);
      ctx.fill();

      // Tall stone slab
      ctx.fillStyle = "#6d7876";
      ctx.beginPath();
      ctx.moveTo(-20, 8);
      ctx.lineTo(-16, -24);
      ctx.lineTo(0, -34);
      ctx.lineTo(17, -22);
      ctx.lineTo(20, 8);
      ctx.closePath();
      ctx.fill();

      // Highlight edge
      ctx.fillStyle = "rgba(210, 230, 224, 0.22)";
      ctx.beginPath();
      ctx.moveTo(-14, -22);
      ctx.lineTo(0, -32);
      ctx.lineTo(0, 6);
      ctx.lineTo(-16, 6);
      ctx.closePath();
      ctx.fill();

      // Faint carved rune
      ctx.strokeStyle = `rgba(170, 235, 215, ${0.55 * pulse})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -22);
      ctx.lineTo(0, -2);
      ctx.moveTo(-6, -14);
      ctx.lineTo(6, -14);
      ctx.stroke();
    }

    ctx.restore();
  }
}

function drawFogOverlay() {
  const { width, height, fogDensity } = state;

  // Inner clear sight radius shrinks as fog thickens and expands during a Lantern Flare
  const flareBoost = state.flareTimer > 0 ? 185 : 0;
  const clearRadius = Math.max(75, 290 - fogDensity * 195 + flareBoost);
  const outerRadius = Math.max(clearRadius + 110, 560 - fogDensity * 260 + flareBoost);

  const fogOverlay = ctx.createRadialGradient(
    player.x,
    player.y,
    clearRadius,
    player.x,
    player.y,
    outerRadius
  );

  // Nearby surroundings stay easier to see than distant surroundings
  fogOverlay.addColorStop(0, `rgba(170, 192, 188, ${fogDensity * 0.08})`);
  fogOverlay.addColorStop(0.55, `rgba(130, 154, 150, ${fogDensity * 0.52})`);
  fogOverlay.addColorStop(1, `rgba(74, 94, 92, ${Math.min(0.88, fogDensity * 0.96)})`);

  ctx.fillStyle = fogOverlay;
  ctx.fillRect(0, 0, width, height);
}

function drawSwitches() {
  const t = state.elapsed;
  for (const sw of environment.switches) {
    const isNear = sw.id === nearbySwitchId && !sw.activated;
    const pulse = 0.75 + 0.25 * Math.sin(t * 3 + sw.x * 0.02);

    ctx.save();
    ctx.translate(sw.x, sw.y);

    if (sw.activated) {
      // Activated emerald beacon glow
      const glow = ctx.createRadialGradient(0, -8, 3, 0, -8, 68);
      glow.addColorStop(0, `rgba(110, 235, 175, ${0.4 * pulse})`);
      glow.addColorStop(1, "rgba(110, 235, 175, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, -8, 68, 0, Math.PI * 2);
      ctx.fill();
    } else if (isNear) {
      ctx.strokeStyle = `rgba(255, 220, 140, ${0.75 * pulse})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Pedestal shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.beginPath();
    ctx.ellipse(0, 8, 12, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Stone pedestal base
    ctx.fillStyle = "#485250";
    ctx.fillRect(-8, -6, 16, 14);
    ctx.strokeStyle = "#262c2b";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-8, -6, 16, 14);

    // Switch orb / lever crystal
    ctx.fillStyle = sw.activated ? "#7ef5bc" : "#c98b52";
    ctx.beginPath();
    ctx.arc(0, -10, 6, 0, Math.PI * 2);
    ctx.fill();

    if (isNear) {
      ctx.font = "bold 11px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffe6a6";
      ctx.fillText("[E]", 0, -22);
    }

    ctx.restore();
  }
}

function drawCompassArrow() {
  if (navigation.completed) return;
  const route = getActiveRoute();
  const target = environment.landmarks.find((l) => l.id === route[navigation.currentIndex]);
  if (!target) return;

  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 64) return;

  const angle = Math.atan2(dy, dx);
  const orbitRadius = 38;
  const alpha =
    state.flareTimer > 0
      ? 0.95
      : state.visibilityLevel === "Heavy Fog"
        ? 0.28
        : 0.72;

  ctx.save();
  ctx.translate(player.x + Math.cos(angle) * orbitRadius, player.y + Math.sin(angle) * orbitRadius);
  ctx.rotate(angle);
  ctx.fillStyle = `rgba(255, 222, 140, ${alpha})`;
  ctx.beginPath();
  ctx.moveTo(8, 0);
  ctx.lineTo(-5, -5);
  ctx.lineTo(-2.5, 0);
  ctx.lineTo(-5, 5);
  ctx.closePath();
  ctx.fill();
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
  drawFogOverlay();
  drawCompassArrow();
  drawSwitches();
  drawLandmarks();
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
    if (event.code === "KeyE" && !event.repeat) {
      activateNearbySwitch();
    }
    if ((event.code === "KeyF" || event.code === "Space") && !event.repeat) {
      event.preventDefault();
      triggerLanternFlare();
    }
    keys.add(event.code);
  });

  window.addEventListener("keyup", (event) => {
    keys.delete(event.code);
  });

  window.addEventListener("blur", () => {
    keys.clear();
  });

  if (startBtn) {
    startBtn.addEventListener("click", () => {
      state.started = true;
      if (startOverlay) startOverlay.classList.add("hidden");
      playTone(440, 0.25, "triangle", 0.07, 660);
    });
  }
  if (continueBtn) {
    continueBtn.addEventListener("click", startLevel2);
  }
  if (replayBtn) {
    replayBtn.addEventListener("click", () => resetLevel(state.level, true));
  }
  if (menuBtn) {
    menuBtn.addEventListener("click", () => {
      resetLevel(1, true);
      state.started = false;
      if (startOverlay) startOverlay.classList.remove("hidden");
    });
  }
  if (restartHudBtn) {
    restartHudBtn.addEventListener("click", () => resetLevel(state.level, true));
  }

  state.animationId = window.requestAnimationFrame(gameLoop);
}

window.addEventListener("DOMContentLoaded", initGame);
