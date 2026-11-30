(() => {
  const maxTerms = 16;
  const angleLabels = ['−π', '−π/2', '0', 'π/2', 'π'];
  const functions = {
    complex: {
      extent: Math.PI,
      labels: angleLabels,
      formula: 'e<sup>ix</sup> = 1 + ix − x²/2! − ix³/3! + x⁴/4! + ⋯',
      exact: x => [Math.cos(x), Math.sin(x)]
    },
    exp: {
      extent: 1.5,
      labels: ['−1.5', '−0.75', '0', '0.75', '1.5'],
      formula: 'e<sup>x</sup> = 1 + x + x²/2! + x³/3! + ⋯',
      exact: x => [Math.exp(x), 0]
    },
    cos: {
      extent: Math.PI,
      labels: angleLabels,
      formula: 'cos x = 1 − x²/2! + x⁴/4! − x⁶/6! + ⋯',
      exact: x => [Math.cos(x), 0]
    },
    sin: {
      extent: Math.PI,
      labels: angleLabels,
      formula: 'sin x = x − x³/3! + x⁵/5! − x⁷/7! + ⋯',
      exact: x => [Math.sin(x), 0]
    }
  };

  function evaluateSeries(kind, x, count) {
    const degreeStep = kind === 'cos' || kind === 'sin' ? 2 : 1;
    let degree = kind === 'sin' ? 1 : 0;
    let coefficient = degree === 1 ? x : 1;
    let sum = [0, 0];
    const terms = [];
    for (let index = 0; index < count; index += 1) {
      const direction = kind === 'complex' ? index % 4 : 0;
      const sign = direction < 2 ? 1 : -1;
      const value = direction % 2 ? [0, sign * coefficient] : [sign * coefficient, 0];
      sum = [sum[0] + value[0], sum[1] + value[1]];
      terms.push({ degree, value, sum });
      // For sine and cosine, advance two factorial factors and alternate the sign.
      coefficient *= degreeStep === 2 ? -(x * x) / ((degree + 1) * (degree + 2)) : x / (degree + 1);
      degree += degreeStep;
    }
    return { sum, terms };
  }

  const byId = id => document.getElementById(id);
  const xInput = byId('x');
  const termInput = byId('terms');
  const zoomInput = byId('zoom');
  const varyButton = byId('vary');
  const buildButton = byId('build');
  const vectorToggle = byId('vectors');
  const exactToggle = byId('exact-reference');
  const vectorCanvas = byId('vector-plot');
  const graphCanvas = byId('function-plot');
  const details = byId('term-details');
  const functionButtons = [...document.querySelectorAll('[data-function]')];

  let kind = 'complex';
  let x = Math.PI / 2;
  let count = 12;
  let zoom = 1;
  let curves;
  let mode = '';
  let frame;
  let lastFrame;
  let buildElapsed = 0;
  let buildPaused = false;

  function plotContext(canvas) {
    const { width, height } = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    const pixelWidth = Math.round(width * ratio);
    const pixelHeight = Math.round(height * ratio);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.font = '12px system-ui';
    return { ctx, width, height };
  }

  function polyline(ctx, points, color, width = 1, dash = []) {
    ctx.beginPath();
    ctx.setLineDash(dash);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    points.forEach(([px, py], index) => {
      if (index === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function label(ctx, value, px, py, color, align = 'left') {
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(value, px, py);
  }

  function arrow(ctx, start, end, color) {
    const dx = end[0] - start[0];
    const dy = end[1] - start[1];
    const length = Math.hypot(dx, dy);
    if (length < 0.75) return;
    const head = Math.min(10, length * 0.5);
    const ux = dx / length;
    const uy = dy / length;
    polyline(ctx, [start, end], color, 2.4);
    ctx.beginPath();
    ctx.moveTo(...end);
    ctx.lineTo(end[0] - head * (ux - 0.45 * uy), end[1] - head * (uy + 0.45 * ux));
    ctx.lineTo(end[0] - head * (ux + 0.45 * uy), end[1] - head * (uy - 0.45 * ux));
    ctx.fillStyle = color;
    ctx.fill();
  }

  function marker(ctx, point, color, ring = false) {
    ctx.beginPath();
    ctx.arc(...point, ring ? 6 : 4, 0, 2 * Math.PI);
    if (ring) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    } else {
      ctx.fillStyle = color;
      ctx.fill();
    }
  }

  function gridValues(origin, scale, min, max, step, visit) {
    const first = Math.ceil((min - origin) / (scale * step));
    const last = Math.floor((max - origin) / (scale * step));
    for (let index = first; index <= last; index += 1) visit(index * step, origin + index * step * scale);
  }

  function clip(ctx, left, top, right, bottom) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, right - left, bottom - top);
    ctx.clip();
  }

  function drawTerm(ctx, start, end, index, color) {
    arrow(ctx, start, end, color);
    if (Math.hypot(end[0] - start[0], end[1] - start[1]) > 33) {
      label(ctx, `t${index}`, (start[0] + end[0]) / 2 + 4, (start[1] + end[1]) / 2 - 5, color);
    }
  }

  function drawComplexPlane(series, exact, colors) {
    const { ctx, width, height } = plotContext(vectorCanvas);
    const ox = width / 2;
    const oy = height / 2;
    const scale = (Math.min(width, height) / 9) * zoom;
    const point = ([re, im]) => [ox + re * scale, oy - im * scale];
    const step = scale < 22 ? 2 : scale > 75 ? 0.5 : 1;

    gridValues(ox, scale, 14, width - 14, step, (value, px) => {
      if (value === 0) return;
      polyline(ctx, [[px, 0], [px, height]], colors.line);
      label(ctx, value, px, oy + 16, colors.muted, 'center');
    });
    gridValues(oy, scale, 18, height - 14, step, (value, py) => {
      if (value === 0) return;
      polyline(ctx, [[0, py], [width, py]], colors.line);
      label(ctx, -value, ox + 6, py - 5, colors.muted);
    });
    polyline(ctx, [[0, oy], [width, oy]], colors.muted);
    polyline(ctx, [[ox, 0], [ox, height]], colors.muted);
    label(ctx, 'Re', width - 9, oy - 8, colors.ink, 'right');
    label(ctx, 'Im', ox + 25, 16, colors.ink);
    label(ctx, '0', ox + 6, oy + 16, colors.muted);

    polyline(ctx, curves.points.map(sample => point(sample.approximation)), colors.approximation, 2.6);
    if (exactToggle.checked) {
      polyline(ctx, curves.points.map(sample => point(sample.exact)), colors.ink, 1.3, [5, 4]);
    }
    if (vectorToggle.checked) {
      let previous = [ox, oy];
      series.terms.forEach((term, index) => {
        const end = point(term.sum);
        drawTerm(ctx, previous, end, index, index % 2 ? colors.secondary : colors.primary);
        previous = end;
      });
    }
    const end = point(series.sum);
    polyline(ctx, [[end[0], oy], end, [ox, end[1]]], colors.muted, 1, [3, 3]);
    arrow(ctx, [ox, oy], end, colors.approximation);
    marker(ctx, end, colors.approximation);
    if (exactToggle.checked) marker(ctx, point(exact), colors.ink, true);
  }

  function drawRealVectors(series, exact, colors) {
    const { ctx, width, height } = plotContext(vectorCanvas);
    const left = 16;
    const right = width - 16;
    const axisY = height - 25;
    const exponential = kind === 'exp';
    const scale = (right - left) / (exponential ? 6.5 : 9) * zoom;
    const ox = exponential ? left + (right - left) * 0.2 : width / 2;
    const axisX = value => ox + value * scale;
    const rowHeight = (axisY - 33) / maxTerms;
    const step = scale < 25 ? 2 : scale > 85 ? 0.5 : 1;

    gridValues(ox, scale, left, right, step, (value, px) => {
      if (value === 0) return;
      polyline(ctx, [[px, 12], [px, axisY]], colors.line);
      label(ctx, value, px, axisY + 16, colors.muted, 'center');
    });
    polyline(ctx, [[ox, 12], [ox, axisY]], colors.muted, 1, [3, 3]);
    polyline(ctx, [[left, axisY], [right, axisY]], colors.muted);
    label(ctx, '0', ox, axisY + 16, colors.muted, 'center');

    clip(ctx, left, 0, right, axisY + 8);
    if (vectorToggle.checked) {
      let previous = ox;
      series.terms.forEach((term, index) => {
        const end = axisX(term.sum[0]);
        const y = 23 + index * rowHeight;
        drawTerm(ctx, [previous, y], [end, y], index, term.value[0] < 0 ? colors.secondary : colors.primary);
        const nextY = index + 1 < count ? y + rowHeight : axisY;
        polyline(ctx, [[end, y], [end, nextY]], colors.muted, 1, [2, 3]);
        previous = end;
      });
    }
    const end = [axisX(series.sum[0]), axisY];
    arrow(ctx, [ox, axisY], end, colors.approximation);
    marker(ctx, end, colors.approximation);
    if (exactToggle.checked) marker(ctx, [axisX(exact[0]), axisY], colors.ink, true);
    ctx.restore();
  }

  function drawFunctionGraph(series, exact, colors) {
    const { ctx, width, height } = plotContext(graphCanvas);
    const left = 31;
    const right = width - 29;
    const top = 15;
    const bottom = height - 26;
    const exponential = kind === 'exp';
    const oy = exponential ? bottom - (bottom - top) * 0.12 : (top + bottom) / 2;
    const scale = ((bottom - top) / (exponential ? 5.5 : 6)) * zoom;
    const extent = functions[kind].extent;
    const graphX = value => left + (value / extent + 1) * (right - left) / 2;
    const graphY = value => oy - value * scale;
    const step = scale < 20 ? 2 : scale > 65 ? 0.5 : 1;

    gridValues(oy, scale, top, bottom, step, (value, py) => {
      polyline(ctx, [[left, py], [right, py]], value === 0 ? colors.muted : colors.line);
      label(ctx, -value, left - 5, py + 4, colors.muted, 'right');
    });
    functions[kind].labels.forEach((tick, index) => {
      const px = graphX((index - 2) * extent / 2);
      polyline(ctx, [[px, top], [px, bottom]], index === 2 ? colors.muted : colors.line);
      label(ctx, tick, px, bottom + 17, colors.muted, 'center');
    });
    label(ctx, 'x', width - 5, bottom + 17, colors.ink, 'right');

    clip(ctx, left - 7, top, right + 7, bottom);
    const selectedX = graphX(x);
    polyline(ctx, [[selectedX, top], [selectedX, bottom]], colors.muted, 1, [3, 3]);
    const components = kind === 'complex' ? [colors.approximation, colors.secondary] : [colors.approximation];
    components.forEach((color, component) => {
      const approximatePath = curves.points.map(sample => [graphX(sample.x), graphY(sample.approximation[component])]);
      polyline(ctx, approximatePath, color, 2.4);
      if (exactToggle.checked) {
        const exactPath = curves.points.map(sample => [graphX(sample.x), graphY(sample.exact[component])]);
        // Add a gap around each dash so the exact curve is visible where the curves coincide.
        polyline(ctx, exactPath, colors.scene, 4, [5, 5]);
        polyline(ctx, exactPath, color, 1.7, [5, 5]);
        marker(ctx, [selectedX, graphY(exact[component])], colors.ink, true);
      }
      marker(ctx, [selectedX, graphY(series.sum[component])], color);
    });
    ctx.restore();
  }

  function draw(series, exact) {
    if (curves?.kind !== kind || curves.count !== count) {
      const { extent, exact: exactAt } = functions[kind];
      const points = Array.from({ length: 241 }, (_, index) => {
        const sample = (index / 120 - 1) * extent;
        return { x: sample, exact: exactAt(sample), approximation: evaluateSeries(kind, sample, count).sum };
      });
      curves = { kind, count, points };
    }
    const style = getComputedStyle(document.documentElement);
    const colors = {
      ink: style.getPropertyValue('--ink'),
      muted: style.getPropertyValue('--muted'),
      line: style.getPropertyValue('--line'),
      scene: style.getPropertyValue('--scene'),
      primary: style.getPropertyValue('--velocity'),
      secondary: style.getPropertyValue('--gravity'),
      approximation: style.getPropertyValue('--accent')
    };
    if (kind === 'complex') drawComplexPlane(series, exact, colors);
    else drawRealVectors(series, exact, colors);
    drawFunctionGraph(series, exact, colors);
  }

  function format(value) {
    if (value === 0) return '0';
    if (Math.abs(value) < 0.0001) return value.toExponential(3);
    return Number(value.toFixed(6)).toString();
  }

  function formatValue([re, im]) {
    if (kind !== 'complex') return format(re);
    return `${format(re)} ${im < 0 ? '−' : '+'} ${format(Math.abs(im))}i`;
  }

  function render() {
    const series = evaluateSeries(kind, x, count);
    const exact = functions[kind].exact(x);
    draw(series, exact);

    xInput.value = x;
    termInput.value = count;
    zoomInput.value = zoom;
    byId('x-value').textContent = x.toFixed(3) + (kind === 'exp' ? '' : ' rad');
    byId('term-count').textContent = count;
    byId('zoom-value').textContent = `${zoom.toFixed(1)}×`;
    byId('approximation').textContent = formatValue(series.sum);
    byId('exact-value').textContent = formatValue(exact);
    byId('error').textContent = Math.hypot(series.sum[0] - exact[0], series.sum[1] - exact[1]).toExponential(3);
    byId('largest-term').textContent = format(Math.max(...series.terms.map(term => Math.hypot(...term.value))));

    if (details.open) {
      byId('term-rows').innerHTML = series.terms.map(({ degree, value, sum }, index) => {
        const term = kind === 'complex' && index % 2 ? `${format(value[1])}i` : format(value[0]);
        return `<tr><th scope="row">t<sub>${index}</sub></th><td>${degree}</td><td>${term}</td><td>${formatValue(sum)}</td></tr>`;
      }).join('');
    }
  }

  function updateLegend() {
    const complex = kind === 'complex';
    byId('first-term-key').textContent = complex ? 'Real terms' : 'Positive terms';
    byId('second-term-key').textContent = complex ? 'Imaginary terms' : 'Negative terms';
    byId('first-term-key').hidden = byId('second-term-key').hidden = !vectorToggle.checked;
    byId('vector-exact-key').textContent = complex ? 'Exact unit circle and value' : 'Exact value';
    byId('vector-exact-key').hidden = byId('graph-exact-key').hidden = !exactToggle.checked;
    byId('graph-first-key').textContent = complex ? 'Real part' : 'Taylor approximation';
    byId('graph-second-key').hidden = !complex;
  }

  function selectFunction(next) {
    kind = next;
    const { extent, formula, labels } = functions[kind];
    const complex = kind === 'complex';
    x = Math.max(-extent, Math.min(extent, x));
    xInput.min = -extent;
    xInput.max = extent;
    byId('series-formula').innerHTML = formula;
    byId('vectors-title').textContent = complex ? 'Complex plane' : 'Addition on the real axis';
    vectorCanvas.setAttribute('aria-label', complex
      ? 'Head-to-tail Taylor term vectors, the approximation, and the unit circle in the complex plane.'
      : 'Head-to-tail Taylor term vectors along the real axis, with successive terms on separate rows.');
    functionButtons.forEach(button => button.setAttribute('aria-pressed', button.dataset.function === kind));
    byId('presets').replaceChildren(...labels.map((text, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = text;
      button.addEventListener('click', () => {
        stop();
        x = (index - 2) * extent / 2;
        render();
      });
      return button;
    }));
    updateLegend();
    render();
  }

  function updatePlayback() {
    varyButton.textContent = mode === 'vary' ? 'Pause x' : 'Vary x';
    buildButton.textContent = mode === 'build' ? 'Pause build' : buildPaused ? 'Resume build' : 'Build series';
  }

  function stop(pauseBuild = false) {
    mode = '';
    buildPaused = pauseBuild;
    cancelAnimationFrame(frame);
    updatePlayback();
  }

  function tick(now) {
    const elapsed = lastFrame === undefined ? 0 : Math.min(now - lastFrame, 100);
    lastFrame = now;
    if (mode === 'vary') {
      const { extent } = functions[kind];
      x += elapsed * 0.00065;
      if (x > extent) x -= 2 * extent;
      render();
    } else {
      buildElapsed += elapsed;
      if (buildElapsed >= 650) {
        buildElapsed -= 650;
        count += 1;
        render();
        if (count === maxTerms) {
          stop();
          return;
        }
      }
    }
    frame = requestAnimationFrame(tick);
  }

  function start(next) {
    if (mode === next) {
      stop(next === 'build');
      return;
    }
    if (next === 'build' && !buildPaused) {
      count = 1;
      buildElapsed = 0;
      render();
    }
    stop();
    mode = next;
    lastFrame = undefined;
    updatePlayback();
    frame = requestAnimationFrame(tick);
  }

  functionButtons.forEach(button => button.addEventListener('click', () => {
    if (kind === button.dataset.function) return;
    stop();
    zoom = 1;
    selectFunction(button.dataset.function);
  }));
  xInput.addEventListener('input', () => {
    stop();
    x = Number(xInput.value);
    render();
  });
  termInput.addEventListener('input', () => {
    stop();
    count = Number(termInput.value);
    render();
  });
  zoomInput.addEventListener('input', () => {
    zoom = Number(zoomInput.value);
    render();
  });
  varyButton.addEventListener('click', () => start('vary'));
  buildButton.addEventListener('click', () => start('build'));
  byId('reset').addEventListener('click', () => {
    stop();
    x = Math.min(Math.PI / 2, functions[kind].extent);
    count = 12;
    zoom = 1;
    render();
  });
  [vectorToggle, exactToggle].forEach(input => input.addEventListener('change', () => {
    updateLegend();
    render();
  }));
  details.addEventListener('toggle', render);

  selectFunction(kind);
  const resize = new ResizeObserver(render);
  resize.observe(vectorCanvas);
  resize.observe(graphCanvas);
  new MutationObserver(render).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme']
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', render);
})();
