// Game of Life: una cella nasce con 3 vicine accese, sopravvive con 2 o 3
const cols = 40;
const rows = 40;
let grid;

function setup() {
  createCanvas(400, 400);
  frameRate(10);
  grid = [];
  for (let i = 0; i < cols; i++) {
    grid.push([]);
    for (let j = 0; j < rows; j++) grid[i].push(random() < 0.25 ? 1 : 0);
  }
}

function draw() {
  background(27);
  noStroke();
  fill(0, 244, 184);
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      if (grid[i][j]) rect(i * 10, j * 10, 9, 9);
    }
  }

  // Si calcola la generazione nuova su una copia: tutte le celle cambiano insieme
  const next = grid.map(col => col.slice());
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      let n = 0;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          if (dx || dy) n += grid[(i + dx + cols) % cols][(j + dy + rows) % rows];
        }
      }
      next[i][j] = n === 3 || (grid[i][j] && n === 2) ? 1 : 0;
    }
  }
  grid = next;
}
