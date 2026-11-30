const fullTurn = 2 * Math.PI;
const byId = (id) => document.getElementById(id);
const canvas = byId('scene');
const context = canvas.getContext('2d');
const parameter = byId('parameter');
const mode = byId('mode');
const omega = byId('omega');
const speed = byId('speed');
const play = byId('play');
const pause = byId('pause');
const projections = byId('projections');
const translated = byId('translated');

let angle = 0;
let frame = null;
let previousTimestamp = null;

function isTimeMode() {
  return mode.value === 'time';
}

function angleRate() {
  // One radian per playback second at 1× in angle mode.
  return isTimeMode() ? omega.valueAsNumber : 1;
}

function sample(x, coefficient) {
  const real = Math.cos(x);
  const imaginary = Math.sin(x);
  const tangent = [-imaginary, real];
  return {
    position: [real, imaginary],
    tangent,
    derivative: tangent.map((component) => coefficient * component),
  };
}

function decimal(value, digits = 3) {
  // Avoid displaying negative zero at the axis crossings.
  const rounded = Math.abs(value) < .5 * 10 ** -digits ? 0 : value;
  return rounded.toFixed(digits).replace('-', '−');
}

function complex([real, imaginary]) {
  const sign = imaginary <= -.0005 ? ' − ' : ' + ';
  return decimal(real) + sign + decimal(Math.abs(imaginary)) + 'i';
}

function drawLine([x1, y1], [x2, y2], color, width = 1, dash = []) {
  context.beginPath();
  context.setLineDash(dash);
  context.strokeStyle = color;
  context.lineWidth = width;
  context.moveTo(x1, y1);
  context.lineTo(x2, y2);
  context.stroke();
  context.setLineDash([]);
}

function drawArrow(start, tip, color, dash = []) {
  const direction = Math.atan2(tip[1] - start[1], tip[0] - start[0]);
  const head = Math.min(9, .5 * Math.hypot(tip[0] - start[0], tip[1] - start[1]));
  const baseX = tip[0] - head * Math.cos(direction);
  const baseY = tip[1] - head * Math.sin(direction);
  const sideX = head * .5 * Math.sin(direction);
  const sideY = head * .5 * Math.cos(direction);
  drawLine(start, [baseX, baseY], color, 2.5, dash);
  context.beginPath();
  context.moveTo(...tip);
  context.lineTo(baseX + sideX, baseY - sideY);
  context.lineTo(baseX - sideX, baseY + sideY);
  context.closePath();
  context.fillStyle = color;
  context.fill();
}

function draw({ position, tangent, derivative }) {
  const { width, height } = canvas.getBoundingClientRect();
  if (width === 0 || height === 0) return;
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
  const gridColor = color('--line');
  const positionColor = color('--normal');
  const derivativeColor = color('--velocity');
  const projectionColor = color('--gravity');
  const background = color('--scene');

  const origin = [width / 2, height / 2];
  const extent = 2.55;
  // The longest possible anchored arrow ends sqrt(1 + 2²) units from
  // the origin. The plot fits that case at every angle and every ω.
  const scale = (Math.min(width, height) / 2 - 10) / extent;
  const map = (x, y) => [origin[0] + scale * x, origin[1] - scale * y];
  const [real, imaginary] = position;
  const [tangentX, tangentY] = tangent;
  const [derivativeX, derivativeY] = derivative;
  const point = map(...position);

  for (const tick of [-2, -1, 1, 2]) {
    drawLine(map(tick, -extent), map(tick, extent), gridColor);
    drawLine(map(-extent, tick), map(extent, tick), gridColor);
  }
  drawLine(map(-extent, 0), map(extent, 0), muted);
  drawLine(map(0, -extent), map(0, extent), muted);

  function label(text, [x, y], fill) {
    context.strokeStyle = background;
    context.lineWidth = 3;
    context.strokeText(text, x, y);
    context.fillStyle = fill;
    context.fillText(text, x, y);
  }

  context.font = '12px system-ui';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  for (const tick of [-2, -1, 1, 2]) {
    label(decimal(tick, 0), map(tick, -.18), muted);
    label(decimal(tick, 0), map(-.21, tick), muted);
  }
  label('Re', map(2.34, .2), ink);
  label('Im', map(.23, 2.37), ink);

  context.beginPath();
  context.arc(...origin, scale, 0, fullTurn);
  context.strokeStyle = muted;
  context.lineWidth = 1.5;
  context.stroke();

  if (projections.checked) {
    drawLine(point, map(real, 0), projectionColor, 1.5, [4, 4]);
    drawLine(point, map(0, imaginary), projectionColor, 1.5, [4, 4]);
  }

  drawArrow(origin, point, positionColor);
  if (translated.checked) {
    drawArrow(origin, map(...derivative), derivativeColor, [4, 4]);
  }
  drawArrow(point, map(real + derivativeX, imaginary + derivativeY), derivativeColor);

  const corner = .17;
  const alongRadius = map((1 - corner) * real, (1 - corner) * imaginary);
  const alongTangent = map(real + corner * tangentX, imaginary + corner * tangentY);
  const squareCorner = map(
    (1 - corner) * real + corner * tangentX,
    (1 - corner) * imaginary + corner * tangentY,
  );
  drawLine(alongRadius, squareCorner, ink, 1.5);
  drawLine(squareCorner, alongTangent, ink, 1.5);

  context.beginPath();
  context.arc(...point, 4, 0, fullTurn);
  context.fillStyle = positionColor;
  context.fill();
  context.font = 'bold 13px system-ui';
  context.lineJoin = 'round';
  label('z', map(.55 * real - .19 * tangentX, .55 * imaginary - .19 * tangentY), positionColor);
  label('z′', map(real + derivativeX + .18 * real, imaginary + derivativeY + .18 * imaginary), derivativeColor);
  if (translated.checked) {
    label(isTimeMode() ? 'iωz' : 'iz', map(derivativeX - .21 * real, derivativeY - .21 * imaginary), derivativeColor);
  }
}

function render() {
  const rate = angleRate();
  const state = sample(angle, rate);
  const [real, imaginary] = state.position;
  const [derivativeX, derivativeY] = state.derivative;
  const value = angle / rate;
  const unit = isTimeMode() ? ' s' : ' rad';
  const valueText = decimal(value) + unit;
  parameter.value = value;
  parameter.setAttribute('aria-valuetext', valueText);
  byId('parameter-value').textContent = valueText + ' / ' + decimal(fullTurn / rate) + unit;
  byId('angle').textContent = decimal(angle) + ' rad';
  byId('position').textContent = complex(state.position);
  byId('derivative').textContent = complex(state.derivative);
  byId('position-magnitude').textContent = decimal(Math.hypot(...state.position));
  byId('derivative-magnitude').textContent = decimal(Math.hypot(...state.derivative));
  byId('dot-product').textContent = decimal(real * derivativeX + imaginary * derivativeY);
  byId('translated-key').hidden = !translated.checked;
  byId('projection-key').hidden = !projections.checked;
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
    const elapsed = (timestamp - previousTimestamp) / 1000;
    angle = Math.min(fullTurn, angle + elapsed * Number(speed.value) * angleRate());
  }
  previousTimestamp = timestamp;
  render();
  if (angle === fullTurn) {
    stopPlayback();
  } else {
    frame = requestAnimationFrame(tick);
  }
}

function reset() {
  stopPlayback();
  angle = 0;
  render();
}

function updateParameters() {
  byId('time-settings').hidden = !isTimeMode();
  byId('omega-value').textContent = decimal(omega.valueAsNumber, 2) + ' rad/s';
  byId('parameter-label').textContent = isTimeMode() ? 'Time t' : 'Angle x';
  byId('derivative-note').textContent = isTimeMode()
    ? 'The prime denotes differentiation with respect to time.'
    : 'The prime denotes differentiation with respect to angle.';
  parameter.max = fullTurn / angleRate();
}

play.addEventListener('click', () => {
  if (frame !== null) return;
  if (angle === fullTurn) angle = 0;
  play.disabled = true;
  pause.disabled = false;
  frame = requestAnimationFrame(tick);
});
pause.addEventListener('click', stopPlayback);
byId('reset').addEventListener('click', reset);
parameter.addEventListener('input', () => {
  stopPlayback();
  const value = parameter.valueAsNumber;
  // Snap the serialized slider endpoint to the exact full turn.
  angle = Number(parameter.max) - value < 1e-12 ? fullTurn : value * angleRate();
  render();
});
mode.addEventListener('change', () => {
  stopPlayback();
  updateParameters();
  render();
});
omega.addEventListener('input', () => {
  updateParameters();
  reset();
});
projections.addEventListener('change', render);
translated.addEventListener('change', render);
byId('theme').addEventListener('click', render);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', render);
new ResizeObserver(render).observe(canvas);

updateParameters();
render();
