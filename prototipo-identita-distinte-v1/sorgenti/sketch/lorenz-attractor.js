// Attrattore di Lorenz (modello del 1963): due partenze quasi uguali
const sigma = 10, rho = 28, beta = 8 / 3, dt = 0.005;
const a = { x: 1, y: 1, z: 1 };
const b = { x: 1.0001, y: 1, z: 1 }; // differenza: un decimillesimo

function step(p) {
  const dx = sigma * (p.y - p.x);
  const dy = p.x * (rho - p.z) - p.y;
  const dz = p.x * p.y - beta * p.z;
  p.x += dx * dt;
  p.y += dy * dt;
  p.z += dz * dt;
}

function setup() {
  createCanvas(400, 400);
  background(27);
}

function draw() {
  for (let i = 0; i < 10; i++) {
    const a0 = { ...a };
    const b0 = { ...b };
    step(a);
    step(b);
    stroke(0, 244, 184, 150);
    line(200 + a0.x * 7, 390 - a0.z * 7, 200 + a.x * 7, 390 - a.z * 7);
    stroke(237, 34, 93, 150);
    line(200 + b0.x * 7, 390 - b0.z * 7, 200 + b.x * 7, 390 - b.z * 7);
  }
}
