document.querySelectorAll("[data-gallery]").forEach((gallery) => {
  const track = gallery.querySelector(".gallery-track");
  const thumbnails = [...gallery.querySelectorAll("[data-gallery-index]")];
  const previous = gallery.querySelector("[data-gallery-prev]");
  const next = gallery.querySelector("[data-gallery-next]");
  const status = gallery.querySelector("[data-gallery-status]");
  const last = thumbnails.length - 1;
  let index = 0;

  function update(position) {
    index = position;
    previous.disabled = index === 0;
    next.disabled = index === last;
    status.textContent = `${index + 1} / ${thumbnails.length}`;
    thumbnails.forEach((thumbnail, i) => {
      if (i === index) {
        thumbnail.setAttribute("aria-current", "true");
      } else {
        thumbnail.removeAttribute("aria-current");
      }
    });
  }

  function show(position) {
    const target = Math.max(0, Math.min(position, last));
    track.scrollLeft = target * track.clientWidth;
    if (target !== index) update(target);
  }

  track.addEventListener("scroll", () => {
    const target = Math.round(track.scrollLeft / track.clientWidth);
    if (target >= 0 && target <= last && target !== index) update(target);
  }, { passive: true });

  track.addEventListener("keydown", (event) => {
    const targets = {
      ArrowLeft: index - 1,
      ArrowRight: index + 1,
      Home: 0,
      End: last,
    };
    if (!Object.hasOwn(targets, event.key)) return;
    event.preventDefault();
    show(targets[event.key]);
  });

  previous.addEventListener("click", () => show(index - 1));
  next.addEventListener("click", () => show(index + 1));
  thumbnails.forEach((thumbnail, i) => {
    thumbnail.addEventListener("click", (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      show(i);
    });
  });

  update(index);
  gallery.querySelector(".gallery-controls").hidden = false;
});
