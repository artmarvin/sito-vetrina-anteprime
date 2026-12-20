// L-system: si riscrive una stringa, poi una tartaruga la disegna
const rules = { F: 'F[+F]F[-F]F' };
let sentence = 'F';

function setup() {
  createCanvas(400, 400);
  noLoop();
  for (let i = 0; i < 4; i++) {
    sentence = [...sentence].map(c => rules[c] || c).join('');
  }
}

function draw() {
  background(27);
  stroke(0, 244, 184);
  translate(width / 2, height);
  const len = 4.5;
  for (const c of sentence) {
    if (c === 'F') {          // vai avanti disegnando
      line(0, 0, 0, -len);
      translate(0, -len);
    } else if (c === '+') {   // gira a destra
      rotate(radians(25.7));
    } else if (c === '-') {   // gira a sinistra
      rotate(-radians(25.7));
    } else if (c === '[') {   // ricorda dove sei
      push();
    } else if (c === ']') {   // torna al punto ricordato
      pop();
    }
  }
}
