import { flagExpansion } from "./flag-expansion.js";
export const countries = [
  ["JP", "Japan"],
  ["KR", "South Korea"],
  ["US", "United States"],
  ["CA", "Canada"],
  ["BR", "Brazil"],
  ["AR", "Argentina"],
  ["MX", "Mexico"],
  ["GB", "United Kingdom"],
  ["FR", "France"],
  ["DE", "Germany"],
  ["IT", "Italy"],
  ["ES", "Spain"],
  ["PT", "Portugal"],
  ["SE", "Sweden"],
  ["NO", "Norway"],
  ["FI", "Finland"],
  ["DK", "Denmark"],
  ["CH", "Switzerland"],
  ["GR", "Greece"],
  ["TR", "Türkiye"],
  ["AU", "Australia"],
  ["NZ", "New Zealand"],
  ["IN", "India"],
  ["CN", "China"],
  ["TH", "Thailand"],
  ["VN", "Vietnam"],
  ["ID", "Indonesia"],
  ["PH", "Philippines"],
  ["SG", "Singapore"],
  ["MY", "Malaysia"],
  ["ZA", "South Africa"],
  ["KE", "Kenya"],
  ["NG", "Nigeria"],
  ["EG", "Egypt"],
  ["MA", "Morocco"],
  ["CL", "Chile"],
  ["CO", "Colombia"],
  ["PE", "Peru"],
  ["UA", "Ukraine"],
  ["PL", "Poland"],
];
export const additionalPracticeCodes = ["AT", "BE", "NL", "IE", "IS", "CZ", "SK", "HU", "RO", "BG", "HR", "SI", "RS", "BA", "ME", "AL", "MK", "EE", "LV", "LT", "LU", "MT", "CY", "GE", "AM", "AZ", "KZ", "UZ", "NP", "BD", "PK", "LK", "BT", "MV", "KH", "LA", "MM", "BN", "TL", "AF", "IR", "IQ", "JO", "LB", "OM", "QA", "AE", "SA", "TN", "DZ"];
const englishRegions = new Intl.DisplayNames(["en"], { type: "region" });
const intermediateCountries = [["MN", "Mongolia"], ["TW", "Taiwan"], ...additionalPracticeCodes.map(code => [code, englishRegions.of(code)])];
const expansionCountries = flagExpansion.map(({code}) => [code, englishRegions.of(code)]);
export const practiceCountries = [...countries, ...intermediateCountries, ...expansionCountries];
// Daily pool v2: from 2027-01-01 the daily challenge draws from the full
// 192-country practice pool in familiarity tiers (40 familiar, 52
// intermediate, 100 less familiar) instead of only the original 40.
// Editions before that date keep the exact original pool and seed
// algorithm, so past questions reproduce unchanged; saved answers and
// streaks only store edition dates and scores, so they are unaffected.
export const dailyPoolV2From = "2027-01-01";
export const dailyTiers = [countries, intermediateCountries, expansionCountries];
export const expandedDailyCountries = practiceCountries;
export function emoji(code) {
  return [...code]
    .map((c) => String.fromCodePoint(c.charCodeAt(0) + 127397))
    .join("");
}
// Vendored SVG flags (src/flags, flag-icons, MIT). Windows does not render
// regional-indicator flag emoji and shows two-letter country codes
// instead, which would hide the flag and give away the quiz answer, so
// the quiz and catalog use these images on every platform.
export function flagSrc(code) {
  return `/flags/${code.toLowerCase()}.svg`;
}
export function utcDay(date = new Date()) {
  return date.toISOString().slice(0, 10);
}
// Daily edition boundary: midnight Korea time (UTC+9, no DST), so the
// edition label is the KST calendar date and everyone worldwide still
// gets the same five flags for a given label.
export function editionDay(date = new Date()) {
  return utcDay(new Date(date.getTime() + 9 * 3600000));
}
// Milliseconds until the next edition (midnight KST), for the result-screen
// countdown that gives finishers a concrete reason to come back tomorrow.
export function msUntilNextEdition(date = new Date()) {
  const kst = new Date(date.getTime() + 9 * 3600000);
  const next = Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate() + 1);
  return next - kst.getTime();
}
export function streakBucket(streak) {
  if (!Number.isInteger(streak) || streak <= 0) return "0";
  if (streak === 1) return "1";
  if (streak <= 6) return "2-6";
  if (streak <= 29) return "7-29";
  return "30+";
}
// Wordle-style share text: pattern + score + streak only, never answers.
export function shareText({ day, answers, correct, streakLabel, url }) {
  const score = answers.filter((a, i) => a === correct[i]).length;
  const pattern = answers.map((a, i) => (a === correct[i] ? "🟩" : "🟥")).join("");
  const lines = [`Denny Daily · ${day}`, `${pattern} ${score}/${correct.length}`];
  if (streakLabel) lines.push(streakLabel);
  lines.push(url);
  return lines.join("\n");
}
function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
function shuffle(a, r) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function expandedChallenge(day) {
  let seed = 0;
  for (const c of day) seed = (Math.imul(seed, 31) + c.charCodeAt(0)) >>> 0;
  const r = random(seed);
  const weekday = new Date(day + "T00:00:00Z").getUTCDay();
  // Weekdays mix 2 familiar + 2 intermediate + 1 less familiar flag;
  // weekends swap one familiar flag for a second less familiar one.
  const counts = weekday === 0 || weekday === 6 ? [1, 2, 2] : [2, 2, 1];
  const picked = dailyTiers.flatMap((tier, i) =>
    shuffle(tier, r)
      .slice(0, counts[i])
      .map((country) => ({ country, tier })),
  );
  // Shuffle the order so difficulty is not predictable from position.
  const selected = shuffle(picked, r);
  const answerCodes = new Set(selected.map(({ country }) => country[0]));
  return selected.map(({ country, tier }) => ({
    country,
    // Distractors come from the same familiarity tier and never repeat
    // another question's answer.
    options: shuffle(
      [
        country,
        ...shuffle(
          tier.filter(
            (c) => c[0] !== country[0] && !answerCodes.has(c[0]),
          ),
          r,
        ).slice(0, 3),
      ],
      r,
    ),
  }));
}
export function challenge(day, codes = null, focusCode = null) {
  // Only the daily edition (no practice codes, plain edition date) moves
  // to the expanded pool, and only from dailyPoolV2From onward. Practice
  // rounds and earlier editions use the original algorithm below as-is.
  if (
    !codes &&
    !focusCode &&
    /^\d{4}-\d{2}-\d{2}$/.test(day) &&
    day >= dailyPoolV2From
  )
    return expandedChallenge(day);
  const pool = codes
    ? practiceCountries.filter((c) => codes.includes(c[0]))
    : countries;
  if (pool.length < 5) throw Error("At least five countries are required");
  let seed = 0;
  for (const c of day) seed = (Math.imul(seed, 31) + c.charCodeAt(0)) >>> 0;
  const r = random(seed);
  const ordered = shuffle(pool, r);
  const selected = focusCode ? [pool.find(c => c[0] === focusCode), ...ordered.filter(c => c[0] !== focusCode).slice(0,4)] : ordered.slice(0,5);
  if (selected.some(c => !c)) throw Error("Unknown focus flag");
  return selected
    .map((country) => ({
      country,
      options: shuffle(
        [
          country,
          ...shuffle(
            pool.filter((c) => c[0] !== country[0]),
            r,
          ).slice(0, 3),
        ],
        r,
      ),
    }));
}
export function validAnswers(answers, questions) {
  if (!Array.isArray(answers) || answers.length > 5) return [];
  if (
    answers.some((code, i) => !questions[i].options.some((o) => o[0] === code))
  )
    return [];
  return answers;
}
export function stats(history, today) {
  const dates = Object.keys(history)
    .filter(
      (d) =>
        /^\d{4}-\d{2}-\d{2}$/.test(d) &&
        d <= today &&
        Number.isInteger(history[d]) &&
        history[d] >= 0 &&
        history[d] <= 5,
    )
    .sort();
  const completed = new Set(dates);
  let cursor = new Date(today + "T00:00:00Z");
  if (!completed.has(today)) cursor.setUTCDate(cursor.getUTCDate() - 1);
  let streak = 0;
  while (completed.has(utcDay(cursor))) {
    streak++;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return {
    streak,
    played: dates.length,
    best: Math.max(0, ...dates.map((d) => history[d])),
  };
}
