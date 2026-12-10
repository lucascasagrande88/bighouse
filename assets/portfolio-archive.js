for (const reel of document.querySelectorAll('[data-brand-reel]')) {
  const track = reel.querySelector('.portfolio-brand-track');
  const controls = reel.querySelector('.portfolio-brand-controls');
  const previous = controls.querySelector('[data-brand-step="-1"]');
  const next = controls.querySelector('[data-brand-step="1"]');
  const pause = controls.querySelector('[data-brand-motion]');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const originalRows = [...track.children];
  const copies = originalRows.map(item => {
    const copy = item.cloneNode(true);
    copy.setAttribute('aria-hidden', 'true');
    copy.querySelector('a').tabIndex = -1;
    return copy;
  });
  let frame = 0, lastTime = 0, length = 0, x = 0, applied = 0, speed = 0, manualUntil = 0;
  let visible = false, hovering = false, focused = false, pressed = false, paused = false;

  function readLayout() {
    length = copies[0]?.isConnected ? copies[0].offsetLeft - originalRows[0].offsetLeft : 0;
    syncButtons();
  }

  function syncButtons() {
    previous.disabled = track.scrollLeft <= 1;
    next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 2;
  }

  function resetLoop() {
    if (motion.matches) {
      copies.forEach(item => item.remove());
      track.removeAttribute('data-reel-loop');
    } else if (!copies[0].isConnected) {
      track.append(...copies);
      track.dataset.reelLoop = '';
    }
    pause.hidden = motion.matches;
    x = applied = track.scrollLeft;
    speed = 0;
    readLayout();
    schedule();
  }

  function schedule() {
    if (!frame && !motion.matches && visible && !document.hidden) {
      lastTime = 0;
      frame = requestAnimationFrame(tick);
    }
  }

  function tick(now) {
    frame = 0;
    if (motion.matches || !visible || document.hidden) { speed = 0; return; }
    const dt = lastTime ? Math.min(.05, (now - lastTime) / 1000) : 0;
    lastTime = now;
    const current = track.scrollLeft;
    if (Math.abs(current - applied) > 1) x = current;
    const manual = pressed || now < manualUntil;
    if (!manual && length > track.clientWidth) {
      const target = paused || hovering || focused ? 0 : 31;
      speed += (target - speed) * (1 - Math.exp(-(target ? 2.7 : 5.8) * dt));
      if (speed < .06 && target === 0) speed = 0;
      x += speed * dt;
      if (x >= length && (speed > 0 || (!focused && !hovering))) x %= length;
      track.scrollLeft = x;
    } else {
      speed = 0;
      x = current;
    }
    applied = track.scrollLeft;
    frame = requestAnimationFrame(tick);
  }

  function temporaryManual() { manualUntil = performance.now() + 800; }
  for (const button of [previous, next]) {
    button.addEventListener('click', () => {
      temporaryManual();
      track.scrollBy({left: Number(button.dataset.brandStep) * track.clientWidth * .72,
        behavior: motion.matches ? 'auto' : 'smooth'});
    });
  }
  pause.addEventListener('click', () => {
    paused = !paused;
    pause.setAttribute('aria-pressed', String(paused));
    pause.setAttribute('aria-label', paused ? pause.dataset.resume : pause.dataset.pause);
    pause.textContent = paused ? '▶' : 'Ⅱ';
  });
  reel.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') hovering = true; });
  reel.addEventListener('pointerleave', () => { hovering = false; });
  reel.addEventListener('focusin', () => { focused = true; });
  reel.addEventListener('focusout', event => { focused = reel.contains(event.relatedTarget); });
  track.addEventListener('pointerdown', () => { pressed = true; });
  window.addEventListener('pointerup', () => { if (pressed) temporaryManual(); pressed = false; });
  track.addEventListener('pointercancel', () => { pressed = false; temporaryManual(); });
  track.addEventListener('wheel', temporaryManual, {passive:true});
  track.addEventListener('scroll', syncButtons, {passive:true});
  document.addEventListener('visibilitychange', schedule);

  for (const image of [...track.querySelectorAll('img'), ...copies.flatMap(copy => [...copy.querySelectorAll('img')])]) {
    const fallback = () => {
      image.hidden = true;
      image.nextElementSibling.hidden = false;
    };
    image.addEventListener('error', fallback);
    if (image.complete && !image.naturalWidth) fallback();
  }
  controls.hidden = false;
  if ('ResizeObserver' in window) new ResizeObserver(readLayout).observe(track);
  else window.addEventListener('resize', readLayout);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; schedule(); }).observe(reel);
  } else {
    visible = true;
  }
  motion.addEventListener('change', resetLoop);
  resetLoop();
}

function showLinkedArchiveProject() {
  if (!/^#behance-\d+$/.test(location.hash)) return;
  const card = document.getElementById(location.hash.slice(1));
  if (!card || !card.matches('.portfolio-archive-card')) return;
  const group = card.closest('.portfolio-archive-more');
  if (group) group.open = true;
  card.open = true;
  requestAnimationFrame(() => card.scrollIntoView({block: 'start'}));
}
function showLinkedCaseArchive() {
  if (location.hash === '#material-behance') {
    const archive = document.querySelector('details.casework-archive');
    if (archive) archive.open = true;
  }
}
addEventListener('hashchange', showLinkedArchiveProject);
addEventListener('hashchange', showLinkedCaseArchive);
showLinkedArchiveProject();
showLinkedCaseArchive();
