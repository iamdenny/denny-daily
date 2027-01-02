import { test } from "node:test";
import assert from "node:assert/strict";
import {
  challenge,
  stats,
  validAnswers,
  utcDay,
  dailyPoolV2From,
  dailyTiers,
  expandedDailyCountries,
  flagSrc,
} from "../src/logic.js";
test("daily challenge is deterministic, unique, with one correct choice", () => {
  for (let d = 1; d <= 28; d++) {
    const day = `2026-10-${String(d).padStart(2, "0")}`,
      q = challenge(day);
    assert.deepEqual(q, challenge(day));
    assert.equal(new Set(q.map((x) => x.country[0])).size, 5);
    q.forEach((x) => {
      assert.equal(new Set(x.options.map((o) => o[0])).size, 4);
      assert.equal(x.options.filter((o) => o[0] === x.country[0]).length, 1);
    });
  }
  assert.notDeepEqual(challenge("2026-10-01"), challenge("2026-10-02"));
});
test("streak allows today incomplete but stops at a missed day", () => {
  assert.deepEqual(stats({ "2026-10-20": 3, "2026-10-21": 5 }, "2026-10-22"), {
    streak: 2,
    played: 2,
    best: 5,
  });
  assert.equal(stats({ "2026-10-19": 4 }, "2026-10-22").streak, 0);
  assert.equal(
    stats({ "2026-10-22": 0, "2026-10-21": 1 }, "2026-10-22").streak,
    2,
  );
});
test("UTC boundary and malformed saved answers", () => {
  assert.equal(utcDay(new Date("2026-10-22T00:30:00+09:00")), "2026-10-21");
  assert.deepEqual(validAnswers(["XX"], challenge("2026-10-22")), []);
  assert.deepEqual(validAnswers({}, challenge("2026-10-22")), []);
});
test("edition boundary is midnight Korea time", async () => {
  const { editionDay, streakBucket, shareText, msUntilNextEdition } = await import("../src/logic.js");
  assert.equal(editionDay(new Date("2026-10-22T14:59:59Z")), "2026-10-22");
  assert.equal(editionDay(new Date("2026-10-22T15:00:00Z")), "2026-10-23");
  assert.equal(editionDay(new Date("2026-10-22T00:30:00+09:00")), "2026-10-22");
  assert.equal(msUntilNextEdition(new Date("2026-10-22T14:00:00Z")), 3600000);
  assert.equal(msUntilNextEdition(new Date("2026-10-22T15:00:00Z")), 86400000);
  assert.deepEqual([0,1,2,6,7,29,30,100].map(streakBucket),
    ["0","1","2-6","2-6","7-29","7-29","30+","30+"]);
  const text = shareText({ day: "2026-10-22", answers: ["JP","KR","US","CA","BR"],
    correct: ["JP","US","US","CA","AR"], streakLabel: "🔥 3-day streak",
    url: "https://daily.iamdenny.com/ko/" });
  assert.equal(text, "Denny Daily · 2026-10-22\n🟩🟥🟩🟩🟥 3/5\n🔥 3-day streak\nhttps://daily.iamdenny.com/ko/");
  assert(!/Japan|Korea|United|Canada|Argentina/.test(text));
});
test("editions before the pool expansion reproduce exactly as before", () => {
  // Golden values captured from the original 40-country algorithm.
  const golden = {
    "2026-10-22": [["NG",["PH","TR","NG","NO"]],["GB",["JP","PE","EG","GB"]],["GR",["GR","FI","NG","PE"]],["CH",["PH","CH","US","FR"]],["CN",["ID","CN","BR","CL"]]],
    "2026-12-15": [["BR",["BR","CH","FI","KE"]],["SG",["SG","ES","EG","UA"]],["GB",["ID","GB","KE","ZA"]],["KE",["IT","DE","KE","AU"]],["KR",["AU","IN","KR","MX"]]],
    "2026-12-31": [["US",["DK","CO","EG","US"]],["IN",["IN","EG","VN","MY"]],["MX",["CL","SE","MX","AU"]],["CA",["CH","DE","CA","AU"]],["PL",["ID","MX","PL","EG"]]],
  };
  for (const [day, expected] of Object.entries(golden))
    assert.deepEqual(
      challenge(day).map((q) => [q.country[0], q.options.map((o) => o[0])]),
      expected,
      day,
    );
});
test("expanded daily pool has 192 countries in three familiarity tiers", () => {
  assert.equal(dailyPoolV2From, "2027-01-01");
  assert.deepEqual(dailyTiers.map((tier) => tier.length), [40, 52, 100]);
  assert.ok(expandedDailyCountries.length >= 120);
  assert.equal(
    new Set(expandedDailyCountries.map((c) => c[0])).size,
    expandedDailyCountries.length,
  );
  const tierOf = (code) =>
    dailyTiers.findIndex((tier) => tier.some((c) => c[0] === code));
  // 2027-01-01 is a Friday, 01-02/03 the weekend, 01-04 a Monday.
  const composition = {
    "2027-01-01": [2, 2, 1],
    "2027-01-02": [1, 2, 2],
    "2027-01-03": [1, 2, 2],
    "2027-01-04": [2, 2, 1],
  };
  for (const [day, counts] of Object.entries(composition)) {
    const questions = challenge(day);
    assert.deepEqual(questions, challenge(day), day);
    assert.equal(new Set(questions.map((q) => q.country[0])).size, 5);
    const actual = [0, 0, 0];
    for (const q of questions) {
      actual[tierOf(q.country[0])]++;
      assert.equal(new Set(q.options.map((o) => o[0])).size, 4);
      assert.equal(q.options.filter((o) => o[0] === q.country[0]).length, 1);
      // Distractors share the answer's tier and are not other answers.
      for (const option of q.options)
        assert.equal(tierOf(option[0]), tierOf(q.country[0]));
      for (const other of questions)
        if (other !== q)
          assert(!q.options.some((o) => o[0] === other.country[0]));
    }
    assert.deepEqual(actual, counts, day);
  }
  // Every expanded-pool country can appear during 2027.
  const seen = new Set();
  const cursor = new Date("2027-01-01T00:00:00Z");
  for (let i = 0; i < 365; i++) {
    for (const q of challenge(utcDay(cursor))) seen.add(q.country[0]);
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  assert.ok(seen.size >= 120, `2027 coverage ${seen.size}`);
  assert.equal(flagSrc("KR"), "/flags/kr.svg");
});
