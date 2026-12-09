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
    mass, masses, seconds, splitMass, costsPerSecond,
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
const massCostPlot = byId('mass-cost-plot');
const timeCostPlot = byId('time-cost-plot');
const massAreaTotal = byId('mass-area-total');
const timeAreaTotal = byId('time-area-total');
const priceRows = document.querySelectorAll('.candy-prices li');
const weightRows = candyTypes.map(type => byId(`${type}-mass-charge`));
const timeRows = candyTypes.map(type => byId(`${type}-time-charge`));
const massAreaRows = candyTypes.map(type => byId(`${type}-mass-area`));
const timeAreaRows = candyTypes.map(type => byId(`${type}-time-area`));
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
let shadeMassPlot;
let shadeTimePlot;

function drawCostPlot(svg, { split, extent, rates, labelX, labelY, formatX }) {
  const width = svg.clientWidth;
  const height = svg.clientHeight;
  const left = 50;
  const right = width - 18;
  const top = 29;
  const bottom = height - 38;
  const scaleX = (right - left) / extent;
  const scaleY = (bottom - top) / (Math.max(...rates) * 1.12);
  const x = value => left + value * scaleX;
  const y = value => bottom - value * scaleY;
  const edges = [0, split, extent];
  const line = (x1, y1, x2, y2, style) =>
    `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${style}"/>`;
  const text = (x, y, label, anchor = 'middle') =>
    `<text x="${x}" y="${y}" text-anchor="${anchor}">${label}</text>`;

  const xTicks = edges.map(value =>
    line(x(value), top, x(value), bottom, 'cost-gridline')
    + text(x(value), bottom + 16, formatX(value))
  ).join('');
  const yTicks = [0, ...rates].map(value =>
    line(left, y(value), right, y(value), 'cost-gridline')
    + text(left - 6, y(value) + 4, dollars(value), 'end')
  ).join('');
  const shades = rates.map((rate, i) =>
    `<rect class="cost-shade ${candyTypes[i]}" x="${x(edges[i])}" y="${y(rate)}" width="0" height="${bottom - y(rate)}"/>`
  ).join('');
  const steps = rates.map((rate, i) =>
    line(x(edges[i]), y(rate), x(edges[i + 1]), y(rate), `cost-step ${candyTypes[i]}`)
  ).join('');

  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.innerHTML = `
    ${xTicks}${yTicks}${shades}
    ${line(left, bottom, right, bottom, 'cost-axis')}
    ${line(left, top, left, bottom, 'cost-axis')}
    ${line(x(split), y(rates[0]), x(split), y(rates[1]), 'cost-transition')}
    ${steps}
    ${text(12, 18, labelY, 'start')}
    ${text((left + right) / 2, height - 7, labelX)}
  `;
  const rectangles = svg.querySelectorAll('.cost-shade');
  // Use the same axis scale for the steps and for the portion shaded so far.
  return quantities => rectangles.forEach((rect, i) => rect.setAttribute('width', quantities[i] * scaleX));
}

function layoutCostPlots() {
  const { splitMass, costsPerSecond } = calculateBill(totalDuration, firstRate);
  shadeMassPlot = drawCostPlot(massCostPlot, {
    split: splitMass, extent: bagCapacity, rates: pricePerKg.map(price => price / 1000),
    labelX: 'Cumulative candy mass (g)', labelY: 'Price per gram ($/g)', formatX: grams,
  });
  shadeTimePlot = drawCostPlot(timeCostPlot, {
    split: phaseDuration, extent: totalDuration, rates: costsPerSecond,
    labelX: 'Elapsed pouring time (s)', labelY: 'Cost per second ($/s)', formatX: String,
  });
}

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
    const massCharge = dollars(bill.chargesByWeight[i]);
    const timeCharge = dollars(bill.chargesByTime[i]);
    setText(weightRows[i], `${grams(bill.masses[i])} g · ${massCharge}`);
    setText(timeRows[i], `${bill.seconds[i].toFixed(2)} s · ${timeCharge}`);
    setText(massAreaRows[i], massCharge);
    setText(timeAreaRows[i], timeCharge);
  }
  const totalByMass = dollars(bill.chargesByWeight[0] + bill.chargesByWeight[1]);
  const totalByTime = dollars(bill.chargesByTime[0] + bill.chargesByTime[1]);
  setText(weightTotal, totalByMass);
  setText(timeTotal, totalByTime);
  setText(massAreaTotal, totalByMass);
  setText(timeAreaTotal, totalByTime);
  shadeMassPlot(bill.masses);
  shadeTimePlot(bill.seconds);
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
  layoutCostPlots();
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

const resizeCostPlots = new ResizeObserver(() => {
  layoutCostPlots();
  render();
});
resizeCostPlots.observe(massCostPlot);
resizeCostPlots.observe(timeCostPlot);
