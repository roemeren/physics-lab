// SI units throughout, with upward positive and the surface at height zero.
const g = 9.81;
const byId = (id) => document.getElementById(id);
const parameters = ['initial', 'rebound', 'mass', 'contact'].map(byId);
const slider = byId('time');
const timelineTrack = document.querySelector('.timeline-track');
const phaseLabel = byId('phase');
const canvas = byId('scene');
const context = canvas.getContext('2d');
const play = byId('play');
const pause = byId('pause');
const speed = byId('speed');

let model;
let time = 0;
let frame = null;
let previousTimestamp = null;

function readParameters() {
  const [initial, rebound, mass, contact] = parameters.map((input) => input.valueAsNumber);
  const fallTime = Math.sqrt(2 * initial / g);
  const riseTime = Math.sqrt(2 * rebound / g);
  const incoming = -g * fallTime;
  const outgoing = g * riseTime;
  const contactEnd = fallTime + contact;
  const contactAcceleration = (outgoing - incoming) / contact;
  return {
    initial, rebound, mass, contact, fallTime, riseTime, incoming, outgoing,
    contactEnd, contactAcceleration,
    end: contactEnd + riseTime,
    weight: mass * g,
    normal: mass * (g + contactAcceleration),
  };
}

function sample(t) {
  if (t < model.fallTime) {
    return {
      phase: t === 0 ? 'Release' : 'Free fall',
      height: model.initial - g * t ** 2 / 2,
      velocity: -g * t,
      acceleration: -g,
      normal: 0,
    };
  }
  if (t < model.contactEnd) {
    const elapsed = t - model.fallTime;
    return {
      phase: 'Contact', height: 0,
      velocity: model.incoming + model.contactAcceleration * elapsed,
      acceleration: model.contactAcceleration, normal: model.normal,
    };
  }
  // The zero-height run ends in supported rest. At a positive apex the
  // point mass is still in free flight, even though playback stops there.
  if (model.rebound === 0) {
    return { phase: 'At rest', height: 0, velocity: 0, acceleration: 0, normal: model.weight };
  }
  const remaining = Math.max(0, model.end - t);
  return {
    phase: remaining === 0 ? 'Rebound apex' : 'Upward flight',
    height: Math.max(0, model.rebound - g * remaining ** 2 / 2),
    velocity: g * remaining,
    acceleration: -g,
    normal: 0,
  };
}

function quantity(id, value) {
  byId(id).textContent = value;
}

function decimal(value, digits = 2) {
  // Avoid displaying negative zero around the direction reversal.
  return Math.abs(value) < .5 * 10 ** -digits ? (0).toFixed(digits) : value.toFixed(digits);
}

function drawLine(x1, y1, x2, y2, color, width = 1, dash = []) {
  context.beginPath();
  context.setLineDash(dash);
  context.strokeStyle = color;
  context.lineWidth = width;
  context.moveTo(x1, y1);
  context.lineTo(x2, y2);
  context.stroke();
  context.setLineDash([]);
}

function drawArrow(x, y, displacement, color, label, background) {
  if (Math.abs(displacement) < 1) return;
  const tip = y + displacement;
  const head = Math.min(9, Math.abs(displacement) * .6);
  const base = tip - Math.sign(displacement) * head;
  drawLine(x, y, x, base, color, 2.5);
  context.fillStyle = color;
  context.beginPath();
  context.moveTo(x, tip);
  context.lineTo(x - head * .6, base);
  context.lineTo(x + head * .6, base);
  context.fill();
  context.font = 'bold 13px system-ui';
  context.strokeStyle = background;
  context.lineWidth = 3;
  context.strokeText(label, x + 8, tip);
  context.fillText(label, x + 8, tip);
}

function draw(state) {
  const { width, height } = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  const pixelsWide = Math.round(width * ratio);
  const pixelsHigh = Math.round(height * ratio);
  if (canvas.width !== pixelsWide || canvas.height !== pixelsHigh) {
    canvas.width = pixelsWide;
    canvas.height = pixelsHigh;
  }
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  const style = getComputedStyle(canvas);
  const color = (name) => style.getPropertyValue(name).trim();
  const ink = color('--ink');
  const muted = color('--muted');
  const line = color('--line');
  const accent = color('--accent');
  const background = color('--scene');
  const left = 56;
  const right = width - 12;
  const floor = height - 88;
  const x = left + (right - left) * .44;
  const highest = Math.max(model.initial, model.rebound);
  const toY = (meters) => floor - meters / highest * (floor - 48);
  const y = toY(state.height);

  context.font = '12px system-ui';
  context.textBaseline = 'middle';
  drawLine(left, toY(highest), left, floor, muted);
  const targetStep = highest / 4;
  const unit = 10 ** Math.floor(Math.log10(targetStep));
  const tickStep = [1, 2, 2.5, 5, 10].map((n) => n * unit).find((step) => step >= targetStep);
  context.textAlign = 'right';
  context.fillStyle = muted;
  for (let meters = 0; meters <= highest + 1e-12; meters += tickStep) {
    const tickY = toY(meters);
    drawLine(left - 4, tickY, left + 4, tickY, muted);
    context.fillText(Number(meters.toPrecision(4)) + ' m', left - 8, tickY);
  }

  drawLine(x, toY(highest), x, floor, muted, 1, [2, 5]);
  const initialY = toY(model.initial);
  const reboundY = toY(model.rebound);
  drawLine(left + 6, initialY, right, initialY, muted, 1, [6, 6]);
  // Offset the dashes so both colors are visible when the heights coincide.
  context.lineDashOffset = 6;
  drawLine(left + 6, reboundY, right, reboundY, accent, 1, [6, 6]);
  context.lineDashOffset = 0;

  for (let hatch = left + 8; hatch < right; hatch += 12) {
    drawLine(hatch, floor, hatch - 7, floor + 8, line);
  }
  drawLine(left, floor, right, floor, ink, 1.5);
  // A zero-height rebound shares the surface. Keep its dashed guide visible.
  if (model.rebound === 0) drawLine(left + 6, floor, right, floor, accent, 2, [6, 6]);
  context.textAlign = 'left';
  context.fillStyle = muted;
  context.fillText('Surface', left, floor + 19);
  context.font = '600 12px system-ui';
  context.fillText('hᵢ = ' + decimal(model.initial, 1) + ' m', left + 8, initialY - 12);
  context.textAlign = 'right';
  context.fillStyle = accent;
  context.fillText('h_f = ' + decimal(model.rebound, 1) + ' m', right, reboundY + 14);
  context.textAlign = 'left';

  // Log compression keeps both force arrows readable over the slider ranges.
  const forceLength = (force) => 8 * Math.log1p(force / .6);
  drawArrow(x - 30, y, forceLength(model.weight), color('--gravity'), 'mg', background);
  drawArrow(x + 30, y, -forceLength(state.normal), color('--normal'),
    state.phase === 'At rest' ? 'N' : 'N̄', background);
  drawArrow(x + 65, y, -5.5 * state.velocity, color('--velocity'), 'v', background);
  context.fillStyle = ink;
  context.beginPath();
  context.arc(x, y, 6, 0, 2 * Math.PI);
  context.fill();
}

function render() {
  const state = sample(time);
  slider.value = time;
  const timeText = decimal(time, 3) + ' / ' + decimal(model.end, 3) + ' s';
  slider.setAttribute('aria-valuetext', timeText);
  quantity('time-value', timeText);
  if (phaseLabel.textContent !== state.phase) phaseLabel.textContent = state.phase;
  quantity('elapsed', decimal(time, 3) + ' s');
  quantity('height', decimal(state.height, 3) + ' m');
  quantity('velocity', decimal(state.velocity) + ' m/s');
  quantity('acceleration', decimal(state.acceleration) + ' m/s²');
  quantity('momentum', decimal(model.mass * state.velocity) + ' kg·m/s');
  quantity('gravity', decimal(-model.weight) + ' N');
  quantity('normal', decimal(state.normal) + ' N');
  quantity('net-force', decimal(state.normal - model.weight) + ' N');
  draw(state);
}

function stopPlayback() {
  if (frame !== null) cancelAnimationFrame(frame);
  frame = null;
  previousTimestamp = null;
  play.disabled = false;
  pause.disabled = true;
}

function tick(timestamp) {
  if (previousTimestamp !== null) {
    time = Math.min(model.end, time + (timestamp - previousTimestamp) / 1000 * Number(speed.value));
  }
  previousTimestamp = timestamp;
  render();
  if (time >= model.end) {
    stopPlayback();
  } else {
    frame = requestAnimationFrame(tick);
  }
}

function reset() {
  stopPlayback();
  time = 0;
  model = readParameters();
  slider.max = model.end;
  // Use percentages so even runs shorter than a second fill the track.
  timelineTrack.style.gridTemplateColumns = [model.fallTime, model.contact, model.riseTime]
    .map((duration) => duration / model.end * 100 + '%')
    .join(' ');
  quantity('fall-duration', decimal(model.fallTime, 3) + ' s');
  quantity('contact-duration', decimal(model.contact, 3) + ' s');
  quantity('rise-duration', decimal(model.riseTime, 3) + ' s');
  quantity('initial-value', decimal(model.initial, 1) + ' m');
  quantity('rebound-value', decimal(model.rebound, 1) + ' m');
  quantity('mass-value', decimal(model.mass, 1) + ' kg');
  quantity('contact-value', decimal(model.contact) + ' s');
  render();
}

play.addEventListener('click', () => {
  if (frame !== null) return;
  if (time >= model.end) time = 0;
  play.disabled = true;
  pause.disabled = false;
  frame = requestAnimationFrame(tick);
});
pause.addEventListener('click', stopPlayback);
byId('reset').addEventListener('click', reset);
slider.addEventListener('input', () => {
  stopPlayback();
  const selectedTime = slider.valueAsNumber;
  // Range controls can round the serialized maximum by a few decimal places.
  time = model.end - selectedTime < 1e-12 ? model.end : selectedTime;
  render();
});
parameters.forEach((input) => input.addEventListener('input', reset));

reset();
new ResizeObserver(render).observe(canvas);
byId('theme').addEventListener('click', render);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', render);
