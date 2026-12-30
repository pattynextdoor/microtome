(async () => {
  const script = document.currentScript;
  const dialog = script.previousElementSibling;
  const launch = dialog.previousElementSibling;
  const canvas = dialog.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const header = document.querySelector('main > header');
  const article = document.querySelector('main > article');
  const stops = article.querySelectorAll(':scope > h1, :scope > h2');
  const chapters = article.querySelectorAll(':scope > h1');
  const headings = chapters.length ? chapters : stops;
  if (!window.WebAssembly) return;

  const bytes = Uint8Array.from(atob(script.dataset.wasm), c => c.charCodeAt(0));
  const { instance } = await WebAssembly.instantiate(bytes);
  const model = instance.exports;
  model.__wasm_call_ctors?.();
  const progress = document.createElement('progress');
  progress.setAttribute('aria-label', 'Reading progress');
  const readout = launch.querySelector('small');
  const [cancel, previous, next, memory] = dialog.querySelectorAll('button');
  const nav = dialog.querySelector('nav');
  const counter = dialog.querySelector('output');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const printing = matchMedia('print');
  const size = 6;
  const number = i => String(i + 1).padStart(2, '0');
  let first, active, savedX, savedY, start, frame, spread, scale, cx, cy;

  // Measure once per layout change. Both binary searches operate on cached WASM views.
  const count = stops.length;
  const ptr = model.blood_alloc((count + headings.length + 1) * 8, 16) >>> 0;
  if (!ptr) return;
  let tops, starts;
  function bindLayout() {
    tops = new Float64Array(model.memory.buffer, ptr, count);
    starts = new Float64Array(model.memory.buffer, ptr + count * 8, headings.length + 1);
  }
  bindLayout();
  for (let i = 0, j = 0; i < count; i++) {
    if (stops[i] === headings[j]) starts[j++] = i;
  }
  starts[headings.length] = count;
  let current, chapter, limit, queued, lastPercent, lastChapter;
  function update() {
    queued = false;
    const y = scrollY;
    // Scroll extents are integral CSS pixels, but scrollY can be fractional.
    const bottom = limit > 0 && y >= limit - .5;
    const value = model.fraction(bottom ? limit : y, 0, limit);
    const percent = Math.floor(value * 100);
    current = bottom ? count - 1 : model.locate(ptr, count, y + .5);
    chapter = model.locate(starts.byteOffset, headings.length, current);
    progress.value = value;
    if (percent !== lastPercent || chapter !== lastChapter) {
      lastPercent = percent;
      lastChapter = chapter;
      const location = chapter < 0 ? 'Intro' : `${number(chapter)}/${number(headings.length - 1)}`;
      if (headings.length) readout.textContent = `${percent}% · ${location}`;
      progress.setAttribute('aria-valuetext', chapter < 0 ? `${percent}%` :
        `${percent}%, chapter ${chapter + 1} of ${headings.length}`);
    }
  }
  function measure() {
    if (printing.matches) return;
    const offset = scrollY - parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop);
    for (let i = 0; i < count; i++) tops[i] = stops[i].getBoundingClientRect().top + offset;
    limit = Math.max(0, document.documentElement.scrollHeight - innerHeight);
    update();
  }

  function readingMemory() {
    const key = `microtome:v1:${location.pathname}`;
    const status = dialog.querySelector('.memory span');
    const resume = document.createElement('button');
    resume.className = 'resume';
    resume.textContent = 'Resume reading';
    resume.hidden = true;
    header.insertBefore(resume, header.querySelector('span'));
    let enabled = false, timer;
    function unavailable() {
      enabled = false;
      resume.hidden = memory.hidden = true;
      status.textContent = 'Reading memory unavailable in this browser';
    }
    function toggle(on) {
      enabled = on;
      status.textContent = on ? 'Remembering your place in this browser' : 'Save progress in this browser';
      memory.textContent = on ? 'Forget position' : 'Remember my place';
    }
    const startOf = i => i < 0 ? 0 : Math.max(0, tops[i]);
    const endOf = i => i + 1 < count ? tops[i + 1] : limit;
    function save() {
      clearTimeout(timer);
      timer = 0;
      if (!enabled) return;
      if (queued) update();
      const i = current;
      const offset = model.fraction(scrollY, startOf(i), endOf(i));
      try {
        localStorage.setItem(key, JSON.stringify({ i, id: stops[i]?.id, offset }));
        resume.hidden = true;
      } catch { unavailable(); }
    }
    memory.onclick = () => {
      if (!enabled) {
        toggle(true);
        save();
      } else {
        try { localStorage.removeItem(key); } catch { unavailable(); return; }
        toggle(false);
        resume.hidden = true;
        clearTimeout(timer);
      }
    };
    let raw;
    try { raw = localStorage.getItem(key); } catch { unavailable(); return; }
    if (raw) {
      let mark;
      try { mark = JSON.parse(raw); } catch { mark = null; }
      if (mark && Number.isInteger(mark.i) && mark.i >= -1 && mark.i < count &&
          stops[mark.i]?.id === mark.id && Number.isFinite(mark.offset) && mark.offset >= 0 && mark.offset <= 1) {
        toggle(true);
        resume.hidden = false;
        resume.onclick = () => {
          const { i, offset } = mark;
          const target = stops[i] || article;
          target.tabIndex = -1;
          target.focus({ preventScroll: true });
          scrollTo(0, startOf(i) + offset * (endOf(i) - startOf(i)));
          resume.hidden = true;
        };
      }
    }
    addEventListener('scroll', () => {
      if (!enabled || dialog.open || finder.open || printing.matches) return;
      clearTimeout(timer);
      timer = setTimeout(save, 350);
    }, { passive: true });
    addEventListener('pagehide', () => { if (timer) save(); });
    addEventListener('storage', event => {
      if ((event.key === key || event.key === null) && event.newValue === null) {
        clearTimeout(timer);
        toggle(false);
        resume.hidden = true;
      }
    });
  }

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
    nav.querySelector('.selected')?.classList.remove('selected');
    active = i;
    nav.children[i - first].classList.add('selected');
    draw();
  }
  function entry(i, index, prefix) {
    const button = document.createElement('button');
    const label = document.createElement('span');
    label.textContent = prefix;
    button.append(label, stops[index].textContent.trim() || `Heading ${prefix}`);
    if (index === current) button.setAttribute('aria-current', 'location');
    button.onclick = () => finish(stops[index]);
    button.onfocus = () => highlight(i);
    button.onpointermove = () => button.focus({ preventScroll: true });
    return button;
  }
  function chapterRow(i) {
    const row = document.createElement('div');
    const from = starts[i], end = starts[i + 1];
    row.append(entry(i, from, number(i)));
    if (end === from + 1) return row;
    const fold = document.createElement('button');
    fold.className = 'fold';
    fold.setAttribute('aria-label', `Sections in chapter ${i + 1}`);
    fold.onfocus = () => highlight(i);
    const list = document.createElement('div');
    list.className = 'sections';
    function expand(open) {
      fold.setAttribute('aria-expanded', String(open));
      fold.textContent = `${end - from - 1} ${open ? '−' : '+'}`;
      list.hidden = !open;
      if (open && !list.childElementCount) {
        for (let k = from + 1; k < end; k++) list.append(entry(i, k, `${number(i)}.${k - from}`));
      }
    }
    fold.onclick = () => expand(list.hidden);
    expand(current > from && current < end);
    row.append(fold, list);
    return row;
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
      for (let j = first; j < end; j++) nav.append(chapterRow(j));
      active = -1;
    }
    nav.children[i - first].firstElementChild.focus();
  }
  function pick(event) {
    return model.pick((event.offsetX - cx) / scale, (event.offsetY - cy) / scale,
      nav.childElementCount, spread);
  }
  canvas.onpointermove = event => {
    const i = pick(event);
    canvas.style.cursor = i < 0 ? 'default' : 'pointer';
    if (i >= 0) nav.children[i].firstElementChild.focus({ preventScroll: true });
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
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      const down = event.key === 'ArrowDown';
      const list = nav.children[active - first].querySelector('.sections:not([hidden])');
      if (list?.contains(event.target)) {
        const sibling = down ? event.target.nextElementSibling : event.target.previousElementSibling;
        if (sibling) return sibling.focus();
        if (!down) return select(active);
      } else if (list && down) return list.firstElementChild.focus();
      if (!down && active === 0) return;
      select(active + (down ? 1 : -1));
      if (!down) nav.children[active - first].querySelector('.sections:not([hidden])')?.lastElementChild.focus();
      return;
    }
    const target = { ArrowLeft: first - size, ArrowRight: first + size, Home: 0, End: headings.length - 1 };
    if (Object.hasOwn(target, event.key)) {
      event.preventDefault();
      select(target[event.key]);
    }
  };
  launch.onclick = () => {
    savedX = scrollX;
    savedY = scrollY;
    update();
    first = -1;
    spread = reduced.matches ? 1 : 0;
    dialog.showModal();
    select(Math.max(0, chapter));
    nav.querySelector('[aria-current]')?.focus();
    resize();
    start = performance.now();
    animate();
  };
  header.append(progress);
  const finder = document.querySelector('dialog.finder');
  if (finder.showModal) installSearch(finder, header, article, model, bindLayout);
  if (headings.length && ctx && dialog.showModal) {
    new ResizeObserver(resize).observe(canvas);
    header.querySelector('svg').replaceWith(launch);
    launch.hidden = false;
    readingMemory();
  }
  new ResizeObserver(measure).observe(article);
  addEventListener('resize', measure);
  addEventListener('scroll', () => {
    if (!queued && !dialog.open && !finder.open) {
      queued = true;
      requestAnimationFrame(update);
    }
  }, { passive: true });
  measure();
})().catch(error => console.warn('Chapter overview unavailable', error));
