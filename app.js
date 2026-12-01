(function () {
  const toggle = document.querySelector(".nav-toggle");
  const links = document.querySelector(".nav-links");
  if (toggle && links) {
    toggle.addEventListener("click", () => {
      const open = links.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    links.querySelectorAll("a").forEach((a) => {
      a.addEventListener("click", () => {
        links.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
        closeAllSubs();
      });
    });
  }

  function isMobileNav() {
    return window.matchMedia("(max-width: 1040px)").matches;
  }

  function closeAllSubs(except) {
    document.querySelectorAll(".nav-item.has-sub.open").forEach((el) => {
      if (el === except) return;
      el.classList.remove("open");
      const b = el.querySelector(".nav-sub-toggle");
      if (b) b.setAttribute("aria-expanded", "false");
    });
  }

  function setSubOpen(item, open) {
    item.classList.toggle("open", open);
    const b = item.querySelector(".nav-sub-toggle");
    if (b) b.setAttribute("aria-expanded", open ? "true" : "false");
  }

  document.querySelectorAll(".nav-item.has-sub").forEach((item) => {
    const btn = item.querySelector(".nav-sub-toggle");
    const menu = item.querySelector(".nav-sub");
    if (!btn || !menu) return;

    function items() {
      return Array.from(menu.querySelectorAll("a"));
    }

    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const willOpen = !item.classList.contains("open");
      closeAllSubs(item);
      setSubOpen(item, willOpen);
    });

    btn.addEventListener("keydown", (e) => {
      const list = items();
      if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        setSubOpen(item, true);
        if (list[0]) list[0].focus();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSubOpen(item, true);
        if (list.length) list[list.length - 1].focus();
      } else if (e.key === "Escape") {
        setSubOpen(item, false);
      }
    });

    menu.addEventListener("keydown", (e) => {
      const list = items();
      const i = list.indexOf(document.activeElement);
      if (e.key === "ArrowDown") {
        e.preventDefault();
        list[(i + 1) % list.length].focus();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        list[(i - 1 + list.length) % list.length].focus();
      } else if (e.key === "Home") {
        e.preventDefault();
        list[0].focus();
      } else if (e.key === "End") {
        e.preventDefault();
        list[list.length - 1].focus();
      } else if (e.key === "Escape") {
        e.preventDefault();
        setSubOpen(item, false);
        btn.focus();
      } else if (e.key === "Tab" && !e.shiftKey && i === list.length - 1) {
        setSubOpen(item, false);
      } else if (e.key === "Tab" && e.shiftKey && i <= 0) {
        setSubOpen(item, false);
      }
    });

    item.addEventListener("mouseenter", () => {
      if (isMobileNav()) return;
      closeAllSubs(item);
      setSubOpen(item, true);
    });
    item.addEventListener("mouseleave", () => {
      if (isMobileNav()) return;
      setSubOpen(item, false);
    });
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".nav-item.has-sub")) closeAllSubs();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeAllSubs();
  });
  window.addEventListener("resize", () => {
    if (!isMobileNav()) {
      const linksEl = document.querySelector(".nav-links");
      const toggleEl = document.querySelector(".nav-toggle");
      if (linksEl) linksEl.classList.remove("open");
      if (toggleEl) toggleEl.setAttribute("aria-expanded", "false");
    }
  });

  // Lightbox with gallery navigation
  const lb = document.getElementById("lightbox");
  const lbImg = lb && lb.querySelector("img");
  const lbClose = lb && lb.querySelector(".lightbox-close");
  if (!lb || !lbImg) return;

  // Build navigation buttons once
  const prevBtn = document.createElement("button");
  prevBtn.type = "button";
  prevBtn.className = "lightbox-nav lightbox-prev";
  prevBtn.setAttribute("aria-label", "Previous image");
  prevBtn.innerHTML = "&#10094;";
  const nextBtn = document.createElement("button");
  nextBtn.type = "button";
  nextBtn.className = "lightbox-nav lightbox-next";
  nextBtn.setAttribute("aria-label", "Next image");
  nextBtn.innerHTML = "&#10095;";
  lb.appendChild(prevBtn);
  lb.appendChild(nextBtn);

  const counter = document.createElement("div");
  counter.className = "lightbox-counter";
  lb.appendChild(counter);

  let group = [];
  let index = 0;

  function itemFor(el) {
    const src = el.getAttribute("href") || el.dataset.full || el.querySelector("img")?.src;
    const alt = el.querySelector("img")?.alt || "";
    return { src, alt };
  }

  function show(i) {
    if (!group.length) return;
    index = (i + group.length) % group.length;
    const it = group[index];
    lbImg.src = it.src;
    lbImg.alt = it.alt || "";
    const multi = group.length > 1;
    prevBtn.style.display = multi ? "" : "none";
    nextBtn.style.display = multi ? "" : "none";
    counter.style.display = multi ? "" : "none";
    if (multi) counter.textContent = (index + 1) + " / " + group.length;
  }

  function openFrom(el) {
    const container = el.closest(".gallery, .product-gallery, .story-aside");
    const scope = container || document;
    const anchors = Array.from(scope.querySelectorAll("[data-lightbox]"));
    group = anchors.map(itemFor).filter((it) => it.src);
    const clicked = itemFor(el);
    index = Math.max(0, group.findIndex((it) => it.src === clicked.src));
    show(index);
    lb.classList.add("open");
    lb.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  }

  function closeLb() {
    lb.classList.remove("open");
    lb.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }

  document.querySelectorAll("[data-lightbox]").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      openFrom(el);
    });
  });

  prevBtn.addEventListener("click", (e) => { e.stopPropagation(); show(index - 1); });
  nextBtn.addEventListener("click", (e) => { e.stopPropagation(); show(index + 1); });
  if (lbClose) lbClose.addEventListener("click", closeLb);
  lb.addEventListener("click", (e) => { if (e.target === lb) closeLb(); });
  document.addEventListener("keydown", (e) => {
    if (!lb.classList.contains("open")) return;
    if (e.key === "Escape") closeLb();
    else if (e.key === "ArrowLeft") show(index - 1);
    else if (e.key === "ArrowRight") show(index + 1);
  });
})();
