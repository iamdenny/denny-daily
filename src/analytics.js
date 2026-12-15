import { getPreferences } from "./consent.js";
const TTL = 180 * 86400000;
export function analyticsChoice(raw, now = Date.now()) {
  try {
    const c = JSON.parse(raw);
    return ["granted", "denied"].includes(c?.choice) &&
      Number.isFinite(c.at) &&
      c.at <= now &&
      now - c.at < TTL
      ? c.choice
      : null;
  } catch {
    return null;
  }
}
export function safePage(raw) {
  const u = new URL(raw);
  return u.origin + u.pathname;
}
export function validMeasurement(id) {
  return /^G-[A-Z0-9]{6,15}$/.test(id || "");
}
const STREAK_BUCKETS = ["0", "1", "2-6", "7-29", "30+"];
export function quizPayload(event, choice, loaded, url, language, extra = {}) {
  if (choice !== "granted" || !loaded || !["start_quiz", "finish_quiz"].includes(event)) return null;
  const params = { tool: "daily", page_location: safePage(url), language };
  // Only aggregate numbers leave the browser: score count and streak bucket.
  if (event === "finish_quiz") {
    if (Number.isInteger(extra.score) && extra.score >= 0 && extra.score <= 5)
      params.score = extra.score;
    if (STREAK_BUCKETS.includes(extra.streak_bucket))
      params.streak_bucket = extra.streak_bucket;
  }
  return { event, params };
}
if (typeof document !== "undefined") {
  const config = JSON.parse(document.querySelector("#ad-config").textContent),
    id = location.hostname === config.siteDomain ? config.measurementId : null,
    saved = getPreferences();
  let loaded = false,
    choice = saved?.analytics === true ? "granted" : saved?.analytics === false ? "denied" : null;
  function send() {
    window.dataLayer ||= [];
    window.dataLayer.push(arguments);
  }
  window.dennyTrack = (event, extra) => {
    const payload = quizPayload(event, choice, loaded, location.href, document.documentElement.lang, extra);
    if (payload) send("event", payload.event, payload.params);
  };
  function apply() {
    if (!validMeasurement(id)) return;
    window["ga-disable-" + id] = choice !== "granted";
    if (choice !== "granted" || loaded) return;
    loaded = true;
    send("consent", "default", {
      analytics_storage: "denied",
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
    });
    send("consent", "update", { analytics_storage: "granted" });
    send("js", new Date());
    send("config", id, {
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      page_location: safePage(location.href),
      page_referrer: document.referrer ? safePage(document.referrer) : "",
      cookie_domain: location.hostname,
    });
    send("event", "page_view", {
      page_location: safePage(location.href),
      page_title: document.title,
      page_referrer: document.referrer ? safePage(document.referrer) : "",
      language: document.documentElement.lang,
    });
    const script = document.createElement("script");
    script.async = true;
    script.src = "https://www.googletagmanager.com/gtag/js?id=" + id;
    document.head.append(script);
  }
  window.addEventListener("denny-consent-changed", (event) => {
    const wasGranted = choice === "granted";
    choice = event.detail.analytics ? "granted" : "denied";
    apply();
    if (loaded && wasGranted && choice !== "granted")
      send("consent", "update", {
        analytics_storage: "denied",
        ad_storage: "denied",
        ad_user_data: "denied",
        ad_personalization: "denied",
      });
  });
  document.addEventListener("click", (e) => {
    if (choice !== "granted" || !loaded) return;
    if (e.target.closest("[data-discovery-link]")) send("event", "select_discovery", { page_location: safePage(location.href), language: document.documentElement.lang });
    const b = e.target.closest("button");
    if (!b) return;
    const actions = {
      print: "print_activity",
      download: "download_svg",
      share: "share_result",
      next: "quiz_next",
    };
    const event =
      actions[b.id] ||
      (b.dataset.mode
        ? "select_activity"
        : b.dataset.category
          ? "select_comparison"
          : null);
    if (event)
      send("event", event, {
        page_location: safePage(location.href),
        language: document.documentElement.lang,
      });
  });
  document.addEventListener("submit", (e) => {
    if (
      choice === "granted" &&
      loaded &&
      ["maker", "compare-form"].includes(e.target.id)
    )
      send("event", "tool_used", {
        tool: e.target.id,
        page_location: safePage(location.href),
        language: document.documentElement.lang,
      });
  });
  apply();
}
