'use strict';

const byId = id => document.getElementById(id);
const intervalCount = 8;
const momentumUnits = 'kg·m/s';

function createFuelModel(totalMass, duration, variation, initialVelocity, finalVelocity) {
  const velocityChange = finalVelocity - initialVelocity;
  const massAt = s => totalMass * s * (1 + variation * (s - 1));
  const flowAt = s => (totalMass / duration) * (1 + variation * (2 * s - 1));
  const velocityAt = s => initialVelocity + velocityChange * s;

  function velocityAtMass(mass) {
    const z = mass / totalMass;
    const linear = 1 - variation;
    // The rationalized root avoids cancellation and reduces to s = z at a = 0.
    const s = 2 * z / (linear + Math.sqrt(linear ** 2 + 4 * variation * z));
    return velocityAt(s);
  }

  function momentumAt(s) {
    return initialVelocity * massAt(s) + totalMass * velocityChange
      * ((1 - variation) * s ** 2 / 2 + 2 * variation * s ** 3 / 3);
  }

  const velocityZero = -initialVelocity / velocityChange;
  const fluxLinear = (1 - variation) * velocityChange + 2 * variation * initialVelocity;
  const fluxQuadratic = 2 * variation * velocityChange;
  const fluxTurn = -fluxLinear / (2 * fluxQuadratic);
  return {
    totalMass, duration, variation, initialVelocity, finalVelocity,
    massAt, flowAt, velocityAt, velocityAtMass, momentumAt, velocityZero, fluxTurn,
  };
}

function integrateMass(velocity, mass) {
  if (mass === 0) return 0;
  const simpson = (width, left, middle, right) => width * (left + 4 * middle + right) / 6;

  function refine(lo, hi, left, middle, right, estimate, tolerance, depth) {
    const mid = (lo + hi) / 2;
    const first = velocity((lo + mid) / 2);
    const second = velocity((mid + hi) / 2);
    const lower = simpson(mid - lo, left, first, middle);
    const upper = simpson(hi - mid, middle, second, right);
    const correction = (lower + upper - estimate) / 15;
    if (depth === 0 || Math.abs(correction) <= tolerance) return lower + upper + correction;
    return refine(lo, mid, left, first, middle, lower, tolerance / 2, depth - 1)
      + refine(mid, hi, middle, second, right, upper, tolerance / 2, depth - 1);
  }

  const left = velocity(0);
  const middle = velocity(mass / 2);
  const right = velocity(mass);
  return refine(0, mass, left, middle, right, simpson(mass, left, middle, right), 1e-9, 18);
}

function format(value, digits = 2) {
  const rounded = Math.abs(value) < 0.5 * 10 ** -digits ? 0 : value;
  return rounded.toFixed(digits).replace('-', '−');
}

function tickLabel(value) {
  return String(Number(value.toFixed(5))).replace('-', '−');
}

function axisScale(values) {
  let low = Math.min(0, ...values);
  let high = Math.max(0, ...values);
  if (low === high) {
    low = -1;
    high = 1;
  }
  const padding = (high - low) * 0.06;
  if (low < 0) low -= padding;
  if (high > 0) high += padding;
  const targetStep = (high - low) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(targetStep));
  const step = [1, 2, 2.5, 5, 10].find(factor => factor * magnitude >= targetStep) * magnitude;
  const first = Math.floor(low / step);
  const last = Math.ceil(high / step);
  const ticks = Array.from({ length: last - first + 1 }, (_, index) => (first + index) * step);
  return { low: first * step, high: last * step, ticks };
}

function svgLine(x1, y1, x2, y2, className) {
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${className}"/>`;
}

function svgText(x, y, label, anchor = 'middle', className = '') {
  return `<text x="${x}" y="${y}" text-anchor="${anchor}" class="${className}">${label}</text>`;
}

function drawPlot(svg, { limit, fn, extrema = [], zero, xLabel, yLabel, massArea = false }) {
  const width = svg.clientWidth;
  const height = svg.clientHeight;
  const left = 54;
  const right = width - 18;
  const top = 29;
  const bottom = height - 42;
  const { low, high, ticks } = axisScale([fn(0), fn(limit), ...extrema.map(fn)]);
  const x = value => left + (right - left) * value / limit;
  const y = value => top + (bottom - top) * (high - value) / (high - low);
  const baseline = y(0);
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);

  const yGrid = ticks.map(value => (
    svgLine(left, y(value), right, y(value), 'plot-grid')
    + svgText(left - 7, y(value) + 4, tickLabel(value), 'end')
  )).join('');
  const xGrid = Array.from({ length: 5 }, (_, i) => {
    const value = limit * i / 4;
    return svgLine(x(value), top, x(value), bottom, 'plot-grid')
      + svgText(x(value), bottom + 16, tickLabel(value));
  }).join('');

  // Split at the analytic zero so the fill switches sign at the actual crossing.
  const bounds = zero > 0 && zero < limit ? [0, zero, limit] : [0, limit];
  const curves = bounds.slice(1).map((hi, i) => {
    const lo = bounds[i];
    const count = Math.max(2, Math.ceil((right - left) * (hi - lo) / (3 * limit)));
    const points = Array.from({ length: count + 1 }, (_, j) => {
      const value = lo + (hi - lo) * j / count;
      return `${x(value).toFixed(2)},${y(fn(value)).toFixed(2)}`;
    });
    const curve = `M${points.join(' L')}`;
    if (massArea) return { curve, lo, hi, fill: 'plot-mass-area' };
    const sign = fn((lo + hi) / 2);
    return { curve, lo, hi, fill: sign < 0 ? 'plot-negative' : 'plot-positive' };
  });
  const areas = curves.map(({ curve, lo, hi, fill }) =>
    `<path class="${fill}" d="${curve} L${x(hi)},${baseline} L${x(lo)},${baseline} Z"/>`
  ).join('');
  const clip = `${svg.id}-cutoff`;
  svg.innerHTML = `
    <defs><clipPath id="${clip}"><rect x="${left}" y="${top}" height="${bottom - top}" width="0"/></clipPath></defs>
    ${yGrid}${xGrid}
    <rect class="plot-interval" y="${top}" height="${bottom - top}"/>
    <g clip-path="url(#${clip})">${areas}</g>
    ${svgLine(left, baseline, right, baseline, 'plot-axis')}
    ${svgLine(left, top, left, bottom, 'plot-axis')}
    <path class="plot-curve" d="${curves.map(({ curve }) => curve).join(' ')}"/>
    <rect class="plot-outline" y="${top}" height="${bottom - top}"/>
    ${svgLine(left, top, left, bottom, 'plot-cursor')}
    <circle class="plot-point" r="3.5"/>
    ${svgText(14, 18, yLabel, 'start', 'plot-title')}
    ${svgText((left + right) / 2, height - 7, xLabel)}
  `;
  const cutoff = svg.querySelector('clipPath rect');
  const intervalFill = svg.querySelector('.plot-interval');
  const outline = svg.querySelector('.plot-outline');
  const cursor = svg.querySelector('.plot-cursor');
  const point = svg.querySelector('.plot-point');

  return (current, start, end) => {
    const currentX = x(current);
    const startX = x(start);
    const intervalWidth = x(end) - startX;
    cutoff.setAttribute('width', currentX - left);
    intervalFill.setAttribute('x', startX);
    intervalFill.setAttribute('width', intervalWidth);
    outline.setAttribute('x', startX);
    outline.setAttribute('width', intervalWidth);
    cursor.setAttribute('x1', currentX);
    cursor.setAttribute('x2', currentX);
    point.setAttribute('cx', currentX);
    point.setAttribute('cy', y(fn(current)));
  };
}

function drawMapping(svg, model) {
  const width = svg.clientWidth;
  const height = svg.clientHeight;
  const left = 22;
  const right = width - 22;
  const timeTop = 30;
  const massTop = height - 49;
  const barHeight = 24;
  const timeX = s => left + (right - left) * s;
  const massX = s => timeX(model.massAt(s) / model.totalMass);
  const intervals = Array.from({ length: intervalCount }, (_, i) => {
    const lo = i / intervalCount;
    const hi = (i + 1) / intervalCount;
    const t0 = timeX(lo);
    const t1 = timeX(hi);
    const m0 = massX(lo);
    const m1 = massX(hi);
    const ribbon = `M${t0},${timeTop + barHeight} L${t1},${timeTop + barHeight} L${m1},${massTop} L${m0},${massTop} Z`;
    const bar = (x0, x1, y) => `<rect x="${x0}" y="${y}" width="${x1 - x0}" height="${barHeight}" class="mapping-bar"/>`;
    return `
      <path d="${ribbon}" class="mapping-band"/>
      ${bar(t0, t1, timeTop)}${bar(m0, m1, massTop)}
      ${svgText((t0 + t1) / 2, timeTop + 16, i + 1)}
    `;
  });

  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.innerHTML = `
    ${svgText(left, 20, 'Time t (s) · equal intervals', 'start', 'plot-title')}
    ${svgText(right, 20, `0–${model.duration}`, 'end')}
    ${intervals.map(interval => `<g>${interval}</g>`).join('')}
    <path class="plot-outline mapping-selection"/>
    ${svgText(left, height - 9, 'Cumulative mass μ (kg)', 'start', 'plot-title')}
    ${svgText(right, height - 9, `0–${model.totalMass}`, 'end')}
    ${svgLine(left, timeTop - 4, left, timeTop + barHeight + 4, 'plot-cursor')}
    ${svgLine(left, massTop - 4, left, massTop + barHeight + 4, 'plot-cursor')}
  `;
  const [timeCursor, massCursor] = svg.querySelectorAll('.plot-cursor');
  const selection = svg.querySelector('.mapping-selection');

  return (current, lo, hi) => {
    const t0 = timeX(lo);
    const t1 = timeX(hi);
    const m0 = massX(lo);
    const m1 = massX(hi);
    selection.setAttribute('d',
      `M${t0},${timeTop + barHeight} V${timeTop} H${t1} V${timeTop + barHeight}
       L${m1},${massTop} V${massTop + barHeight} H${m0} V${massTop} Z`);
    timeCursor.setAttribute('x1', timeX(current));
    timeCursor.setAttribute('x2', timeX(current));
    massCursor.setAttribute('x1', massX(current));
    massCursor.setAttribute('x2', massX(current));
  };
}

const parameterIds = ['fuel-mass', 'duration', 'variation', 'initial-velocity', 'final-velocity'];
const parameterInputs = parameterIds.map(byId);
const massPlot = byId('mass-plot');
const timePlot = byId('time-plot');
const flowPlot = byId('flow-plot');
const mapping = byId('mapping');
const timeSlider = byId('time');
const speed = byId('speed');
const play = byId('play');
const pause = byId('pause');
const phaseLabel = byId('phase');
const difference = byId('integration-difference');
const readouts = Object.fromEntries([
  'time-value', 'mass-now', 'flow-now', 'velocity-now', 'mass-momentum', 'time-momentum',
  'interval-title', 'interval-time', 'interval-mass', 'interval-dt', 'interval-dm',
  'interval-flow', 'interval-momentum',
].map(id => [id, byId(id)]));

let model;
let updateMassPlot;
let updateTimePlot;
let updateFlowPlot;
let updateMapping;
let progress = 0;
let playing = false;
let lastFrame = null;
let frame = 0;
let displayedInterval = -1;

function layoutPlots() {
  const { totalMass, duration, massAt, flowAt, velocityAt, velocityAtMass, velocityZero, fluxTurn } = model;
  const crossing = velocityZero > 0 && velocityZero < 1 ? velocityZero : 0;
  updateMassPlot = drawPlot(massPlot, {
    limit: totalMass, fn: velocityAtMass, zero: massAt(crossing),
    xLabel: 'Cumulative ejected mass μ (kg)', yLabel: 'Exhaust velocity vₑ (m/s)',
  });
  updateTimePlot = drawPlot(timePlot, {
    limit: duration, fn: t => velocityAt(t / duration) * flowAt(t / duration),
    extrema: fluxTurn > 0 && fluxTurn < 1 ? [duration * fluxTurn] : [],
    zero: crossing * duration,
    xLabel: 'Time t (s)', yLabel: 'Momentum flow rate vₑ q (kg·m/s²)',
  });
  updateFlowPlot = drawPlot(flowPlot, {
    limit: duration, fn: t => flowAt(t / duration), massArea: true,
    xLabel: 'Time t (s)', yLabel: 'Mass flow rate q (kg/s)',
  });
  updateMapping = drawMapping(mapping, model);
  render();
}

function show(id, value) {
  if (readouts[id].textContent !== value) readouts[id].textContent = value;
}

function showInterval(index, start, end, duration, massStart, massEnd) {
  const dt = (end - start) * duration;
  const dm = massEnd - massStart;
  const dp = model.momentumAt(end) - model.momentumAt(start);
  show('interval-title', `Matching interval ${index + 1} of ${intervalCount}`);
  show('interval-time', `${format(start * duration)}–${format(end * duration)} s`);
  show('interval-mass', `${format(massStart)}–${format(massEnd)} kg`);
  show('interval-dt', `${format(dt)} s`);
  show('interval-dm', `${format(dm)} kg`);
  show('interval-flow', `${format(dm / dt)} kg/s`);
  show('interval-momentum', `${format(dp, 3)} ${momentumUnits}`);
}

function render() {
  const { duration, massAt, flowAt, velocityAt, velocityAtMass, momentumAt } = model;
  const elapsed = progress * duration;
  const mass = massAt(progress);
  const timeMomentum = momentumAt(progress);
  const massMomentum = integrateMass(velocityAtMass, mass);
  const index = Math.min(intervalCount - 1, Math.floor(progress * intervalCount));
  const start = index / intervalCount;
  const end = (index + 1) / intervalCount;
  const massStart = massAt(start);
  const massEnd = massAt(end);

  timeSlider.value = progress;
  timeSlider.setAttribute('aria-valuetext', `${format(elapsed)} of ${format(duration)} seconds`);
  show('time-value', `${format(elapsed)} / ${format(duration)} s`);
  show('mass-now', `${format(mass)} kg`);
  show('flow-now', `${format(flowAt(progress), 3)} kg/s`);
  show('velocity-now', `${format(velocityAt(progress))} m/s`);
  show('mass-momentum', `${format(massMomentum, 3)} ${momentumUnits}`);
  show('time-momentum', `${format(timeMomentum, 3)} ${momentumUnits}`);
  difference.textContent = `The absolute difference at the current time is ${Math.abs(massMomentum - timeMomentum).toExponential(2)} ${momentumUnits}.`;
  if (index !== displayedInterval) {
    showInterval(index, start, end, duration, massStart, massEnd);
    displayedInterval = index;
  }

  updateMassPlot(mass, massStart, massEnd);
  updateTimePlot(elapsed, start * duration, end * duration);
  updateFlowPlot(elapsed, start * duration, end * duration);
  updateMapping(progress, start, end);

  const phase = playing ? 'Playing' : progress === 1 ? 'Complete' : progress === 0 ? 'Ready' : 'Paused';
  if (phaseLabel.textContent !== phase) phaseLabel.textContent = phase;
  play.disabled = playing;
  pause.disabled = !playing;
}

function stopPlayback() {
  playing = false;
  lastFrame = null;
  cancelAnimationFrame(frame);
}

function tick(now) {
  if (lastFrame !== null) {
    progress = Math.min(1, progress + ((now - lastFrame) / 1000) * Number(speed.value) / model.duration);
  }
  lastFrame = now;
  if (progress === 1) stopPlayback();
  render();
  if (playing) frame = requestAnimationFrame(tick);
}

function updateParameters() {
  stopPlayback();
  const elapsed = model ? progress * model.duration : 0;
  model = createFuelModel(...parameterInputs.map(input => input.valueAsNumber));
  const { totalMass, duration, variation, initialVelocity, finalVelocity } = model;
  progress = Math.min(1, elapsed / duration);
  const trend = variation > 0 ? 'increasing' : variation < 0 ? 'decreasing' : 'constant';
  const values = [
    `${format(totalMass, 0)} kg`, `${format(duration, 0)} s`, `${format(variation)} (${trend})`,
    `${format(initialVelocity, 0)} m/s`, `${format(finalVelocity, 0)} m/s`,
  ];
  parameterInputs.forEach((input, i) => {
    byId(`${input.id}-value`).textContent = values[i];
    input.setAttribute('aria-valuetext', values[i]);
  });
  displayedInterval = -1;
  layoutPlots();
}

play.addEventListener('click', () => {
  if (progress === 1) progress = 0;
  playing = true;
  render();
  frame = requestAnimationFrame(tick);
});
pause.addEventListener('click', () => {
  stopPlayback();
  render();
});
byId('reset-timeline').addEventListener('click', () => {
  stopPlayback();
  progress = 0;
  render();
});
timeSlider.addEventListener('input', () => {
  stopPlayback();
  progress = timeSlider.valueAsNumber;
  render();
});
parameterInputs.forEach(input => input.addEventListener('input', updateParameters));
byId('constant-flow').addEventListener('click', () => {
  byId('variation').value = 0;
  updateParameters();
});
byId('reset-parameters').addEventListener('click', () => {
  parameterInputs.forEach(input => { input.value = input.defaultValue; });
  updateParameters();
});

updateParameters();
const resizePlots = new ResizeObserver(layoutPlots);
[massPlot, timePlot, flowPlot, mapping].forEach(svg => resizePlots.observe(svg));
