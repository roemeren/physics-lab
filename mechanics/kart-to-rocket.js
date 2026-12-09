'use strict';

const coastDuration = 4;
const fuelSampleCount = 160;

// The dynamics use SI units in the ground frame, with rightward positive.
function makeModel(dry, fuel, u, duration, count) {
  const initialMass = dry + fuel;
  const ballMass = fuel / count;
  const flow = fuel / duration;
  const events = [];
  let previous = { time: 0, mass: initialMass, velocity: 0, position: 0, expelledMomentum: 0 };

  for (let i = 1; fuel > 0 && i <= count; i++) {
    const time = i * duration / count;
    const velocity = previous.velocity + ballMass * u / previous.mass;
    const ballVelocity = velocity - u;
    const ballMomentum = ballMass * ballVelocity;
    const event = {
      i, time, velocity, ballVelocity, ballMomentum,
      jump: velocity - previous.velocity,
      mass: dry + (count - i) * ballMass,
      position: previous.position + previous.velocity * (time - previous.time),
      expelledMomentum: previous.expelledMomentum + ballMomentum,
    };
    events.push(event);
    previous = event;
  }

  return { dry, fuel, u, duration, count, initialMass, ballMass, flow, events, end: duration + coastDuration };
}

function sampleKart(model, time) {
  const last = model.events.findLast((event) => event.time <= time);
  if (!last) {
    return { mass: model.initialMass, velocity: 0, position: 0, expelledMomentum: 0, count: 0, last };
  }
  return {
    mass: last.mass,
    velocity: last.velocity,
    position: last.position + last.velocity * (time - last.time),
    expelledMomentum: last.expelledMomentum,
    count: last.i,
    last,
  };
}

function sampleRocket(model, time) {
  const burnTime = Math.min(time, model.duration);
  const expelledMass = model.fuel * (burnTime / model.duration);
  const fraction = expelledMass / model.initialMass;
  const logMass = Math.log1p(-fraction);
  const mass = model.dry + (model.fuel - expelledMass);
  const velocity = -model.u * logMass;
  let burnPosition = 0;

  if (model.flow > 0) {
    // Integral of velocity from ignition. Near zero, use the series to
    // avoid subtracting two nearly equal terms in the antiderivative.
    const integral = fraction < 1e-4
      ? fraction ** 2 * (.5 + fraction / 6 + fraction ** 2 / 12)
      : fraction + (1 - fraction) * logMass;
    burnPosition = model.u * model.initialMass / model.flow * integral;
  }

  // Integral of q [v_r(tau) - u] over emission time, using the displacement
  // integral for the v_r term. This is independent of the rocket momentum.
  const expelledMomentum = model.flow * (burnPosition - model.u * burnTime);
  const position = burnPosition + velocity * (time - burnTime);
  return { mass, velocity, position, expelledMomentum };
}

function particlePosition(position, velocity, emittedAt, time) {
  return position + velocity * (time - emittedAt);
}

function sampleVisuals(model) {
  const { duration, end, fuel, u } = model;
  const kart = sampleKart(model, end);
  const rocket = sampleRocket(model, end);
  const fuelSamples = [];
  for (let i = 0; fuel > 0 && i < fuelSampleCount; i++) {
    const time = (i + .5) * duration / fuelSampleCount;
    const { position, velocity } = sampleRocket(model, time);
    // A small vertical spread keeps overlapping one-dimensional parcels visible.
    fuelSamples.push({ time, position, velocity: velocity - u, spread: Math.sin(i * 2.4) });
  }

  // A fixed axis fits the full run in either tab. Each particle travels
  // at constant velocity after release, so its extrema are at the ends.
  let left = 0;
  let right = Math.max(kart.position, rocket.position);
  const ballSamples = model.events.map(({ time, position, ballVelocity }) => ({ time, position, velocity: ballVelocity }));
  for (const { time, position, velocity } of [...ballSamples, ...fuelSamples]) {
    const final = particlePosition(position, velocity, time, end);
    left = Math.min(left, position, final);
    right = Math.max(right, position, final);
  }
  if (right - left < 1) {
    left -= .5;
    right += .5;
  }

  const rocketCurve = Array.from({ length: 161 }, (_, i) => {
    const time = i * duration / 160;
    return { time, velocity: sampleRocket(model, time).velocity };
  });
  return { left, right, fuelSamples, rocketCurve, kartFinal: kart.velocity, rocketFinal: rocket.velocity };
}

const byId = (id) => document.getElementById(id);
const readouts = (values) => {
  for (const [id, value] of Object.entries(values)) {
    const target = byId(id);
    if (target.textContent !== value) target.textContent = value;
  }
};

const inputs = ['dry', 'fuel', 'relative-speed', 'duration', 'count'].map(byId);
const tabs = ['discrete', 'continuous'].map(byId);
const slider = byId('time');
const play = byId('play');
const scene = byId('scene');
const graph = byId('graph');
let activeTab = tabs[0];
let model;
let visuals;
let time = 0;
let frame = null;
let previousTimestamp = null;
let ledgerCount = -1;

function decimal(value, digits = 2, signed = false) {
  const magnitude = Math.abs(value).toFixed(digits);
  const sign = Number(magnitude) === 0 ? '' : value < 0 ? '−' : signed ? '+' : '';
  return sign + magnitude;
}

function drawingSurface(canvas) {
  const { width, height } = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  const pixelsWide = Math.round(width * ratio);
  const pixelsHigh = Math.round(height * ratio);
  if (canvas.width !== pixelsWide || canvas.height !== pixelsHigh) {
    canvas.width = pixelsWide;
    canvas.height = pixelsHigh;
  }
  const context = canvas.getContext('2d');
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  context.font = '12px system-ui';
  return { context, width, height };
}

function line(context, x1, y1, x2, y2, color, width = 1, dash = []) {
  context.beginPath();
  context.setLineDash(dash);
  context.strokeStyle = color;
  context.lineWidth = width;
  context.moveTo(x1, y1);
  context.lineTo(x2, y2);
  context.stroke();
  context.setLineDash([]);
}

function text(context, label, x, y, color, align = 'left') {
  context.fillStyle = color;
  context.textAlign = align;
  context.fillText(label, x, y);
}

function dot(context, x, y, radius, color) {
  context.fillStyle = color;
  context.beginPath();
  context.arc(x, y, radius, 0, 2 * Math.PI);
  context.fill();
}

function arrow(context, x, y, velocity, scale, color, width, label = '') {
  const length = velocity * scale;
  const tip = x + length;
  if (Math.abs(length) >= 1) {
    const head = Math.min(7, Math.abs(length) * .65);
    const base = tip - Math.sign(length) * head;
    line(context, x, y, tip, y, color, 2);
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(tip, y);
    context.lineTo(base, y - head * .6);
    context.lineTo(base, y + head * .6);
    context.fill();
  }
  if (label) {
    const caption = label + ' = ' + decimal(velocity) + ' m/s';
    const half = context.measureText(caption).width / 2 + 5;
    const center = Math.max(half, Math.min(width - half, (x + tip) / 2));
    text(context, caption, center, y - 9, color, 'center');
  }
}

function tickInterval(span, ticks) {
  const target = span / ticks;
  const unit = 10 ** Math.floor(Math.log10(target));
  return unit * [1, 2, 2.5, 5, 10].find((multiple) => multiple * unit >= target);
}

function drawTrack(context, toX, y, width, colors) {
  line(context, 12, y, width - 12, y, colors.muted);
  const { left, right } = visuals;
  const step = tickInterval(right - left, Math.max(3, Math.floor(width / 90)));
  for (let i = Math.ceil(left / step); i <= Math.floor(right / step); i++) {
    const x = toX(i * step);
    line(context, x, y - 4, x, y + 5, colors.muted);
    text(context, String(Number((i * step).toPrecision(5))), x, y + 20, colors.muted, 'center');
  }
  text(context, 'Position x (m)', width - 12, y + 39, colors.muted, 'right');
  const origin = toX(0);
  line(context, origin, 31, origin, y - 6, colors.muted, 1, [4, 5]);
  text(context, 'x = 0', origin, 22, colors.muted, 'center');
}

function drawKart(context, state, toX, y, colors) {
  const x = toX(state.position);
  const radius = Math.max(2, Math.min(8, 11 / Math.sqrt(model.count / 3)));
  for (const event of model.events.slice(0, state.count)) {
    const px = toX(particlePosition(event.position, event.ballVelocity, event.time, time));
    const py = y - 14 - (event.i % 3) * 9;
    dot(context, px, py, radius, colors.ejecta);
    if (model.count <= 10) {
      text(context, String(event.i), px, py + 4, colors.background, 'center');
    }
  }

  context.fillStyle = colors.body;
  context.fillRect(x - 31, y + 1, 62, 16);
  line(context, x - 31, y - 14, x - 31, y + 1, colors.accent, 2);
  line(context, x + 31, y - 14, x + 31, y + 1, colors.accent, 2);
  dot(context, x - 20, y + 20, 7, colors.ink);
  dot(context, x + 20, y + 20, 7, colors.ink);
  const remaining = model.fuel > 0 ? model.count - state.count : 0;
  for (let i = 0; i < Math.min(remaining, 12); i++) {
    const ballX = x - 24 + i % 6 * 9;
    const ballY = y - 4 - Math.floor(i / 6) * 10;
    dot(context, ballX, ballY, Math.min(4, radius), colors.ejecta);
  }
  if (remaining > 12) text(context, remaining + ' portions', x, y + 43, colors.ejecta, 'center');
}

function drawRocket(context, state, toX, y, colors) {
  for (const sample of visuals.fuelSamples) {
    if (sample.time > time) break;
    const { position, velocity } = sample;
    const px = toX(particlePosition(position, velocity, sample.time, time));
    const offset = sample.spread * Math.min(13, 2 + (time - sample.time) * 2);
    dot(context, px, y + offset, 2.4, colors.ejecta);
  }
  const x = toX(state.position);
  context.fillStyle = colors.body;
  context.beginPath();
  context.moveTo(x - 33, y - 16);
  context.lineTo(x + 18, y - 16);
  context.quadraticCurveTo(x + 44, y, x + 18, y + 16);
  context.lineTo(x - 33, y + 16);
  context.closePath();
  context.fill();
  context.fillStyle = colors.muted;
  context.fillRect(x - 42, y - 10, 9, 20);
  context.strokeStyle = colors.ink;
  context.lineWidth = 1;
  context.strokeRect(x - 27, y - 10, 34, 20);
  if (model.fuel > 0) {
    context.fillStyle = colors.ejecta;
    context.fillRect(x - 26, y - 9, 32 * (state.mass - model.dry) / model.fuel, 18);
  }
  dot(context, x + 19, y, 5, colors.velocity);
}

function drawScene(state, emitted, isKart, colors) {
  const { context, width, height } = drawingSurface(scene);
  const padding = Math.min(90, Math.max(48, width * .18));
  const { left, right, rocketFinal } = visuals;
  const toX = (x) => padding + (x - left) / (right - left) * (width - 2 * padding);
  const velocityScale = Math.min(15, (padding - 8) / Math.max(model.u, rocketFinal, 1));
  const y = height - 108;
  drawTrack(context, toX, height - 56, width, colors);
  if (isKart) {
    line(context, 12, y + 27, width - 12, y + 27, colors.line);
    drawKart(context, state, toX, y, colors);
  } else {
    drawRocket(context, state, toX, y, colors);
  }
  if (emitted !== null) {
    // After burnout, the last parcel falls behind the coasting rocket
    // by u times the time since separation.
    const timeSinceBurnout = Math.max(0, time - model.duration);
    const x = isKart
      ? toX(particlePosition(state.last.position, emitted, state.last.time, time))
      : toX(state.position - model.u * timeSinceBurnout);
    if (!isKart) dot(context, x, y - 22, 4, colors.ejecta);
    arrow(context, x, y - 42, emitted, velocityScale, colors.ejecta, width, isKart ? 'vᵢ' : 'vꜰ');
  }
  arrow(context, toX(state.position), y - 72, state.velocity, velocityScale, colors.velocity, width, isKart ? 'Vₖ' : 'vᵣ');
  readouts({ 'vector-scale': 'Arrow scale ' + decimal(velocityScale, 1) + ' px per m/s' });
}

function drawGraph(state, isKart, colors) {
  const { context, width, height } = drawingSurface(graph);
  const left = 48;
  const right = width - 16;
  const top = 27;
  const bottom = height - 35;
  const step = tickInterval(Math.max(.4, visuals.rocketFinal * 1.08), 4);
  const high = Math.ceil(visuals.rocketFinal * 1.08 / step) * step || 4 * step;
  const toX = (t) => left + t / model.end * (right - left);
  const toY = (v) => bottom - v / high * (bottom - top);
  for (let i = 0; i <= Math.round(high / step); i++) {
    const value = i * step;
    const y = toY(value);
    line(context, left, y, right, y, colors.line);
    text(context, String(Number(value.toPrecision(4))), left - 7, y + 4, colors.muted, 'right');
  }
  const timeTicks = width < 360 ? 4 : 5;
  for (let i = 0; i <= timeTicks; i++) {
    const tick = model.end * i / timeTicks;
    const x = toX(tick);
    line(context, x, top, x, bottom, colors.line);
    text(context, String(Number(tick.toFixed(1))), x, bottom + 16, colors.muted, 'center');
  }
  text(context, 'v (m/s)', left, 16, colors.muted);
  text(context, 't (s)', right, height - 4, colors.muted, 'right');
  line(context, toX(model.duration), top, toX(model.duration), bottom, colors.muted, 1, [4, 5]);

  context.beginPath();
  context.moveTo(left, bottom);
  let velocity = 0;
  for (const event of model.events) {
    context.lineTo(toX(event.time), toY(velocity));
    context.lineTo(toX(event.time), toY(event.velocity));
    velocity = event.velocity;
  }
  context.lineTo(right, toY(velocity));
  context.strokeStyle = colors.velocity;
  context.lineWidth = isKart ? 3 : 1.6;
  context.stroke();

  context.beginPath();
  context.moveTo(left, bottom);
  for (const sample of visuals.rocketCurve) {
    context.lineTo(toX(sample.time), toY(sample.velocity));
  }
  context.lineTo(right, toY(visuals.rocketFinal));
  context.strokeStyle = colors.accent;
  context.lineWidth = isKart ? 1.6 : 3;
  context.setLineDash([6, 4]);
  context.stroke();
  context.setLineDash([]);

  const x = toX(time);
  line(context, x, top, x, bottom, colors.ink);
  dot(context, x, toY(state.velocity), 4, isKart ? colors.velocity : colors.accent);
}

function emissionVelocity(state, isKart) {
  if (isKart) return state.last?.ballVelocity ?? null;
  return model.fuel > 0 && time > 0 ? state.velocity - model.u : null;
}

function phaseText(state, isKart) {
  if (model.fuel === 0) return 'No ejectable mass';
  if (time >= model.duration) return 'Coasting';
  return isKart ? state.count + ' / ' + model.count + ' ejected' : time === 0 ? 'Ready' : 'Burning';
}

function liveInsight(state, isKart, emitted) {
  if (model.fuel === 0) return 'With no ejectable mass, the vehicle remains at rest.';
  const coasting = time >= model.duration;
  let insight;
  if (isKart) {
    insight = state.last
      ? 'Latest velocity jump ' + decimal(state.last.jump, 3, true) + ' m/s. Earlier balls keep their velocities.'
      : 'Each throw transfers momentum between the kart and the released ball.';
  } else if (!coasting) {
    const flux = model.flow * (state.velocity - model.u);
    insight = 'Fuel momentum changes at ' + decimal(flux, 2, true) + ' kg·m/s per second. Rocket momentum changes at the opposite rate.';
  } else {
    insight = 'Fuel ejection has ended. Both momenta are constant.';
  }
  if (emitted === null) return insight;

  const direction = Math.abs(emitted) < 1e-10 ? 'stationary' : emitted > 0 ? 'moving forward' : 'moving backward';
  const relative = model.u === 0 ? '0.0' : '−' + decimal(model.u, 1);
  const ejecta = isKart ? 'The last ball' : coasting ? 'The last fuel parcel' : 'New exhaust';
  insight += ' ' + ejecta + ' is ' + direction
    + ' in the ground frame. Its relative velocity at separation is ' + relative + ' m/s.';
  if (!isKart && !coasting && emitted > 1e-10) insight += ' The rocket speeds up while its momentum decreases.';
  return insight;
}

function renderLedger(state) {
  const ledger = byId('ledger');
  if (state.count === ledgerCount) return;
  if (state.count === 0) {
    ledger.innerHTML = '<tr><td colspan="5">No balls ejected yet.</td></tr>';
  } else {
    if (ledgerCount <= 0) ledger.replaceChildren();
    if (state.count < ledgerCount) {
      while (ledger.rows.length > state.count) ledger.deleteRow(-1);
    }
    for (const event of model.events.slice(Math.max(0, ledgerCount), state.count)) {
      const row = ledger.insertRow();
      const values = [
        event.i, decimal(event.time), decimal(event.velocity),
        decimal(event.ballVelocity, 2, true), decimal(event.ballMomentum, 3, true),
      ];
      for (const value of values) row.insertCell().textContent = value;
    }
  }
  ledgerCount = state.count;
  readouts({ 'ledger-total': 'Σ pᵢ = ' + decimal(state.expelledMomentum, 4) + ' kg·m/s (sum of unrounded values)' });
}

function render() {
  const isKart = activeTab === tabs[0];
  const state = isKart ? sampleKart(model, time) : sampleRocket(model, time);
  const emitted = emissionVelocity(state, isKart);
  const vehicleMomentum = state.mass * state.velocity;
  // The maximum of u m ln(M0/m) is u M0/e, which bounds both models.
  const momentumScale = Math.max(1, model.initialMass * model.u / Math.E);
  const momentum = (p) => decimal(p) + ' kg·m/s';
  slider.value = time;
  slider.setAttribute('aria-valuetext', decimal(time) + ' seconds, ' + phaseText(state, isKart));
  byId('next').disabled = model.fuel === 0 || time >= model.duration;
  readouts({
    play: frame !== null ? 'Pause' : time >= model.end ? 'Replay' : 'Play',
    'time-value': decimal(time) + ' / ' + decimal(model.end, 0) + ' s',
    phase: phaseText(state, isKart),
    mass: decimal(state.mass) + ' kg',
    expelled: decimal(model.initialMass - state.mass) + ' kg',
    'vehicle-velocity': decimal(state.velocity) + ' m/s',
    'emission-label': isKart ? 'Last ball velocity' : time >= model.duration ? 'Last fuel velocity' : 'Fuel emission velocity',
    'emission-velocity': emitted === null ? '—' : decimal(emitted, 2, true) + ' m/s',
    'vehicle-momentum': momentum(vehicleMomentum),
    'expelled-momentum': momentum(state.expelledMomentum),
    'total-momentum': momentum(vehicleMomentum + state.expelledMomentum),
    'live-insight': liveInsight(state, isKart, emitted),
  });
  byId('positive-momentum').style.width = 50 * vehicleMomentum / momentumScale + '%';
  byId('negative-momentum').style.width = -50 * state.expelledMomentum / momentumScale + '%';
  if (isKart) renderLedger(state);

  const style = getComputedStyle(scene);
  const color = (name) => style.getPropertyValue('--' + name).trim();
  const colors = {
    ink: color('ink'), muted: color('muted'), line: color('line'), accent: color('accent'),
    velocity: color('velocity'), ejecta: color('ejecta'), body: color('vehicle-body'), background: color('scene'),
  };
  drawScene(state, emitted, isKart, colors);
  drawGraph(state, isKart, colors);
}

function stop() {
  if (frame !== null) cancelAnimationFrame(frame);
  frame = null;
  previousTimestamp = null;
}

function seek(t) {
  stop();
  time = t;
  render();
}

function tick(now) {
  if (previousTimestamp !== null) {
    const elapsed = Math.min(.1, (now - previousTimestamp) / 1000);
    time = Math.min(model.end, time + elapsed * Number(byId('speed').value));
  }
  if (time < model.end) {
    previousTimestamp = now;
    frame = requestAnimationFrame(tick);
  } else {
    stop();
  }
  render();
}

function rebuild(atTime = 0) {
  model = makeModel(...inputs.map((input) => Number(input.value)));
  visuals = sampleVisuals(model);
  ledgerCount = -1;
  slider.max = model.end;
  byId('timeline-track').style.gridTemplateColumns = model.duration + 'fr ' + coastDuration + 'fr';
  readouts({
    'dry-value': model.dry + ' kg',
    'fuel-value': model.fuel + ' kg',
    'relative-speed-value': decimal(model.u, 1) + ' m/s',
    'duration-value': model.duration + ' s',
    'ejection-duration': model.duration + ' s',
    'coast-duration': coastDuration + ' s',
    'mass-flow': decimal(model.ballMass, 3) + ' kg per ball · ' + decimal(model.flow)
      + ' kg/s average mass flow. Ball count also sets the comparison staircase in rocket mode.',
    'final-kart': decimal(visuals.kartFinal, 4) + ' m/s',
    'final-rocket': decimal(visuals.rocketFinal, 4) + ' m/s',
    'final-gap': decimal(visuals.rocketFinal - visuals.kartFinal, 4) + ' m/s',
  });
  seek(Math.min(atTime, model.end));
}

function activateTab(tab) {
  activeTab = tab;
  const isKart = tab === tabs[0];
  for (const candidate of tabs) {
    candidate.setAttribute('aria-selected', String(candidate === tab));
    candidate.tabIndex = candidate === tab ? 0 : -1;
  }
  byId('simulation').setAttribute('aria-labelledby', tab.id);
  byId('next').hidden = !isKart;
  byId('events').hidden = !isKart;
  byId('fuel-history').hidden = isKart;
  readouts({ 'ejection-phase-name': isKart ? 'Throws' : 'Burn' });
  seek(time);
}

for (const tab of tabs) {
  tab.addEventListener('click', () => activateTab(tab));
  tab.addEventListener('keydown', (event) => {
    let target;
    if (event.key === 'Home') target = tabs[0];
    if (event.key === 'End') target = tabs[1];
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') target = tabs.find((candidate) => candidate !== tab);
    if (!target) return;
    event.preventDefault();
    target.focus();
    activateTab(target);
  });
}

for (const input of inputs) input.addEventListener('input', () => rebuild());
slider.addEventListener('input', () => seek(slider.valueAsNumber));
byId('reset-timeline').addEventListener('click', () => seek(0));
byId('reset-parameters').addEventListener('click', () => {
  byId('parameter-form').reset();
  rebuild(time);
});
byId('next').addEventListener('click', () => {
  const next = model.events.find((event) => event.time > time);
  if (next) seek(next.time);
});
play.addEventListener('click', () => {
  if (frame !== null) {
    stop();
  } else {
    if (time >= model.end) time = 0;
    frame = requestAnimationFrame(tick);
  }
  render();
});

readouts({ 'ejection-phase-name': 'Throws' });
rebuild();
const onResize = new ResizeObserver(render);
onResize.observe(scene);
onResize.observe(graph);
new MutationObserver(render).observe(document.documentElement, { attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', render);
