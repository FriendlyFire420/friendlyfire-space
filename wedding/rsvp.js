(function () {
  var form = document.getElementById("rsvp-form");
  if (!form) return;
  var status = document.getElementById("rsvp-status");
  var thanks = document.getElementById("rsvp-thanks");
  var thanksMsg = document.getElementById("rsvp-thanks-msg");
  var mailNote = document.getElementById("rsvp-mail-note");
  var mailBackup = document.getElementById("rsvp-mail-backup");
  var mailLink = document.getElementById("rsvp-mail-link");
  var campBox = document.getElementById("camp-type");
  var fallbackEmail = form.getAttribute("data-fallback-email") || "burnthings@friendlyfire.space";
  var loadedAt = Date.now();
  var sending = false;

  var DAY_LABELS = {
    "2027-06-24": "Thu, June 24, 2027",
    "2027-06-25": "Fri, June 25, 2027",
    "2027-06-26": "Sat, June 26, 2027",
    "2027-06-27": "Sun, June 27, 2027"
  };
  var CAMP_TYPE_LABELS = {
    tent: "Tent",
    rv: "RV",
    van: "Van/bus/car camping"
  };

  function setStatus(msg, isError) {
    status.textContent = msg || "";
    status.className = "form-status" + (isError ? " is-error" : "");
  }

  form.querySelectorAll('input[name="camping"]').forEach(function (r) {
    r.addEventListener("change", function () {
      var yes = form.querySelector('input[name="camping"]:checked');
      campBox.hidden = !(yes && yes.value === "yes");
      if (campBox.hidden) {
        form.querySelectorAll('input[name="camp_type"]').forEach(function (c) { c.checked = false; });
      }
    });
  });

  function val(name) {
    var el = form.elements[name];
    return el && el.value ? el.value.trim() : "";
  }

  function mailtoHref(payload) {
    var days = payload.days.length
      ? payload.days.map(function (d) { return DAY_LABELS[d] || d; }).join(", ")
      : "(not specified)";
    var lines = [
      "Name: " + payload.name,
      "Email: " + payload.email,
      "Phone: " + (payload.phone || "(none)"),
      "Send updates: " + (payload.updates_opt_in ? "yes" : "no"),
      "Coming: " + payload.coming,
      "Party size: " + payload.party_size,
      "Days: " + days,
      "Camping: " + (payload.camping || "(not specified)"),
      "Camping type: " + (payload.camp_type ? (CAMP_TYPE_LABELS[payload.camp_type] || payload.camp_type) : "(not specified)"),
      "Fire walk: " + (payload.fire_walk ? "yes" : "no"),
      "Dietary needs: " + (payload.dietary || "(none)")
    ];
    return "mailto:" + fallbackEmail
      + "?subject=" + encodeURIComponent("Wedding RSVP - " + payload.name)
      + "&body=" + encodeURIComponent(lines.join("\n"));
  }

  function showThanks() {
    if (thanksMsg) thanksMsg.hidden = false;
    if (mailNote) mailNote.hidden = true;
    if (mailBackup) mailBackup.hidden = true;
    form.hidden = true;
    thanks.hidden = false;
    thanks.focus();
  }

  function openMailtoFallback(payload) {
    var href = mailtoHref(payload);
    if (mailLink) mailLink.href = href;
    if (thanksMsg) thanksMsg.hidden = true;
    if (mailNote) mailNote.hidden = false;
    if (mailBackup) mailBackup.hidden = false;
    form.hidden = true;
    thanks.hidden = false;
    thanks.focus();
    // Open the guest's mail app. Prefer a real <a> click so the built href
    // stays visible on the backup link if the window is blocked.
    if (mailLink) {
      mailLink.click();
    } else {
      window.location.href = href;
    }
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (sending) return;
    setStatus("");

    var name = val("name");
    var email = val("email");
    var coming = form.querySelector('input[name="coming"]:checked');
    if (!name) { setStatus("Please add your name.", true); form.elements.name.focus(); return; }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setStatus("Please add a valid email so we can send you updates.", true); form.elements.email.focus(); return;
    }
    if (!coming) { setStatus("Please tell us if you're coming (yes, maybe or no).", true); return; }

    // Honeypot: real people leave this empty. Pretend success for bots, send nothing.
    if (val("website")) { showThanks(); return; }

    var camping = form.querySelector('input[name="camping"]:checked');
    var campType = form.querySelector('input[name="camp_type"]:checked');
    var party = parseInt(val("party_size"), 10);
    if (!(party >= 1)) party = 1;
    if (party > 12) party = 12;

    var payload = {
      name: name,
      email: email,
      phone: val("phone"),
      updates_opt_in: form.elements.updates_opt_in.checked,
      coming: coming.value,
      party_size: party,
      days: Array.prototype.map.call(form.querySelectorAll('input[name="days"]:checked'), function (c) { return c.value; }),
      camping: camping ? camping.value : "",
      camp_type: campType && camping && camping.value === "yes" ? campType.value : "",
      dietary: val("dietary"),
      fire_walk: !!(form.elements.fire_walk && form.elements.fire_walk.checked),
      added_via: "public-rsvp",
      elapsed_ms: Date.now() - loadedAt,
      website: ""
    };

    var endpoint = (form.getAttribute("data-endpoint") || "").trim();
    if (!endpoint) {
      openMailtoFallback(payload);
      return;
    }

    sending = true;
    var btn = form.querySelector(".rsvp-submit");
    btn.disabled = true;
    setStatus("Sending...", false);

    fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      credentials: "omit"
    }).then(function (res) {
      if (!res.ok) throw new Error("bad status " + res.status);
      sending = false;
      btn.disabled = false;
      setStatus("");
      showThanks();
    }).catch(function () {
      sending = false;
      btn.disabled = false;
      setStatus("");
      openMailtoFallback(payload);
    });
  });
})();
