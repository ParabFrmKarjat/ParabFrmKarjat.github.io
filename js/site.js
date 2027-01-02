// Parab Farms: copyright year, phone menu, sticky call bar and photo viewer. No libraries.
// The page still works without this file: links, buttons, FAQ and photos are plain HTML.
(() => {
  "use strict";

  // Copyright year
  const year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();

  // Phone menu
  const menuButton = document.querySelector(".menu-button");
  const nav = document.getElementById("site-nav");
  const menuIsOpen = () => menuButton.getAttribute("aria-expanded") === "true";
  const setMenu = (open) => {
    menuButton.setAttribute("aria-expanded", String(open));
    nav.classList.toggle("is-open", open);
  };

  menuButton.addEventListener("click", () => setMenu(!menuIsOpen()));
  nav.addEventListener("click", (event) => {
    if (event.target.closest("a")) setMenu(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && menuIsOpen()) {
      setMenu(false);
      menuButton.focus();
    }
  });
  document.addEventListener("click", (event) => {
    if (menuIsOpen() && !event.target.closest(".header")) setMenu(false);
  });

  // Sticky call bar: hidden only while the call button in the hero is visible
  const callBar = document.querySelector(".call-bar");
  new IntersectionObserver(([entry]) => {
    callBar.classList.toggle("is-hidden", entry.isIntersecting);
  }).observe(document.querySelector(".hero .button-call"));

  // Photo viewer: every <a data-caption="…"> on the page opens in it, in page order
  const links = [...document.querySelectorAll("a[data-caption]")];
  const viewer = document.getElementById("viewer");
  if (!viewer.showModal) return; // very old browser: the links open the photo file instead

  const track = viewer.querySelector(".viewer-track");
  const count = viewer.querySelector(".viewer-count");
  const previous = viewer.querySelector(".viewer-prev");
  const next = viewer.querySelector(".viewer-next");
  const glide = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
  let current = 0;
  let target = -1; // the photo an arrow is gliding to, or -1

  const images = links.map((link) => {
    const figure = document.createElement("figure");
    const image = document.createElement("img");
    const caption = document.createElement("figcaption");
    image.alt = link.querySelector("img").alt;
    caption.textContent = link.dataset.caption;
    figure.append(image, caption);
    track.append(figure);
    return image;
  });

  // Load the photo on screen and its two neighbours, not the whole set
  const select = (index) => {
    current = Math.max(0, Math.min(index, links.length - 1));
    for (const i of [current, current + 1, current - 1]) {
      if (images[i] && !images[i].src) images[i].src = links[i].href;
    }
    count.textContent = `${current + 1} of ${links.length}`;
    previous.disabled = current === 0;
    next.disabled = current === links.length - 1;
  };

  const goTo = (index, behavior) => {
    select(index);
    target = behavior === "smooth" ? current : -1;
    track.scrollTo({ left: current * track.clientWidth, behavior });
  };

  links.forEach((link, index) => {
    link.addEventListener("click", (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return; // let people open a new tab
      event.preventDefault();
      viewer.showModal();
      goTo(index, "instant");
    });
  });

  track.addEventListener(
    "scroll",
    () => {
      const index = Math.round(track.scrollLeft / track.clientWidth);
      if (index === target) target = -1;
      if (target === -1 && index !== current) select(index);
    },
    { passive: true },
  );
  track.addEventListener("pointerdown", () => {
    target = -1; // a finger takes over from the arrows
  });
  window.addEventListener("resize", () => {
    if (viewer.open) goTo(current, "instant");
  });

  const step = (by) => goTo(current + by, glide);
  previous.addEventListener("click", () => step(-1));
  next.addEventListener("click", () => step(1));
  viewer.querySelector(".viewer-close").addEventListener("click", () => viewer.close());
  viewer.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft") step(-1);
    else if (event.key === "ArrowRight") step(1);
    else return;
    event.preventDefault();
  });
  // Tapping beside the photo closes the viewer
  track.addEventListener("click", (event) => {
    if (event.target.tagName === "FIGURE") viewer.close();
  });
})();
