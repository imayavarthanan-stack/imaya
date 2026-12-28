const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

const state = {
  width: 960,
  height: 540,
  lastTime: 0,
  elapsed: 0,
  animationId: null
};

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
}

function update(dt) {
  state.elapsed += dt;
}

function render() {
  const { width, height, elapsed } = state;

  // Clear previous frame
  ctx.clearRect(0, 0, width, height);

  // Fill deep forest-night background
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, "#142024");
  bg.addColorStop(0.65, "#10191c");
  bg.addColorStop(1, "#0b1113");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle breathing ambient fog glow
  const driftX = width * 0.5 + Math.sin(elapsed * 0.35) * (width * 0.08);
  const driftY = height * 0.52 + Math.cos(elapsed * 0.25) * (height * 0.04);
  const fogRadius = Math.max(width, height) * 0.55;

  const fog = ctx.createRadialGradient(
    driftX,
    driftY,
    fogRadius * 0.08,
    driftX,
    driftY,
    fogRadius
  );
  fog.addColorStop(0, "rgba(170, 204, 198, 0.14)");
  fog.addColorStop(0.5, "rgba(110, 145, 142, 0.05)");
  fog.addColorStop(1, "rgba(10, 16, 18, 0)");

  ctx.fillStyle = fog;
  ctx.fillRect(0, 0, width, height);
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

  console.log("Fog Forest initialized — starting render loop.");
  state.animationId = window.requestAnimationFrame(gameLoop);
}

window.addEventListener("DOMContentLoaded", initGame);
