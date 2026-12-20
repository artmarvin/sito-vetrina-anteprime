// Crescita per aggregazione (DLA): particelle che vagano e si attaccano
const N = 100;
const cell = 4;
let grid;
let count = 0;

function setup() {
  createCanvas(400, 400);
  background(27);
  grid = Array.from({ length: N }, () => new Array(N).fill(0));
  grid[N / 2][N / 2] = 1; // il seme
  noStroke();
  fill(0, 244, 184);
  rect((N / 2) * cell, (N / 2) * cell, cell, cell);
}

// (non chiamarla touches: in p5 è già la lista dei tocchi sullo schermo)
function nearCluster(x, y) {
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      const i = x + dx;
      const j = y + dy;
      if (i >= 0 && j >= 0 && i < N && j < N && grid[i][j]) return true;
    }
  }
  return false;
}

function draw() {
  for (let k = 0; k < 20 && count < 1200; k++) {
    let x = floor(random(N));
    let y = floor(random(N));
    // Regola: se tocchi la struttura ti fermi, altrimenti fai un passo a caso
    for (let step = 0; step < 4000; step++) {
      if (nearCluster(x, y)) {
        grid[x][y] = 1;
        count++;
        rect(x * cell, y * cell, cell, cell);
        break;
      }
      x = constrain(x + floor(random(3)) - 1, 0, N - 1);
      y = constrain(y + floor(random(3)) - 1, 0, N - 1);
    }
  }
  if (count >= 1200) noLoop();
}
