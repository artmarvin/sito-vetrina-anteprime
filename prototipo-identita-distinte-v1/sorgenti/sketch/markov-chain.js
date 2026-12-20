// Catena di Markov: il tempo di domani dipende solo da quello di oggi
const states = ['sole', 'nuvole', 'pioggia'];
const P = [
  [0.7, 0.2, 0.1], // da sole
  [0.3, 0.4, 0.3], // da nuvole
  [0.2, 0.4, 0.4], // da pioggia
];
const colors = ['#FFD166', '#9AA5B1', '#4D9DE0'];
let today = 0;
const days = [];
const counts = [0, 0, 0];

function next(s) {
  const r = random();
  let acc = 0;
  for (let j = 0; j < 3; j++) {
    acc += P[s][j];
    if (r < acc) return j;
  }
  return 2;
}

function setup() {
  createCanvas(400, 400);
  frameRate(20);
}

function draw() {
  today = next(today);
  days.push(today);
  counts[today]++;
  if (days.length > 40) days.shift();

  background(27);
  noStroke();
  days.forEach((s, i) => {
    fill(colors[s]);
    rect(i * 10, 40, 9, 60);
  });
  const total = counts[0] + counts[1] + counts[2];
  textFont('monospace');
  textSize(14);
  states.forEach((name, j) => {
    fill(colors[j]);
    rect(20, 160 + j * 60, map(counts[j], 0, total, 0, 300), 30);
    fill(250);
    text(name + ' ' + nf((counts[j] / total) * 100, 0, 1) + '%', 20, 152 + j * 60);
  });
}
