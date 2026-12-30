(async () => {
  const script = document.currentScript;
  const dialog = script.previousElementSibling;
  const launch = dialog.previousElementSibling;
  const canvas = dialog.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  let headings = document.querySelectorAll('article > h1');
  if (!headings.length) headings = document.querySelectorAll('article > h2');
  if (!headings.length || !ctx || !dialog.showModal || !window.WebAssembly) return;

  const bytes = Uint8Array.from(atob(script.dataset.wasm), c => c.charCodeAt(0));
  const { instance } = await WebAssembly.instantiate(bytes);
  const model = instance.exports;
  model.__wasm_call_ctors?.();
  const [cancel, previous, next] = dialog.querySelectorAll('button');
  const nav = dialog.querySelector('nav');
  const counter = dialog.querySelector('output');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const size = 6;
  const number = i => String(i + 1).padStart(2, '0');
  let first, active, savedX, savedY, start, frame, spread, scale, cx, cy;

  function draw() {
    const count = nav.childElementCount;
    const top = model.sheet_y(0, 0, 0, 1);
    const bottom = model.sheet_y(1, 1, count - 1, 1);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    scale = Math.min(w * .84, h * .85 / (bottom - top));
    cx = w / 2;
    cy = (h - scale * (bottom + top)) / 2;
    const x = (u, v) => cx + scale * model.sheet_x(u, v);
    const y = (u, v, i) => cy + scale * model.sheet_y(u, v, i, spread);
    ctx.clearRect(0, 0, w, h);
    const red = '#ff4664', steel = '#adb5bf';
    for (let i = count - 1; i >= 0; i--) {
      const selected = first + i === active;
      ctx.beginPath();
      ctx.moveTo(cx, y(0, 0, i));
      ctx.lineTo(x(1, 0), y(1, 0, i));
      ctx.lineTo(cx, y(1, 1, i));
      ctx.lineTo(x(0, 1), y(0, 1, i));
      ctx.closePath();
      ctx.fillStyle = selected ? '#411c28' : '#171a1e';
      ctx.fill();
      ctx.strokeStyle = selected ? red : steel;
      ctx.lineWidth = selected ? 2 : 1;
      ctx.stroke();
      ctx.save();
      ctx.translate(x(.89, .78), y(.89, .78, i));
      ctx.rotate(-.46);
      const font = Math.max(12, scale * .055);
      ctx.font = `bold ${font}px monospace`;
      ctx.fillStyle = selected ? red : steel;
      const label = number(first + i);
      ctx.fillText(label, 0, 0);
      if (selected) {
        const half = ctx.measureText(label).width / 2;
        ctx.beginPath();
        ctx.ellipse(half, -font * .35, half + font * .35, font * .63, -.15, 0, 2 * Math.PI);
        ctx.stroke();
      }
      ctx.restore();
      for (const u of [.12, .88]) {
        const px = x(u, 1 - u), py = y(u, 1 - u, i);
        ctx.beginPath();
        ctx.ellipse(px, py, 5, 2.5, 0, 0, 2 * Math.PI);
        ctx.stroke();
      }
    }
    for (const u of [.12, .88]) {
      const px = x(u, 1 - u);
      ctx.strokeStyle = steel;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px, y(0, 0, 0));
      ctx.lineTo(px, y(1, 0, count - 1) + scale * .1);
      ctx.stroke();
      ctx.fillStyle = red;
      ctx.beginPath();
      ctx.arc(px, y(0, 0, 0), 3, 0, 2 * Math.PI);
      ctx.fill();
    }
  }

  function resize() {
    if (!dialog.open) return;
    canvas.width = Math.round(canvas.clientWidth * devicePixelRatio);
    canvas.height = Math.round(canvas.clientHeight * devicePixelRatio);
    ctx.scale(devicePixelRatio, devicePixelRatio);
    draw();
  }
  function animate() {
    spread = reduced.matches ? 1 : model.spring((performance.now() - start) / 1000);
    draw();
    if (spread < 1) frame = requestAnimationFrame(animate);
  }
  function finish(heading) {
    cancelAnimationFrame(frame);
    dialog.close();
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
      heading.scrollIntoView({ block: 'start', behavior: 'instant' });
    } else {
      launch.focus({ preventScroll: true });
      scrollTo(savedX, savedY);
    }
  }
  function highlight(i) {
    if (active === i) return;
    nav.querySelector('[aria-current]')?.removeAttribute('aria-current');
    active = i;
    nav.children[i - first].setAttribute('aria-current', 'true');
    draw();
  }
  function select(i) {
    if (i < 0 || i >= headings.length) return;
    const page = i - i % size;
    if (page !== first) {
      first = page;
      const end = Math.min(first + size, headings.length);
      previous.disabled = first === 0;
      next.disabled = end === headings.length;
      counter.value = `${first + 1}–${end} / ${headings.length}`;
      nav.replaceChildren();
      for (let j = first; j < end; j++) {
        const button = document.createElement('button');
        const label = document.createElement('span');
        label.textContent = number(j);
        button.append(label, headings[j].textContent.trim() || `Chapter ${j + 1}`);
        button.onclick = () => finish(headings[j]);
        button.onfocus = () => highlight(j);
        button.onpointermove = () => button.focus({ preventScroll: true });
        nav.append(button);
      }
      active = -1;
    }
    nav.children[i - first].focus();
  }
  function pick(event) {
    return model.pick((event.offsetX - cx) / scale, (event.offsetY - cy) / scale,
      nav.childElementCount, spread);
  }
  canvas.onpointermove = event => {
    const i = pick(event);
    canvas.style.cursor = i < 0 ? 'default' : 'pointer';
    if (i >= 0) nav.children[i].focus({ preventScroll: true });
  };
  canvas.onclick = event => {
    const i = pick(event);
    if (i >= 0) finish(headings[first + i]);
  };
  cancel.onclick = () => finish();
  dialog.oncancel = event => { event.preventDefault(); finish(); };
  previous.onclick = () => select(first - size);
  next.onclick = () => select(first + size);
  dialog.onkeydown = event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const target = { ArrowUp: active - 1, ArrowDown: active + 1,
      ArrowLeft: first - size, ArrowRight: first + size, Home: 0, End: headings.length - 1 };
    if (Object.hasOwn(target, event.key)) {
      event.preventDefault();
      select(target[event.key]);
    }
  };
  launch.onclick = () => {
    savedX = scrollX;
    savedY = scrollY;
    let i = 0, end = headings.length;
    while (i + 1 < end) {
      const mid = Math.floor((i + end) / 2);
      if (headings[mid].getBoundingClientRect().top <= innerHeight / 3) i = mid;
      else end = mid;
    }
    first = -1;
    spread = reduced.matches ? 1 : 0;
    dialog.showModal();
    select(i);
    resize();
    start = performance.now();
    animate();
  };
  new ResizeObserver(resize).observe(canvas);
  document.querySelector('main > header > svg').replaceWith(launch);
  launch.hidden = false;
})().catch(error => console.warn('Chapter overview unavailable', error));
