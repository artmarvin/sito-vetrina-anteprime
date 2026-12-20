// Boids: separazione, allineamento, coesione
const boids = [];

function setup() {
  createCanvas(400, 400);
  for (let i = 0; i < 80; i++) {
    boids.push({
      pos: createVector(random(width), random(height)),
      vel: p5.Vector.random2D().mult(2),
    });
  }
}

function draw() {
  background(27);
  for (const b of boids) {
    const sep = createVector();
    const ali = createVector();
    const coe = createVector();
    let n = 0;
    for (const o of boids) {
      const d = p5.Vector.dist(b.pos, o.pos);
      if (o === b || d > 40) continue; // guarda solo i vicini
      n++;
      ali.add(o.vel);
      coe.add(o.pos);
      if (d < 16) sep.add(p5.Vector.sub(b.pos, o.pos).div(d)); // più è vicino, più spinge via
    }
    if (n > 0) {
      b.vel.add(ali.div(n).setMag(2).sub(b.vel).limit(0.05));            // segui la direzione dei vicini
      b.vel.add(coe.div(n).sub(b.pos).setMag(2).sub(b.vel).limit(0.03)); // resta vicino al gruppo
      if (sep.mag() > 0) b.vel.add(sep.setMag(2).sub(b.vel).limit(0.1)); // non urtare nessuno
    }
    b.vel.limit(2);
    if (b.vel.mag() < 1) b.vel.setMag(1);
  }
  noStroke();
  fill(0, 244, 184);
  for (const b of boids) {
    b.pos.add(b.vel);
    b.pos.x = (b.pos.x + width) % width;
    b.pos.y = (b.pos.y + height) % height;
    push();
    translate(b.pos.x, b.pos.y);
    rotate(b.vel.heading());
    triangle(7, 0, -4, 3.5, -4, -3.5);
    pop();
  }
}
