// Erosione idraulica in una dimensione: gocce che scendono, scavano e depositano
const N = 200;
const h = [];
let original;

function setup() {
  createCanvas(400, 400);
  for (let i = 0; i < N; i++) h.push(120 + noise(i * 0.03) * 180);
  original = h.slice();
}

function rain() {
  let x = floor(random(1, N - 1));
  let sediment = 0;
  for (let life = 0; life < 60; life++) {
    const nx = h[x - 1] < h[x + 1] ? x - 1 : x + 1; // scendi dal lato più basso
    const slope = h[x] - h[nx];
    if (slope <= 0 || nx <= 0 || nx >= N - 1) break;   // buca o bordo: fermati
    const capacity = slope * 0.5;                       // più è ripido, più trasporta
    if (sediment < capacity) {
      const take = min((capacity - sediment) * 0.3, slope * 0.5);
      h[x] -= take;
      sediment += take;
    } else {
      const put = (sediment - capacity) * 0.3;
      h[x] += put;
      sediment -= put;
    }
    x = nx;
  }
  h[x] += sediment; // dove l'acqua si ferma, lascia il materiale
}

function profile(arr) {
  beginShape();
  for (let i = 0; i < N; i++) vertex((i * width) / (N - 1), height - arr[i]);
  endShape();
}

function draw() {
  for (let k = 0; k < 50; k++) rain();
  background(27);
  noFill();
  strokeWeight(2);
  stroke(90);
  profile(original);
  stroke(0, 244, 184);
  profile(h);
  if (frameCount > 300) noLoop();
}
