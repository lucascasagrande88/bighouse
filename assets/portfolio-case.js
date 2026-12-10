const casePage = document.querySelector('.project-case');
if (casePage) {
  const links = [...casePage.querySelectorAll('.casework-nav a[href^="#"]')];
  const sections = links.map(link => document.getElementById(link.hash.slice(1)));
  let scheduled = false;
  let current;

  function updateCaseNavigation() {
    const nav = casePage.querySelector('.casework-nav');
    const header = document.querySelector('.site-head');
    const stacked = matchMedia('(max-width: 900px)').matches;
    const edge = (header?.offsetHeight ?? 0) + (stacked ? nav.offsetHeight : 0) + 28;
    const selected = links[sections.findLastIndex(section => section.getBoundingClientRect().top <= edge)] ?? links[0];
    if (selected !== current) {
      current?.removeAttribute('aria-current');
      selected?.setAttribute('aria-current', 'location');
      current = selected;
    }
    scheduled = false;
  }

  function scheduleCaseNavigation() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(updateCaseNavigation);
  }

  addEventListener('scroll', scheduleCaseNavigation, {passive:true});
  addEventListener('resize', scheduleCaseNavigation);
  addEventListener('hashchange', scheduleCaseNavigation);
  addEventListener('load', scheduleCaseNavigation, {once:true});
  scheduleCaseNavigation();

  casePage.addEventListener('play', event => {
    if (!(event.target instanceof HTMLVideoElement)) return;
    casePage.querySelectorAll('video').forEach(video => {
      if (video !== event.target && !video.paused) video.pause();
    });
  }, true);
}
