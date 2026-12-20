// Delaunay: un triangolo è valido se il suo cerchio circoscritto è vuoto
const pts = [];

function setup() {
  createCanvas(400, 400);
  noLoop();
  for (let i = 0; i < 24; i++) pts.push(createVector(random(30, 370), random(30, 370)));
}

function circumcircle(a, b, c) {
  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
  if (abs(d) < 1e-9) return null; // tre punti allineati: nessun cerchio
  const a2 = a.x * a.x + a.y * a.y;
  const b2 = b.x * b.x + b.y * b.y;
  const c2 = c.x * c.x + c.y * c.y;
  const x = (a2 * (b.y - c.y) + b2 * (c.y - a.y) + c2 * (a.y - b.y)) / d;
  const y = (a2 * (c.x - b.x) + b2 * (a.x - c.x) + c2 * (b.x - a.x)) / d;
  return { x, y, r: dist(x, y, a.x, a.y) };
}

function draw() {
  background(27);
  stroke(0, 244, 184);
  noFill();
  // Forza bruta: prova tutte le terne. Lento con tanti punti, ma si legge bene.
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      for (let k = j + 1; k < pts.length; k++) {
        const c = circumcircle(pts[i], pts[j], pts[k]);
        if (!c) continue;
        const empty = pts.every((p, m) =>
          m === i || m === j || m === k || dist(p.x, p.y, c.x, c.y) > c.r - 1e-6);
        if (empty) triangle(pts[i].x, pts[i].y, pts[j].x, pts[j].y, pts[k].x, pts[k].y);
      }
    }
  }
  noStroke();
  fill(250);
  for (const p of pts) circle(p.x, p.y, 6);
}
