// Curva Z (ordine di Morton): si intrecciano i bit di x e y
const order = 4;
const n = 2 ** order; // 16 x 16 caselle

function zToXY(d) {
  let x = 0;
  let y = 0;
  for (let b = 0; b < order; b++) {
    x |= ((d >> (2 * b)) & 1) << b;
    y |= ((d >> (2 * b + 1)) & 1) << b;
  }
  return [x, y];
}

function setup() {
  createCanvas(400, 400);
  noLoop();
}

function draw() {
  background(27);
  const cell = width / n;
  strokeWeight(2);
  for (let d = 0; d < n * n - 1; d++) {
    const [x1, y1] = zToXY(d);
    const [x2, y2] = zToXY(d + 1);
    // In rosa i passi che saltano oltre la casella accanto
    const jump = abs(x1 - x2) + abs(y1 - y2) > 1;
    stroke(jump ? color(237, 34, 93, 140) : color(0, 244, 184));
    line((x1 + 0.5) * cell, (y1 + 0.5) * cell, (x2 + 0.5) * cell, (y2 + 0.5) * cell);
  }
}
