// Perlin noise: random() contro noise()
function setup() {
  createCanvas(400, 400);
  noLoop();
}

function draw() {
  background(27);
  noFill();
  strokeWeight(2);

  // In alto: a ogni passo un numero nuovo, senza legame con il precedente
  stroke(237, 34, 93);
  beginShape();
  for (let x = 0; x <= width; x += 4) {
    vertex(x, 100 + random(-60, 60));
  }
  endShape();

  // In basso: noise() dà valori vicini per ingressi vicini
  stroke(0, 244, 184);
  beginShape();
  let t = 0;
  for (let x = 0; x <= width; x += 4) {
    vertex(x, 300 + map(noise(t), 0, 1, -80, 80));
    t += 0.02; // prova 0.2: la linea torna nervosa
  }
  endShape();
}

function mousePressed() {
  noiseSeed(millis());
  redraw();
}
