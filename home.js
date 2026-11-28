// Carolina Sedan — 2026 homepage script.
// Keeps the existing /api/reservation and /api/track contracts from script.js.

const RATES = {
  chapel: { label: "Chapel Hill", rdu: 75, local: 45, hourly: 95 },
  carrboro: { label: "Carrboro", rdu: 90, local: 45, hourly: 95 },
  durham: { label: "Durham", rdu: 80, local: 50, hourly: 100 },
  raleigh: { label: "Raleigh", rdu: 70, local: 55, hourly: 105 },
};
const RIDE_TYPE_FOR_TRIP = {
  rdu: "RDU airport transfer",
  local: "Local point-to-point",
  hourly: "Hourly service",
};
const MAX_PASSENGERS = 14;
const reservationEmail = "booking@carolinasedan.com";
const reservationSms = "+19199240568";

const state = { trip: "rdu", area: "chapel", pax: 2, late: false };

function trackEvent(name, details = {}) {
  const payload = { event: name, page: window.location.pathname, ...details };
  if (typeof window.gtag === "function") window.gtag("event", name, details);
  if (window.zaraz?.track) window.zaraz.track(name, details);
  const body = JSON.stringify(payload);
  if (navigator.sendBeacon) {
    navigator.sendBeacon("/api/track", new Blob([body], { type: "application/json" }));
    return;
  }
  fetch("/api/track", { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true }).catch(() => {});
}

// ---------- Estimate ----------
function estimatePrice() {
  const base = RATES[state.area][state.trip];
  return base + (state.pax > 3 ? 15 : 0) + (state.late ? 20 : 0);
}

function estimateSummary() {
  const area = RATES[state.area].label;
  const people = `${state.pax} ${state.pax === 1 ? "passenger" : "passengers"}`;
  if (state.trip === "rdu") return `${area} ↔ RDU · ${people}`;
  if (state.trip === "local") return `Local ride from ${area} · ${people}`;
  return `Hourly service from ${area} · ${people}`;
}

function renderEstimate() {
  document.querySelectorAll(".pills[data-group]").forEach((group) => {
    const key = group.dataset.group;
    group.querySelectorAll(".pill").forEach((pill) => {
      pill.setAttribute("aria-pressed", String(pill.dataset.value === state[key]));
    });
  });
  const lateToggle = document.querySelector("#late-toggle");
  lateToggle?.setAttribute("aria-pressed", String(state.late));
  const pax = document.querySelector("#pax");
  if (pax) pax.textContent = String(state.pax);
  const summary = document.querySelector("#estimate-summary");
  if (summary) summary.textContent = estimateSummary();
  const output = document.querySelector("#estimate-output");
  if (output) {
    output.textContent = `$${estimatePrice()}`;
    const unit = document.createElement("span");
    unit.className = "estimate-unit";
    unit.textContent = state.trip === "hourly" ? " /hr" : " estimated";
    output.appendChild(unit);
  }
}

document.querySelectorAll(".pills[data-group]").forEach((group) => {
  group.addEventListener("click", (event) => {
    const pill = event.target.closest(".pill");
    if (!pill) return;
    state[group.dataset.group] = pill.dataset.value;
    renderEstimate();
  });
});
document.querySelectorAll(".step-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.pax = Math.min(MAX_PASSENGERS, Math.max(1, state.pax + Number(btn.dataset.step)));
    renderEstimate();
  });
});
document.querySelector("#late-toggle")?.addEventListener("click", () => {
  state.late = !state.late;
  renderEstimate();
});

// Carry the estimate into the reservation form.
document.querySelector("#estimate-to-book")?.addEventListener("click", () => {
  const form = document.querySelector("#reservation-form");
  if (!form) return;
  const rideType = form.elements.namedItem("ride-type");
  if (rideType) rideType.value = RIDE_TYPE_FOR_TRIP[state.trip];
  const passengers = form.elements.namedItem("passengers");
  if (passengers) passengers.value = String(state.pax);
  const carry = document.querySelector("#estimate-carry");
  if (carry) {
    carry.hidden = false;
    carry.textContent = "";
    const strong = document.createElement("strong");
    strong.textContent = `Your estimate: $${estimatePrice()}${state.trip === "hourly" ? "/hr" : ""}`;
    carry.append(strong, ` · ${estimateSummary()}${state.late ? " · early/late pickup" : ""}`);
  }
  trackEvent("estimate_to_booking_click", {
    estimate: String(estimatePrice()),
    pickup: RATES[state.area].label,
    rideType: RIDE_TYPE_FOR_TRIP[state.trip],
  });
  window.setTimeout(() => form.elements.namedItem("name")?.focus({ preventScroll: true }), 450);
});

renderEstimate();

// ---------- Mobile menu ----------
const menuToggle = document.querySelector(".menu-toggle");
const nav = document.querySelector("#site-nav");
menuToggle?.addEventListener("click", () => {
  const open = nav.classList.toggle("open");
  menuToggle.setAttribute("aria-expanded", String(open));
  menuToggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
});
nav?.addEventListener("click", (event) => {
  if (event.target.closest("a") && nav.classList.contains("open")) {
    nav.classList.remove("open");
    menuToggle?.setAttribute("aria-expanded", "false");
    menuToggle?.setAttribute("aria-label", "Open menu");
  }
});

// ---------- Tracking hooks ----------
document.querySelectorAll('a[href="#book"]').forEach((link) => {
  link.addEventListener("click", () => {
    trackEvent("booking_cta_click", { label: link.textContent.trim(), href: "#book" });
  });
});
document.querySelectorAll('a[href^="tel:"]').forEach((link) => {
  link.addEventListener("click", () => {
    trackEvent("phone_click", { label: link.textContent.trim(), href: link.getAttribute("href") || "" });
  });
});

// ---------- Reservation form ----------
const reservationForm = document.querySelector("#reservation-form");

function getFormValue(formData, key) {
  return String(formData.get(key) || "").trim();
}

function formatPickupTime(value) {
  if (!value) return "Not provided";
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function buildReservationMessage(formData) {
  return [
    "New Carolina Sedan reservation request",
    "",
    `Name: ${getFormValue(formData, "name")}`,
    `Phone: ${getFormValue(formData, "phone")}`,
    `Email: ${getFormValue(formData, "email") || "Not provided"}`,
    `Ride type: ${getFormValue(formData, "ride-type")}`,
    `Pickup date/time: ${formatPickupTime(getFormValue(formData, "pickup-time"))}`,
    `Pickup: ${getFormValue(formData, "pickup-address")}`,
    `Destination: ${getFormValue(formData, "destination-address")}`,
    `Passengers: ${getFormValue(formData, "passengers")}`,
    `Luggage: ${getFormValue(formData, "luggage") || "Not provided"}`,
    `Flight: ${getFormValue(formData, "flight-number") || "Not provided"}`,
    `Lead source: ${getFormValue(formData, "lead-source") || "Not provided"}`,
    `Campaign: ${getFormValue(formData, "campaign") || "Direct / not tagged"}`,
    "",
    "Notes:",
    getFormValue(formData, "details") || "None",
  ].join("\n");
}

function link(href, text) {
  const a = document.createElement("a");
  a.href = href;
  a.textContent = text;
  return a;
}

function showReservationSuccess(result, form) {
  const status = document.querySelector("#reservation-status");
  const summary = document.querySelector("#reservation-summary");
  const reservationId = result.reservationId || result.id;
  const statusUrl = result.statusUrl || (reservationId ? `/reservation?id=${encodeURIComponent(reservationId)}` : "");

  if (status) {
    status.textContent = reservationId
      ? `Thank you. Reservation request ${reservationId} was sent to Carolina Sedan. We will follow up to confirm final price and driver availability.`
      : "Thank you. Your request was sent to Carolina Sedan. We will follow up to confirm your ride.";
  }
  if (summary && reservationId) {
    summary.hidden = false;
    summary.textContent = "";
    const title = document.createElement("strong");
    title.textContent = "Reservation request received";
    const id = document.createElement("span");
    id.textContent = reservationId;
    summary.append(title, id);
    if (statusUrl) summary.append(link(statusUrl, "View reservation status"));
  }
  trackEvent("reservation_submit_success", { reservationId, rideType: getFormValue(new FormData(form), "ride-type") });
  form.reset();
  const startedAt = form.elements.namedItem("form-started-at");
  if (startedAt) startedAt.value = String(Date.now());
  document.querySelector("#estimate-carry")?.setAttribute("hidden", "");

  if (statusUrl && result.storageConnected) {
    const destination = new URL(statusUrl, window.location.origin);
    if (destination.origin === window.location.origin) {
      destination.searchParams.set("submitted", "1");
      window.location.assign(`${destination.pathname}${destination.search}`);
    }
  }
}

if (reservationForm) {
  const campaign = new URLSearchParams(window.location.search).get("campaign");
  const campaignField = reservationForm.elements.namedItem("campaign");
  if (campaign && campaignField) campaignField.value = campaign.slice(0, 100);
  const startedAtField = reservationForm.elements.namedItem("form-started-at");
  if (startedAtField && !startedAtField.value) startedAtField.value = String(Date.now());

  reservationForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const estimateNote = document.querySelector("#estimate-carry");
    if (estimateNote && !estimateNote.hidden) {
      const details = getFormValue(formData, "details");
      formData.set("details", [details, `Website estimate: ${estimateNote.textContent}`].filter(Boolean).join("\n"));
    }
    const message = buildReservationMessage(formData);
    const emailUrl = `mailto:${reservationEmail}?subject=${encodeURIComponent("New Carolina Sedan reservation request")}&body=${encodeURIComponent(message)}`;
    const smsUrl = `sms:${reservationSms}?&body=${encodeURIComponent(message)}`;
    const submit = form.querySelector('button[type="submit"]');
    const status = document.querySelector("#reservation-status");
    const summary = document.querySelector("#reservation-summary");

    if (submit) submit.disabled = true;
    if (status) status.textContent = "Sending your reservation request...";
    if (summary) {
      summary.hidden = true;
      summary.textContent = "";
    }
    trackEvent("reservation_submit_attempt", {
      rideType: getFormValue(formData, "ride-type"),
      leadSource: getFormValue(formData, "lead-source"),
      campaign: getFormValue(formData, "campaign"),
    });

    fetch("/api/reservation", { method: "POST", body: formData })
      .then(async (response) => {
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
          const serverDetails = [result.error, result.email?.error, result.email?.reason, result.sms?.error, result.sms?.reason]
            .filter(Boolean)
            .join(" ");
          throw new Error(serverDetails || "Unable to send reservation request.");
        }
        showReservationSuccess(result, form);
      })
      .catch((error) => {
        trackEvent("reservation_submit_error", { message: error.message, rideType: getFormValue(formData, "ride-type") });
        if (status) {
          status.textContent = `We couldn't send your request online (${error.message}). Please `;
          status.append(
            link(emailUrl, "email it to booking@carolinasedan.com"),
            ", ",
            link(smsUrl, "text it to 919-924-0568"),
            ", or call ",
            link("tel:+19199240568", "919-924-0568"),
            "."
          );
        }
        console.warn("Reservation submission failed", error);
      })
      .finally(() => {
        if (submit) submit.disabled = false;
      });
  });
}
