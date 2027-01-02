import { packs } from "./packs.js";
import { t, locale, country, preset } from "./i18n.js";
import { challenge, emoji, editionDay, validAnswers, stats, streakBucket, shareText, msUntilNextEdition, flagSrc, expandedDailyCountries } from "./logic.js";
const practice = packs.find((p) => p.id === preset.pack);
// World practice (codes: null) uses the full 192-country pool right away;
// only the daily edition is date-gated, to keep past editions unchanged.
const practiceCodes = practice
  ? (practice.codes ?? expandedDailyCountries.map((c) => c[0]))
  : null;
const makeChallenge = (day) => challenge(day, practiceCodes, practice?.focusCode);
// SVG flag image (Windows shows flag emoji as letter codes, which would
// give away the answer). Alt text stays empty so it cannot spoil either;
// the emoji is only a fallback if the image itself fails to load.
function flagImage(code, className) {
  const img = document.createElement("img");
  img.src = flagSrc(code);
  img.alt = "";
  img.className = className;
  img.decoding = "async";
  img.addEventListener(
    "error",
    () => img.replaceWith(document.createTextNode(emoji(code))),
    { once: true },
  );
  return img;
}
const $ = (s) => document.querySelector(s),
  key = "denny-daily-v1";
let day = editionDay(),
  questions = makeChallenge(day),
  state = { history: {}, day, answers: [] },
  reveal = false;
try {
  const saved = practice ? null : JSON.parse(localStorage.getItem(key));
  if (saved && typeof saved === "object") {
    state.history =
      saved.history &&
      typeof saved.history === "object" &&
      !Array.isArray(saved.history)
        ? saved.history
        : {};
    if (saved.day === day)
      state.answers = validAnswers(saved.answers, questions);
  }
} catch {
  $("#storage-status").textContent = t(
    "Storage is unavailable. You can still play, but progress may not be saved.",
  );
}
function updateCountdown() {
  const el = $("#next-countdown");
  if (!el || practice) return;
  const ms = msUntilNextEdition();
  const hours = Math.floor(ms / 3600000);
  const minutes = Math.floor((ms % 3600000) / 60000);
  el.textContent = t("Next five flags in {hours}h {minutes}m (00:00 KST).", {
    hours,
    minutes,
  });
}
setInterval(updateCountdown, 60000);
function save() {
  if (practice) return;
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch {
    $("#storage-status").textContent = t(
      "Progress could not be saved in this browser.",
    );
  }
}
function syncDay() {
  if (practice) return true;
  const now = editionDay();
  if (now !== day) {
    day = now;
    questions = makeChallenge(day);
    state.day = day;
    state.answers = [];
    reveal = false;
    save();
    render();
    return false;
  }
  return true;
}
function render() {
  const n = state.answers.length,
    done = n === 5 && !reveal;
  $("#date").textContent = new Date(day + "T12:00:00Z").toLocaleDateString(
    locale,
    { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" },
  );
  $("#progress").style.width = (n / 5) * 100 + "%";
  $(".progress").setAttribute("aria-valuenow", String(n));
  $("#round").hidden = done;
  $("#result").hidden = !done;
  if (done) {
    const score = state.answers.filter(
      (a, i) => a === questions[i].country[0],
    ).length;
    state.history[day] = score;
    save();
    $("#result-title").textContent = t("{score} out of 5. {message}", {
      score,
      message:
        score === 5
          ? t("A perfect little journey!")
          : t("A world worth exploring."),
    });
    $("#result-description").textContent = t(
      "Here are the places you visited today.",
    );
    // Visible result card: exactly what sharing sends (pattern, score,
    // streak, no answers), so the share button's payoff is obvious.
    const streakNow = stats({ ...state.history, [day]: score }, day).streak;
    const cardEl = $("#share-card"); if (cardEl) cardEl.textContent = shareText({
      day,
      answers: state.answers,
      correct: questions.map((q) => q.country[0]),
      streakLabel:
        !practice && streakNow > 0
          ? t("🔥 {streak}-day streak", { streak: streakNow })
          : "",
      url: location.origin + location.pathname,
    });
    updateCountdown();
    $("#review").replaceChildren(
      ...questions.map((q, i) => {
        const p = document.createElement("p");
        p.append(
          `${state.answers[i] === q.country[0] ? "✓" : "○"} `,
          flagImage(q.country[0], "review-flag"),
          ` ${country(q.country[0], q.country[1])}`,
        );
        return p;
      }),
    );
  } else {
    const index = reveal ? n - 1 : n,
      q = questions[index];
    $("#question").textContent = t("Question {n} of 5", { n: index + 1 });
    $("#flag").replaceChildren(flagImage(q.country[0], "flag-img"));
    // Warm the next flag so it appears without a wait.
    if (index + 1 < questions.length)
      new Image().src = flagSrc(questions[index + 1].country[0]);
    $("#answers").replaceChildren(
      ...q.options.map((c) => {
        const b = document.createElement("button");
        b.textContent = country(c[0], c[1]);
        b.disabled = reveal;
        if (reveal && c[0] === q.country[0]) b.className = "correct";
        if (reveal && c[0] === state.answers[index] && c[0] !== q.country[0])
          b.className = "wrong";
        b.addEventListener("click", () => {
          if (!syncDay() || reveal) return;
          if (state.answers.length === 0) window.dennyTrack?.("start_quiz");
          state.answers.push(c[0]);
          reveal = true;
          save();
          render();
          $("#next").focus();
        });
        return b;
      }),
    );
    $("#answers").setAttribute("aria-busy", "false");
    $("#feedback").textContent = reveal
      ? (state.answers[index] === q.country[0]
          ? t("Correct! ")
          : t("Good to know: ")) +
        t("This is {country}.", {
          country: country(q.country[0], q.country[1]),
        })
      : "";
    $("#next").hidden = !reveal;
    $("#next").textContent = n === 5 ? t("See my result →") : t("Next flag →");
  }
  const s = stats(state.history, day);
  for (const id of ["streak", "played"]) $("#" + id).textContent = s[id];
  $("#best").textContent = s.best + "/5";
}
$("#next").addEventListener("click", () => {
  if (!syncDay() || !reveal) return;
  if (state.answers.length === 5) {
    const score = state.answers.filter((a, i) => a === questions[i].country[0]).length;
    const streak = stats({ ...state.history, [day]: score }, day).streak;
    window.dennyTrack?.("finish_quiz", { score, streak_bucket: streakBucket(streak) });
  }
  reveal = false;
  render();
  if (state.answers.length < 5) $("#answers button").focus();
  else $("#share").focus();
});
$("#share").addEventListener("click", async () => {
  const streak = stats(state.history, day).streak;
  const text = shareText({
    day,
    answers: state.answers,
    correct: questions.map((q) => q.country[0]),
    streakLabel:
      !practice && streak > 0
        ? t("🔥 {streak}-day streak", { streak })
        : "",
    url: location.origin + location.pathname,
  });
  const url = location.origin + location.pathname;
  if (navigator.share) {
    try {
      await navigator.share({ title: document.title, text, url });
      return;
    } catch (error) {
      if (error?.name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    $("#share-status").textContent = t("Score copied. Send it to a friend!");
  } catch {
    $("#share-status").textContent = text;
  }
});
$("#reset").addEventListener("click", () => {
  if (
    !confirm(t("Clear all daily scores and progress stored in this browser?"))
  )
    return;
  state = { history: {}, day: editionDay(), answers: [] };
  day = state.day;
  questions = makeChallenge(day);
  reveal = false;
  save();
  render();
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) syncDay();
});
render();

$("#practice-again")?.addEventListener("click", () => {
  questions = makeChallenge(
    day + ":" + crypto.getRandomValues(new Uint32Array(1))[0],
  );
  state.answers = [];
  reveal = false;
  render();
  $("#answers button").focus();
});
