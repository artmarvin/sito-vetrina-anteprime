// Flow field: ogni punto del piano ha una direzione, le particelle la seguono
const particles = [];

function setup() {
  createCanvas(400, 400);
  background(27);
  for (let i = 0; i < 300; i++) particles.push(createVector(random(width), random(height)));
}

function draw() {
  stroke(0, 244, 184, 40);
  for (const p of particles) {
    // La direzione dipende dal posto, non dalla particella
    const angle = noise(p.x * 0.005, p.y * 0.005) * TWO_PI * 2;
    const prev = p.copy();
    p.add(cos(angle), sin(angle));
    line(prev.x, prev.y, p.x, p.y);
    if (p.x < 0 || p.x > width || p.y < 0 || p.y > height) p.set(random(width), random(height));
  }
}
