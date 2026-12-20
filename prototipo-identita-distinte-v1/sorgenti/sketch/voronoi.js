// Voronoi: ogni zona appartiene al seme più vicino
const seeds = [];

function setup() {
  createCanvas(400, 400);
  noLoop();
  for (let i = 0; i < 18; i++) seeds.push(createVector(random(width), random(height)));
}

function draw() {
  noStroke();
  const step = 4; // risoluzione: ogni quadratino guarda tutti i semi
  for (let x = 0; x < width; x += step) {
    for (let y = 0; y < height; y += step) {
      let best = 0;
      let bestD = Infinity;
      seeds.forEach((s, i) => {
        const d = (s.x - x) ** 2 + (s.y - y) ** 2; // basta il quadrato della distanza
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      });
      fill(25 + (best * 37) % 50, 70 + (best * 53) % 120, 70 + (best * 29) % 90);
      rect(x, y, step, step);
    }
  }
  fill(250);
  for (const s of seeds) circle(s.x, s.y, 6);
}

function mousePressed() {
  seeds.push(createVector(mouseX, mouseY));
  redraw();
}
