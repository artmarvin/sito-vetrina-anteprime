// Poisson disk (versione semplice): un punto entra solo se è lontano da tutti
const minDist = 18;

function setup() {
  createCanvas(400, 400);
  noLoop();
}

function draw() {
  background(27);
  noStroke();

  // Sinistra: 200 punti a caso (white noise), con grumi e vuoti
  fill(237, 34, 93);
  for (let i = 0; i < 200; i++) circle(random(10, 190), random(10, 390), 5);

  // Destra: un candidato entra solo se rispetta la distanza minima
  const pts = [];
  for (let tries = 0; tries < 5000; tries++) {
    const p = createVector(random(210, 390), random(10, 390));
    if (pts.every(q => p5.Vector.dist(p, q) >= minDist)) pts.push(p);
  }
  fill(0, 244, 184);
  for (const p of pts) circle(p.x, p.y, 5);

  stroke(80);
  line(200, 0, 200, height);
}

function mousePressed() {
  redraw();
}
