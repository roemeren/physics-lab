(() => {
  'use strict';

  const throwTime = 1.2;
  const coastTime = 6.3;
  const approachDistance = 6;
  const rearSlotX = -57;
  const ballY = -39;
  const get = id => document.getElementById(id);
  const canvas = get('scene');
  const ctx = canvas.getContext('2d');
  const timeSlider = get('time');
  const phase = get('phase');
  const tabs = [get('recoil-tab'), get('capture-tab')];
  const captureReadings = document.querySelectorAll('.capture-reading');
  const play = get('play');
  const playbackSpeed = get('speed');
  const root = document.documentElement;
  const inputs = [
    { element: get('kart-mass'), unit: ' kg' },
    { element: get('ball-mass'), unit: ' kg' },
    { element: get('ball-speed'), unit: ' m/s' },
    { element: get('ball-count'), unit: '' }
  ];

  const [kartMassInput, ballMassInput, ballSpeedInput, ballCountInput] = inputs.map(({ element }) => element);
  const maxBallMass = Number(ballMassInput.max);
  const minKartMass = Number(kartMassInput.min) + Number(ballCountInput.min) * maxBallMass;
  const maxKartTravel = maxBallMass * Number(ballSpeedInput.max) / minKartMass * coastTime;

  let capture = false;
  let model;
  let time = 0;
  let frame = null;
  let lastTimestamp = null;
  let view;

  function updateModel() {
    const [kartMass, ballMass, ballSpeed, finalCount] = inputs.map(({ element, unit }) => {
      get(element.id + '-value').textContent = element.value + unit;
      return element.valueAsNumber;
    });
    const initialCount = finalCount + (capture ? -1 : 1);
    const initialMass = kartMass + initialCount * ballMass;
    const finalMass = kartMass + finalCount * ballMass;
    const ballMomentum = ballMass * ballSpeed;
    const finalVelocity = ballMomentum / finalMass;
    const eventTime = capture ? approachDistance / ballSpeed : throwTime;
    const duration = eventTime + coastTime;
    model = { initialMass, finalMass, finalCount, ballMass, ballSpeed, ballMomentum, finalVelocity, eventTime, duration };
    timeSlider.max = duration;
    get('timeline-track').style.setProperty('--event-point', 100 * eventTime / duration + '%');
    get('event-timing').textContent = (capture ? 'Capture' : 'Throw') + ' at ' + eventTime.toFixed(2) + ' s';
    get('ball-transition').textContent = (capture ? 'Capture' : 'Recoil') + ': ' + initialCount + ' → ' + finalCount + ' balls aboard';
    get('remaining-mass').textContent = finalMass + ' kg';
    get('recoil-speed').textContent = finalVelocity.toFixed(3) + ' m/s';
    get('total-momentum').textContent = capture ? formatMomentum(ballMomentum) : '0 kg·m/s';
  }

  function formatMomentum(momentum) {
    return (momentum > 0 ? '+' : '') + momentum.toFixed(2) + ' kg·m/s';
  }

  // Evaluate positions directly in SI units, including when scrubbing backward.
  // The interacting ball's displacement is measured from the stationary rear slot.
  function motionAt(seconds) {
    const { eventTime, finalVelocity, ballSpeed } = model;
    const after = seconds >= eventTime;
    const elapsed = seconds - eventTime;
    const kartVelocity = after ? finalVelocity : 0;
    const ballVelocityBefore = capture ? ballSpeed : 0;
    const ballVelocityAfter = capture ? finalVelocity : -ballSpeed;
    const coastElapsed = Math.max(0, elapsed);
    return {
      after,
      kartDisplacement: finalVelocity * coastElapsed,
      ballDisplacement: ballVelocityBefore * Math.min(0, elapsed) + ballVelocityAfter * coastElapsed,
      kartVelocity,
      ballVelocity: after ? ballVelocityAfter : ballVelocityBefore
    };
  }

  function line(points, color, width = 1) {
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function circle(x, y, radius, color) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 2 * Math.PI);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function roundedBox(x, y, width, height, radius, color) {
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function drawTrack() {
    const { width, height, trackY, origin, pixelsPerMetre, colors } = view;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = colors.scene;
    ctx.fillRect(0, 0, width, height);

    // A fixed grid and origin make even slow motion visible against the ground.
    const gridSpacing = 2 * pixelsPerMetre;
    for (let x = origin % gridSpacing; x < width; x += gridSpacing) {
      line([[x, 0], [x, trackY]], colors.grid);
    }
    for (let y = trackY - gridSpacing; y > 0; y -= gridSpacing) {
      line([[0, y], [width, y]], colors.grid);
    }
    ctx.save();
    ctx.setLineDash([4, 5]);
    line([[origin, 23], [origin, trackY + 9]], colors.track);
    ctx.restore();
    ctx.fillStyle = colors.grid;
    ctx.fillRect(0, trackY, width, height - trackY);
    line([[0, trackY], [width, trackY]], colors.track, 2);

    for (let x = origin % gridSpacing; x < width; x += gridSpacing) {
      line([[x, trackY], [x, trackY + 6]], colors.track);
    }
    ctx.fillStyle = colors.muted;
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('0 m', origin, trackY + 23);
    ctx.textAlign = 'right';
    ctx.fillText('+x →', width - 14, trackY + 23);
  }

  function drawBall(x, y) {
    circle(x, y, 7, '#ecaa58');
    circle(x - 1.8, y - 2.6, 1.05, '#5d391c');
    circle(x + 1.5, y - 2.5, 1.05, '#5d391c');
    circle(x + .1, y + .5, 1.05, '#5d391c');
  }

  function drawKart(x, lastOriginalSlot, rearOccupied, distance) {
    const { trackY, spriteScale, colors } = view;
    ctx.save();
    ctx.translate(x, trackY);
    ctx.scale(spriteScale, spriteScale);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Static seated rider, with the kart deck and ball rack below.
    roundedBox(17, -48, 23, 19, 3, colors.riderShadow);
    line([[39, -33], [42, -55]], colors.riderShadow, 5);
    line([[24, -45], [12, -43], [7, -31]], colors.riderShadow, 8);
    line([[24, -48], [28, -66]], colors.rider, 15);
    line([[26, -64], [16, -58], [7, -60]], colors.rider, 6);
    circle(24, -82, 11, colors.rider);
    roundedBox(12, -85, 16, 6, 3, colors.wheel);

    roundedBox(-64, -32, 127, 13, 5, colors.kart);
    roundedBox(-69, -25, 136, 8, 3, colors.kart);
    line([[-65, -27], [62, -27]], colors.kartEdge, 2);
    for (const wheelX of [-43, 41]) {
      circle(wheelX, -12, 12, colors.wheel);
      circle(wheelX, -12, 7, colors.track);
      ctx.save();
      ctx.translate(wheelX, -12);
      ctx.rotate(distance * view.pixelsPerMetre / (12 * spriteScale));
      line([[-5, 0], [5, 0]], colors.wheel, 2);
      line([[0, -5], [0, 5]], colors.wheel, 2);
      ctx.restore();
      circle(wheelX, -12, 2.5, colors.rider);
    }
    // Original balls retain their slots when the rear slot changes occupancy.
    for (let slot = rearOccupied ? 0 : 1; slot <= lastOriginalSlot; slot++) {
      drawBall(rearSlotX + slot * 16, ballY);
    }
    ctx.restore();
  }

  function drawVelocityArrow(x, y, direction, color, label) {
    ctx.font = '600 13px system-ui, sans-serif';
    const halfWidth = Math.max(19, ctx.measureText(label).width / 2) + 6;
    // Keep the label and its arrow together when they reach a canvas edge.
    const center = Math.max(halfWidth, Math.min(view.width - halfWidth, x + direction * 18.5));
    x = center - direction * 18.5;
    const end = x + direction * 37;
    line([[x, y], [end, y]], color, 2.5);
    line([[end - direction * 8, y - 5], [end, y], [end - direction * 8, y + 5]], color, 2.5);
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.fillText(label, center, y - 9);
  }

  function drawScene(motion, ballVelocity, kartVelocity) {
    const { origin, trackY, pixelsPerMetre, spriteScale, colors } = view;
    const kartX = origin + pixelsPerMetre * motion.kartDisplacement;
    const ballX = origin + rearSlotX * spriteScale + pixelsPerMetre * motion.ballDisplacement;
    drawTrack();
    const rearOccupied = capture === motion.after;
    const originalBalls = model.finalCount - Number(capture);
    drawKart(kartX, originalBalls, rearOccupied, motion.kartDisplacement);

    if (!rearOccupied && ballX >= -7 * spriteScale) {
      ctx.save();
      ctx.translate(ballX, trackY + ballY * spriteScale);
      ctx.scale(spriteScale, spriteScale);
      drawBall(0, 0);
      ctx.restore();
      const direction = capture ? 1 : -1;
      drawVelocityArrow(ballX + 16 * direction, trackY - 75 * spriteScale, direction, colors.ball, ballVelocity);
    }
    if (motion.after) {
      const label = capture ? 'Together ' + kartVelocity : kartVelocity;
      drawVelocityArrow(kartX + 8, trackY - 114 * spriteScale, 1, colors.velocity, label);
    }
  }

  function measureView() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const pixelRatio = window.devicePixelRatio || 1;
    const styles = getComputedStyle(root);
    const names = ['scene', 'grid', 'track', 'muted', 'kart', 'kart-edge', 'wheel', 'rider', 'rider-shadow', 'ball', 'velocity'];
    const colors = Object.fromEntries(names.map(name => [
      name.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase()),
      styles.getPropertyValue('--' + name).trim()
    ]));
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    const spriteScale = Math.min(1.22, Math.max(.69, width / 470));
    // Fit the incoming ball at t = 0 and the fastest kart at the end on the same grid.
    const margin = 70 * spriteScale + 8;
    const pixelsPerMetre = (width - 2 * margin) / (approachDistance + maxKartTravel);
    const origin = margin + approachDistance * pixelsPerMetre;
    view = { width, height, origin, trackY: height - 38, spriteScale, colors, pixelsPerMetre };
  }

  function render() {
    const motion = motionAt(time);
    const kartVelocity = motion.after ? '+' + motion.kartVelocity.toFixed(3) + ' m/s' : '0 m/s';
    let ballVelocity = '0 m/s';
    if (capture) {
      ballVelocity = motion.after ? kartVelocity : '+' + model.ballSpeed + ' m/s';
    } else if (motion.after) {
      ballVelocity = '−' + model.ballSpeed + ' m/s';
    }
    const title = capture
      ? (motion.after ? 'After capture' : 'Approaching')
      : (motion.after ? 'After throw' : 'Before throw');
    if (phase.textContent !== title) {
      phase.textContent = title;
      get('ball-label').textContent = capture ? (motion.after ? 'Captured ball' : 'Incoming ball') : 'Ball';
    }
    phase.dataset.after = motion.after;
    timeSlider.value = time;
    get('time-value').textContent = time.toFixed(2) + ' s';
    get('ball-velocity').textContent = (motion.ballVelocity < 0 ? '← ' : motion.ballVelocity > 0 ? '→ ' : '') + ballVelocity;
    get('kart-velocity').textContent = (motion.after ? '→ ' : '') + kartVelocity;
    if (capture) {
      get('ball-momentum').textContent = formatMomentum(model.ballMass * motion.ballVelocity);
      get('kart-momentum').textContent = formatMomentum(model.initialMass * motion.kartVelocity);
    }
    if (view) drawScene(motion, ballVelocity, kartVelocity);
  }

  function pause() {
    cancelAnimationFrame(frame);
    frame = null;
    lastTimestamp = null;
    play.textContent = time >= model.duration ? 'Replay' : 'Play';
  }

  // The clock controls playback only. Parameter edits start a new run at rest.
  function tick(timestamp) {
    const delta = lastTimestamp === null ? 0 : (timestamp - lastTimestamp) / 1000;
    lastTimestamp = timestamp;
    time = Math.min(model.duration, time + delta * Number(playbackSpeed.value));
    render();
    if (time < model.duration) {
      frame = requestAnimationFrame(tick);
    } else {
      pause();
    }
  }

  function reset() {
    time = 0;
    pause();
    render();
  }

  play.addEventListener('click', () => {
    if (frame !== null) {
      pause();
      return;
    }
    if (time >= model.duration) reset();
    play.textContent = 'Pause';
    frame = requestAnimationFrame(tick);
  });
  get('reset').addEventListener('click', reset);
  timeSlider.addEventListener('input', () => {
    time = timeSlider.valueAsNumber;
    pause();
    render();
  });
  for (const { element } of inputs) {
    element.addEventListener('input', () => {
      updateModel();
      reset();
    });
  }

  window.addEventListener('storage', event => {
    if (event.key === 'physics-lab-theme') {
      root.dataset.theme = event.newValue === 'light' ? 'light' : 'dark';
      updateThemeButton();
    }
  });

  function selectTab(index) {
    if (capture === (index === 1)) return;
    capture = index === 1;
    tabs.forEach((tab, tabIndex) => {
      const selected = index === tabIndex;
      tab.setAttribute('aria-selected', selected);
      tab.tabIndex = selected ? 0 : -1;
    });
    get('experiment').setAttribute('aria-labelledby', tabs[index].id);
    get('speed-label').textContent = capture ? 'Incoming ball speed' : 'Backward throw speed';
    get('readings-heading').textContent = capture ? 'Capture readouts' : 'After the throw';
    get('mass-label').textContent = capture ? 'Combined mass after capture' : 'Remaining mass';
    get('velocity-label').textContent = capture ? 'Common velocity after capture' : 'Kart recoil speed';
    get('recoil-explanation').hidden = capture;
    get('capture-explanation').hidden = !capture;
    for (const reading of captureReadings) reading.hidden = !capture;
    updateModel();
    reset();
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectTab(index));
    tab.addEventListener('keydown', event => {
      const next = { ArrowLeft: 1 - index, ArrowRight: 1 - index, Home: 0, End: 1 }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      selectTab(next);
      tabs[next].focus();
    });
  });

  updateModel();
  function redraw() {
    measureView();
    render();
  }

  redraw();
  new ResizeObserver(redraw).observe(canvas);
  new MutationObserver(redraw).observe(root, { attributeFilter: ['data-theme'] });
})();
