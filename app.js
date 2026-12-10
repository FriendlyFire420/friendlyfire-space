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
    return window.matchMedia("(max-width: 1120px)").matches;
  }

  // Glass dropdown
  // - Opens on mouse hover (fine pointer, desktop layout) and stays open while the
  //   pointer is over the button or the menu; closes a short moment after it leaves.
  // - Click / tap on "Glass" toggles it. A tap on touch never triggers hover, so the
  //   first tap opens it.
  // - Clicking outside, Escape, or moving focus out of it closes it.
  const CLOSE_DELAY = 350;
  const subs = [];

  function closeAllSubs(except) {
    subs.forEach((s) => {
      if (s.item === except) return;
      s.close();
    });
  }

  function setSubOpen(item, open) {
    item.classList.toggle("open", open);
    const b = item.querySelector(".nav-sub-toggle");
    if (b) b.setAttribute("aria-expanded", open ? "true" : "false");
  }

  function hoverCapable() {
    return !isMobileNav() && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  }

  document.querySelectorAll(".nav-item.has-sub").forEach((item) => {
    const btn = item.querySelector(".nav-sub-toggle");
    const menu = item.querySelector(".nav-sub");
    if (!btn || !menu) return;

    const state = { item, pinned: false, timer: null, lastPointer: "" };

    function items() {
      return Array.from(menu.querySelectorAll("a"));
    }
    function isOpen() {
      return item.classList.contains("open");
    }
    function cancelClose() {
      if (state.timer) {
        clearTimeout(state.timer);
        state.timer = null;
      }
    }
    function open(pin) {
      cancelClose();
      closeAllSubs(item);
      setSubOpen(item, true);
      if (pin) state.pinned = true;
    }
    function close() {
      cancelClose();
      state.pinned = false;
      setSubOpen(item, false);
    }
    function scheduleClose() {
      cancelClose();
      state.timer = setTimeout(() => {
        state.timer = null;
        // Keep it open while the pointer or keyboard focus is still inside.
        if (state.pinned) return;
        if (item.matches(":hover")) return;
        if (item.contains(document.activeElement)) return;
        close();
      }, CLOSE_DELAY);
    }
    state.close = close;
    subs.push(state);

    btn.addEventListener("pointerdown", (e) => {
      state.lastPointer = e.pointerType || "mouse";
    });

    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const pt = e.pointerType || state.lastPointer || "";
      const touchLike = pt === "touch" || pt === "pen" || !hoverCapable();
      if (!isOpen()) {
        open(true);
      } else if (state.pinned || touchLike) {
        close();
      } else {
        // Opened by mouse hover: the click keeps it open (pinned) instead of closing it.
        state.pinned = true;
      }
      state.lastPointer = "";
    });

    btn.addEventListener("keydown", (e) => {
      const list = items();
      if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        open(true);
        if (list[0]) list[0].focus();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        open(true);
        if (list.length) list[list.length - 1].focus();
      } else if (e.key === "Escape") {
        close();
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
        close();
        btn.focus();
      } else if (e.key === "Tab" && !e.shiftKey && i === list.length - 1) {
        close();
      } else if (e.key === "Tab" && e.shiftKey && i <= 0) {
        close();
      }
    });

    // Hover: mouse only, desktop layout only.
    item.addEventListener("pointerenter", (e) => {
      if (e.pointerType && e.pointerType !== "mouse") return;
      if (!hoverCapable()) return;
      cancelClose();
      if (!isOpen()) open(false);
    });
    item.addEventListener("pointerleave", (e) => {
      if (e.pointerType && e.pointerType !== "mouse") return;
      if (!hoverCapable()) return;
      if (state.pinned) return;
      scheduleClose();
    });

    // Keyboard focus leaving the whole dropdown closes it.
    item.addEventListener("focusout", (e) => {
      if (e.relatedTarget && item.contains(e.relatedTarget)) return;
      // Defer so a click on a menu link lands before the menu is hidden.
      setTimeout(() => {
        if (item.contains(document.activeElement)) return;
        if (hoverCapable() && item.matches(":hover")) return;
        close();
      }, 0);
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
