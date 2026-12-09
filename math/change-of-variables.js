'use strict';

const byId = id => document.getElementById(id);
const phaseDuration = 2;
const totalDuration = 2 * phaseDuration;
const bagCapacity = 0.4;
const pieceMass = 0.01;
const pricePerKg = [10, 20];
const candyTypes = ['lemon', 'chocolate'];
const weightFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const priceFormatter = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

function calculateBill(time, firstRate) {
  const secondRate = bagCapacity / phaseDuration - firstRate;
  const splitMass = firstRate * phaseDuration;
  const mass = time < phaseDuration
    ? firstRate * time
    : splitMass + secondRate * (time - phaseDuration);
  const masses = [Math.min(mass, splitMass), Math.max(0, mass - splitMass)];
  const seconds = [Math.min(time, phaseDuration), Math.max(0, time - phaseDuration)];
  const costsPerSecond = [firstRate * pricePerKg[0], secondRate * pricePerKg[1]];

  return {
    mass, masses, seconds, splitMass,
    chargesByWeight: masses.map((quantity, i) => pricePerKg[i] * quantity),
    chargesByTime: seconds.map((quantity, i) => costsPerSecond[i] * quantity),
  };
}

const grams = kg => weightFormatter.format(kg * 1000);
// Remove sub-cent floating-point noise before rounding the two bills for display.
const dollars = amount => priceFormatter.format(Number(amount.toFixed(10)));
const bag = byId('candy-bag');
const slider = byId('time');
const timeValue = byId('time-value');
const bagMass = byId('bag-mass');
const pattern = byId('pattern');
const speed = byId('speed');
const play = byId('play');
const pause = byId('pause');
const phase = byId('phase');
const weightTotal = byId('mass-total');
const timeTotal = byId('time-total');
const massScale = byId('mass-scale');
const massTrack = massScale.querySelectorAll('.receipt-track span');
const timeTrack = byId('time-scale').querySelectorAll('.receipt-track span');
const priceRows = document.querySelectorAll('.candy-prices li');
const weightRows = candyTypes.map(type => byId(`${type}-mass-charge`));
const timeRows = candyTypes.map(type => byId(`${type}-time-charge`));
const pieces = Array.from({ length: Math.round(bagCapacity / pieceMass) }, (_, index) => {
  const piece = document.createElement('span');
  piece.className = 'candy-piece';
  piece.style.setProperty('--row', 5 - Math.floor(index / 8));
  return piece;
});
bag.append(...pieces);

let elapsed = 0;
let firstRate;
let playing = false;
let previousFrame = null;
let frame = 0;

function setText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

function render() {
  const bill = calculateBill(elapsed, firstRate);
  const activeStage = elapsed < phaseDuration ? 0 : 1;
  const pieceCount = Math.floor(bill.mass / pieceMass + 1e-10);
  const time = elapsed.toFixed(2);
  slider.value = elapsed;
  slider.setAttribute('aria-valuetext', `${time} of ${totalDuration} seconds`);
  setText(timeValue, `${time} / ${totalDuration} s`);
  setText(bagMass, `${grams(bill.mass)} / ${grams(bagCapacity)} g`);

  for (let i = 0; i < candyTypes.length; i++) {
    const fullMass = i === 0 ? bill.splitMass : bagCapacity - bill.splitMass;
    massTrack[i].style.setProperty('--fill', `${100 * bill.masses[i] / fullMass}%`);
    timeTrack[i].style.setProperty('--fill', `${100 * bill.seconds[i] / phaseDuration}%`);
    priceRows[i].classList.toggle('active', i === activeStage && elapsed < totalDuration);
    if (i === activeStage && elapsed < totalDuration) {
      priceRows[i].setAttribute('aria-current', 'step');
    } else {
      priceRows[i].removeAttribute('aria-current');
    }
    setText(weightRows[i], `${grams(bill.masses[i])} g · ${dollars(bill.chargesByWeight[i])}`);
    setText(timeRows[i], `${bill.seconds[i].toFixed(2)} s · ${dollars(bill.chargesByTime[i])}`);
  }
  setText(weightTotal, dollars(bill.chargesByWeight[0] + bill.chargesByWeight[1]));
  setText(timeTotal, dollars(bill.chargesByTime[0] + bill.chargesByTime[1]));
  pieces.forEach((piece, index) => {
    const visible = index < pieceCount;
    if (piece.classList.contains('filled') === visible) return;
    piece.classList.toggle('filled', visible);
    piece.classList.toggle('dropping', visible && playing);
  });
  const stage = activeStage === 0 ? 'Lemon drops' : 'Chocolate bites';
  const status = playing ? stage : elapsed === totalDuration ? 'Bag filled' : elapsed === 0 ? 'Ready' : 'Paused';
  setText(phase, status);
  play.disabled = playing;
  pause.disabled = !playing;
}

function stop() {
  playing = false;
  previousFrame = null;
  cancelAnimationFrame(frame);
}

function step(now) {
  if (previousFrame !== null) {
    elapsed = Math.min(totalDuration, elapsed + (now - previousFrame) / 1000 * Number(speed.value));
  }
  previousFrame = now;
  if (elapsed === totalDuration) stop();
  render();
  if (playing) frame = requestAnimationFrame(step);
}

function resetTimeline() {
  stop();
  elapsed = 0;
  render();
}

function changePattern() {
  stop();
  firstRate = pattern.value === 'steady' ? 0.1 : 0.05;
  const split = firstRate * phaseDuration;
  const secondRate = (bagCapacity - split) / phaseDuration;
  massScale.style.setProperty('--split', `${100 * split / bagCapacity}%`);
  setText(byId('mass-split'), `${grams(split)} g`);
  setText(byId('lemon-flow'), `· ${grams(firstRate)} g/s`);
  setText(byId('chocolate-flow'), `· ${grams(secondRate)} g/s`);
  setText(byId('lemon-time-rate'), `${dollars(firstRate * pricePerKg[0])}/s`);
  setText(byId('chocolate-time-rate'), `${dollars(secondRate * pricePerKg[1])}/s`);
  pieces.forEach((piece, index) => {
    const type = index < Math.round(split / pieceMass) ? 'lemon' : 'chocolate';
    piece.className = `candy-piece ${type}`;
  });
  render();
}

play.addEventListener('click', () => {
  if (elapsed === totalDuration) elapsed = 0;
  playing = true;
  render();
  frame = requestAnimationFrame(step);
});
pause.addEventListener('click', () => {
  stop();
  render();
});
byId('reset-timeline').addEventListener('click', resetTimeline);
byId('reset-parameters').addEventListener('click', () => {
  pattern.form.reset();
  changePattern();
});
byId('halfway').addEventListener('click', () => {
  stop();
  elapsed = phaseDuration;
  render();
});
slider.addEventListener('input', () => {
  stop();
  elapsed = slider.valueAsNumber;
  render();
});
pattern.addEventListener('change', changePattern);
changePattern();
