// Curva di Koch: ogni segmento diventa quattro segmenti lunghi un terzo
let depth = 0;

function koch(x1, y1, x2, y2, level) {
  if (level === 0) {
    line(x1, y1, x2, y2);
    return;
  }
  const dx = (x2 - x1) / 3;
  const dy = (y2 - y1) / 3;
  const ax = x1 + dx, ay = y1 + dy;
  const bx = x1 + 2 * dx, by = y1 + 2 * dy;
  // La punta: il terzo centrale ruotato di 60 gradi verso l'alto
  const px = ax + dx * cos(-PI / 3) - dy * sin(-PI / 3);
  const py = ay + dx * sin(-PI / 3) + dy * cos(-PI / 3);
  koch(x1, y1, ax, ay, level - 1);
  koch(ax, ay, px, py, level - 1);
  koch(px, py, bx, by, level - 1);
  koch(bx, by, x2, y2, level - 1);
}

function setup() {
  createCanvas(400, 400);
  frameRate(1);
}

function draw() {
  background(27);
  stroke(0, 244, 184);
  koch(20, 270, 380, 270, depth);
  noStroke();
  fill(250);
  textFont('monospace');
  text('livello ' + depth, 20, 380);
  depth = (depth + 1) % 6;
}
