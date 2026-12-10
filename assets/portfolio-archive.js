for (const reel of document.querySelectorAll('[data-brand-reel]')) {
  const track = reel.querySelector('.portfolio-brand-track');
  const controls = reel.querySelector('.portfolio-brand-controls');
  const previous = controls.querySelector('[data-brand-step="-1"]');
  const next = controls.querySelector('[data-brand-step="1"]');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  function updateControls() {
    previous.disabled = track.scrollLeft <= 2;
    next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 2;
  }
  for (const button of [previous, next]) {
    button.addEventListener('click', () => {
      track.scrollBy({left: Number(button.dataset.brandStep) * track.clientWidth * .82,
        behavior: reducedMotion.matches ? 'auto' : 'smooth'});
    });
  }
  for (const image of track.querySelectorAll('img')) {
    const fallback = () => {
      image.hidden = true;
      image.nextElementSibling.hidden = false;
    };
    image.addEventListener('error', fallback);
    if (image.complete && !image.naturalWidth) fallback();
  }
  controls.hidden = false;
  track.addEventListener('scroll', updateControls, {passive: true});
  new ResizeObserver(updateControls).observe(track);
  updateControls();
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
addEventListener('hashchange', showLinkedArchiveProject);
showLinkedArchiveProject();
