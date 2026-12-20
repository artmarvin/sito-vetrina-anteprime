// Reaction-diffusion (modello di Gray-Scott): A si diffonde, B lo consuma
const N = 100;
const dA = 1, dB = 0.5, feed = 0.055, kill = 0.062;
let a, b, img;

function setup() {
  createCanvas(400, 400);
  pixelDensity(1);
  a = new Float32Array(N * N).fill(1);
  b = new Float32Array(N * N);
  for (let y = 45; y < 55; y++) for (let x = 45; x < 55; x++) b[x + y * N] = 1;
  img = createImage(N, N);
}

function lap(g, i) {
  return g[i - 1] * 0.2 + g[i + 1] * 0.2 + g[i - N] * 0.2 + g[i + N] * 0.2 +
    g[i - N - 1] * 0.05 + g[i - N + 1] * 0.05 + g[i + N - 1] * 0.05 + g[i + N + 1] * 0.05 - g[i];
}

function draw() {
  for (let s = 0; s < 10; s++) {
    const na = a.slice();
    const nb = b.slice();
    for (let y = 1; y < N - 1; y++) {
      for (let x = 1; x < N - 1; x++) {
        const i = x + y * N;
        const abb = a[i] * b[i] * b[i];
        na[i] = constrain(a[i] + dA * lap(a, i) - abb + feed * (1 - a[i]), 0, 1);
        nb[i] = constrain(b[i] + dB * lap(b, i) + abb - (kill + feed) * b[i], 0, 1);
      }
    }
    a = na;
    b = nb;
  }
  img.loadPixels();
  for (let i = 0; i < N * N; i++) {
    const v = (a[i] - b[i]) * 255;
    img.pixels.set([v * 0.1, v, v * 0.75, 255], i * 4);
  }
  img.updatePixels();
  noSmooth();
  image(img, 0, 0, width, height);
}
