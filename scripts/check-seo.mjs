import { readFile, stat } from "node:fs/promises";
import assert from "node:assert/strict";
const site = JSON.parse(await readFile("site.json")),
  xml = await readFile("dist/sitemap.xml", "utf8"),
  urls = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
const seen = new Set();
for (const url of urls) {
  const path = new URL(url).pathname,
    html = await readFile("dist" + path + "index.html", "utf8");
  assert(html.includes(`<link rel="canonical" href="${url}">`), url);
  const title = html.match(/<title>(.*?)<\/title>/)?.[1];
  assert(title && !seen.has(title), "unique title: " + url);
  seen.add(title);
  assert(html.match(/<meta name="description" content="[^"]{20,}"/));
  assert.equal((html.match(/<h1[ >]/g) || []).length, 1);
  assert(!html.includes('content="noindex"'));
  for (const match of html.matchAll(
    /<script type="application\/ld\+json">(.*?)<\/script>/g,
  )) {
    const data = JSON.parse(match[1]);
    assert.equal(data["@context"], "https://schema.org");
    assert(data["@graph"].some((x) => x["@type"] === "WebPage"));
  }
  for (const match of html.matchAll(
    /(?:href|src)="(\/[^"?#]*)(?:[?#][^"]*)?"/g,
  )) {
    const target = match[1];
    await stat("dist" + target + (target.endsWith("/") ? "index.html" : ""));
  }
}
assert(
  (await readFile("dist/ads.txt", "utf8")).includes("pub-3539037484563455"),
);
assert((await readFile("dist/llms.txt", "utf8")).includes(site.domain));
assert((await stat("dist/social.png")).size > 1000);
console.log(
  `SEO audit passed: ${urls.length} pages, JSON-LD, links, social image, ads.txt and llms.txt`,
);

// Reciprocal locale links must reference real canonical pages with matching language.
for (const url of urls) {
  const html = await readFile(
    "dist" + new URL(url).pathname + "index.html",
    "utf8",
  );
  const lang = html.match(/<html lang="([^"]+)"/)[1];
  const alternates = [
    ...html.matchAll(
      /<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g,
    ),
  ];
  assert(alternates.some((x) => x[1] === lang && x[2] === url));
  for (const [, other, target] of alternates) {
    assert(urls.includes(target), target);
    const translated = await readFile(
      "dist" + new URL(target).pathname + "index.html",
      "utf8",
    );
    if (other !== "x-default") {
      assert(translated.includes(`<html lang="${other}">`));
      assert(translated.includes(`hreflang="${lang}" href="${url}"`));
    }
  }
  assert(!html.includes("aria-label=t("));
}
console.log("Reciprocal hreflang and localized canonical audit passed");

const { activities } = JSON.parse(await readFile("dist/activity-manifest.json", "utf8"));
assert(activities.length === 300, "50 unique activities, excluding translations");
assert.equal(new Set(activities).size, activities.length);

// A focus pack's first question is always its focus flag, so the page
// title and meta/OG descriptions (the search snippet) must not name that
// country or its code in any language. The learning section below the
// quiz may still name it for review.
const { focusPacks } = await import("../src/packs.js");
for (const pack of focusPacks)
  for (const lang of ["en", "ko", "ja", "es"]) {
    const path = (lang === "en" ? "/" : `/${lang}/`) + `practice/${pack.id}/`;
    const html = await readFile("dist" + path + "index.html", "utf8");
    const snippet = [
      html.match(/<title>(.*?)<\/title>/)?.[1],
      html.match(/<meta name="description" content="([^"]*)"/)?.[1],
      html.match(/<meta property="og:title" content="([^"]*)"/)?.[1],
      html.match(/<meta property="og:description" content="([^"]*)"/)?.[1],
    ].join(" ");
    const name = new Intl.DisplayNames([lang], { type: "region" }).of(pack.focusCode);
    assert(!snippet.includes(name), `${path} snippet spoils ${name}`);
    assert(!new RegExp(`\\b${pack.focusCode}\\b`).test(snippet), `${path} snippet spoils ${pack.focusCode}`);
  }
console.log("Focus-page spoiler audit passed");

// About/llms copy must describe Denny Daily, not another Denny service.
const about = await readFile("dist/about/index.html", "utf8");
assert(!about.includes("Comparisons cite"), "about page carries Compare copy");
assert(!(await readFile("dist/llms.txt", "utf8")).includes("Generated comparisons"), "llms.txt carries Compare copy");
