// Curva di Hilbert: il passo d della curva diventa una casella (x, y)
const order = 5;
const n = 2 ** order; // 32 x 32 caselle
let d = 0;

function d2xy(index) {
  let x = 0;
  let y = 0;
  let t = index;
  for (let s = 1; s < n; s *= 2) {
    const rx = 1 & (t / 2);
    const ry = 1 & (t ^ rx);
    if (ry === 0) {
      if (rx === 1) {
        x = s - 1 - x;
        y = s - 1 - y;
      }
      [x, y] = [y, x]; // ruota il quadrante
    }
    x += s * rx;
    y += s * ry;
    t = Math.floor(t / 4);
  }
  return [x, y];
}

function setup() {
  createCanvas(400, 400);
  background(27);
}

function draw() {
  const cell = width / n;
  stroke(0, 244, 184);
  strokeWeight(2);
  for (let k = 0; k < 8 && d < n * n - 1; k++, d++) {
    const [x1, y1] = d2xy(d);
    const [x2, y2] = d2xy(d + 1);
    line((x1 + 0.5) * cell, (y1 + 0.5) * cell, (x2 + 0.5) * cell, (y2 + 0.5) * cell);
  }
  if (d >= n * n - 1) noLoop();
}
