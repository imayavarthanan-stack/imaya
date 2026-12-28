const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

function init() {
  if (!ctx) {
    console.error("2D canvas context unavailable.");
    return;
  }

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Placeholder ambient fog gradient
  const fog = ctx.createRadialGradient(
    canvas.width / 2,
    canvas.height / 2,
    60,
    canvas.width / 2,
    canvas.height / 2,
    canvas.width * 0.65
  );
  fog.addColorStop(0, "rgba(180, 210, 205, 0.14)");
  fog.addColorStop(1, "rgba(10, 18, 20, 0)");

  ctx.fillStyle = fog;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  console.log("Fog Forest initialized.");
}

window.addEventListener("DOMContentLoaded", init);
