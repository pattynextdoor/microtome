const installSearch = (dialog, header, article, model, bindLayout) => {
  const launch = dialog.previousElementSibling;
  const input = dialog.querySelector('input');
  const results = dialog.querySelector('ol');
  const status = dialog.querySelector('output');
  const [cancel, previous, next] = dialog.querySelectorAll('button');
  const pageSize = 6;
  const runs = [], pages = [];
  let corpus, length = 0, scratch = 0, capacity = 0, hits, selected, savedX, savedY;

  function allocate(bytes) {
    const before = model.memory.buffer;
    const ptr = model.blood_alloc(bytes, 16) >>> 0;
    // A growing WASM heap detaches the reader's cached heading views.
    if (before !== model.memory.buffer) bindLayout();
    return ptr;
  }

  // Index rendered text only, on first use. Zero separates blocks but not inline formatting.
  function index() {
    const walker = document.createTreeWalker(article, NodeFilter.SHOW_TEXT);
    let block, chapter, section;
    for (let node; (node = walker.nextNode());) {
      const owner = node.parentElement.closest('h1,h2,h3,h4,h5,h6,p,pre,li,td,th,blockquote');
      if (!owner || !node.length) continue;
      if (block?.owner !== owner) {
        if (owner.parentElement === article) {
          if (owner.tagName === 'H1') { chapter = owner; section = null; }
          if (owner.tagName === 'H2') section = owner;
        }
        block = { owner, chapter, section, start: ++length };
      }
      runs.push({ node, block, start: length });
      length += node.length;
      block.end = length;
    }
    corpus = allocate(Math.max(2, length * 2));
    if (!corpus) return;
    const text = new Uint16Array(model.memory.buffer, corpus, length);
    for (const { node, block, start } of runs) {
      if (start === block.start) text[start - 1] = 0;
      const value = node.data;
      for (let i = 0; i < value.length; i++) text[start + i] = value.charCodeAt(i);
    }
    model.fold(corpus, length);
  }

  function runAt(pos) {
    let lo = 0, hi = runs.length;
    while (lo + 1 < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (runs[mid].start <= pos) lo = mid;
      else hi = mid;
    }
    return runs[lo];
  }
  function range(from, end) {
    const a = runAt(from), b = runAt(end - 1);
    const result = document.createRange();
    result.setStart(a.node, from - a.start);
    result.setEnd(b.node, end - b.start);
    return result;
  }
  function jump(at) {
    const match = range(at, at + input.value.length);
    const { owner } = runAt(at).block;
    dialog.close();
    owner.tabIndex = -1;
    owner.focus({ preventScroll: true });
    if (CSS.highlights) CSS.highlights.set('tome-match', new Highlight(match));
    else {
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(match);
    }
    const rect = match.getBoundingClientRect();
    const scroller = owner.closest('pre,table');
    if (scroller) {
      const box = scroller.getBoundingClientRect();
      if (rect.left < box.left || rect.right > box.right) scroller.scrollLeft += rect.left - box.left - 16;
    }
    scrollBy(0, rect.top - innerHeight / 3);
  }
  function option(at, i, text) {
    const { start, end, chapter, section, owner } = runAt(at).block;
    const stop = at + input.value.length;
    let left = Math.max(start, at - 45), right = Math.min(end, stop + 65);
    // Excerpt edges must not slice through a UTF-16 surrogate pair.
    if (left > start && (text[left] & 0xfc00) === 0xdc00) left--;
    if (right < end && (text[right] & 0xfc00) === 0xdc00) right++;
    const item = document.createElement('li');
    item.id = `tome:match:${i}`;
    item.setAttribute('role', 'option');
    const context = document.createElement('small');
    context.textContent = [chapter, section].filter(Boolean).map(h => h.textContent.trim()).join(' / ') || 'Document';
    if (owner.tagName === 'PRE') context.textContent += ' / Code';
    const mark = document.createElement('mark');
    mark.textContent = range(at, stop).toString();
    item.append(context);
    if (left < at) item.append((left > start ? '…' : '') + range(left, at).toString());
    item.append(mark);
    if (right > stop) item.append(range(stop, right).toString() + (right < end ? '…' : ''));
    item.onclick = () => jump(at);
    return item;
  }
  function select(i) {
    if (i < 0 || i >= results.childElementCount) return;
    selected = i;
    const item = results.children[i];
    results.querySelector('[aria-selected=true]')?.setAttribute('aria-selected', 'false');
    item.setAttribute('aria-selected', 'true');
    input.setAttribute('aria-activedescendant', item.id);
    item.scrollIntoView({ block: 'nearest' });
  }
  function showPage(last = false) {
    const size = input.value.length;
    const query = scratch + (pageSize + 1) * 4;
    const links = query + capacity * 2;
    const count = model.search(corpus, length, query, size, pages.at(-1), links, size, scratch, pageSize + 1);
    hits = new Uint32Array(model.memory.buffer, scratch, count);
    results.replaceChildren();
    const visible = Math.min(count, pageSize);
    const text = new Uint16Array(model.memory.buffer, corpus, length);
    for (let i = 0; i < visible; i++) results.append(option(hits[i], i, text));
    previous.disabled = pages.length === 1;
    next.disabled = count <= pageSize;
    previous.hidden = next.hidden = previous.disabled && next.disabled;
    const offset = (pages.length - 1) * pageSize;
    status.value = !count ? 'No matches' : !previous.hidden ? `Matches ${offset + 1}–${offset + visible}` :
      count === 1 ? '1 match' : `${count} matches`;
    input.setAttribute('aria-expanded', String(count > 0));
    input.removeAttribute('aria-activedescendant');
    select(last ? visible - 1 : 0);
  }
  function message(text) {
    results.replaceChildren();
    input.removeAttribute('aria-activedescendant');
    input.setAttribute('aria-expanded', 'false');
    previous.hidden = next.hidden = true;
    status.value = text;
  }
  function search() {
    const value = input.value;
    if (!value.trim()) return message('Search headings, text and code');
    if (corpus === undefined) index();
    if (value.length > length || value.includes('\\0')) return message('No matches');
    const bytes = n => (pageSize + 1) * 4 + n * 6;
    if (value.length > capacity) {
      if (scratch) model.blood_free(scratch, bytes(capacity));
      capacity = Math.max(64, 2 * value.length);
      scratch = allocate(bytes(capacity));
    }
    if (!scratch || !corpus) return message('Not enough memory to search this document');
    const ptr = scratch + (pageSize + 1) * 4;
    const query = new Uint16Array(model.memory.buffer, ptr, value.length);
    for (let i = 0; i < value.length; i++) query[i] = value.charCodeAt(i);
    model.fold(ptr, value.length);
    pages.length = 0;
    pages.push(0);
    showPage();
  }
  function turn(forward) {
    if (forward) pages.push(hits[pageSize]);
    else pages.pop();
    input.focus({ preventScroll: true });
    showPage(!forward);
  }
  function close() {
    dialog.close();
    scrollTo(savedX, savedY);
  }
  function open() {
    if (!dialog.open) {
      savedX = scrollX;
      savedY = scrollY;
      dialog.showModal();
      if (!input.value) search();
    }
    input.select();
  }
  previous.onclick = () => turn(false);
  next.onclick = () => turn(true);
  cancel.onclick = close;
  dialog.oncancel = event => { event.preventDefault(); close(); };
  input.oninput = search;
  input.onkeydown = event => {
    if (event.isComposing) return;
    if (event.key === 'Escape') { event.preventDefault(); close(); return; }
    if (!results.childElementCount) return;
    if (event.key === 'Enter') { event.preventDefault(); jump(hits[selected]); return; }
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    const down = event.key === 'ArrowDown';
    if (down && selected === pageSize - 1 && !next.disabled) turn(true);
    else if (!down && selected === 0 && !previous.disabled) turn(false);
    else select(selected + (down ? 1 : -1));
  };
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      if (document.querySelector('.sheets[open]')) return;
      event.preventDefault();
      open();
    } else if (event.key === 'Escape' && !dialog.open) CSS.highlights?.delete('tome-match');
  });
  launch.onclick = open;
  header.insertBefore(launch, header.querySelector('span'));
  launch.hidden = false;
};
