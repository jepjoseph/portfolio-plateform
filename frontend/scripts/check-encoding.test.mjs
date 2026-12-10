import test from "node:test";
import assert from "node:assert/strict";

import {
  decodeUtf8,
  inspectText
} from "./check-encoding.mjs";

const U = (...points) =>
  String.fromCodePoint(...points);

test("accepts normal ASCII text", () => {
  assert.equal(
    inspectText("Loading application...").findings.length,
    0
  );
});

test("preserves legitimate Unicode punctuation", () => {
  const text = U(
    0x2019, 0x2014, 0x2026,
    0x00B7, 0x00D7, 0x2039,
    0x203A, 0x2197
  );

  assert.equal(inspectText(text).findings.length, 0);
});

test("preserves legitimate accented characters", () => {
  const text =
    "Caf" + U(0xE9) +
    " Fran" + U(0xE7) + "ais " +
    U(0xE9, 0xE8, 0xE0, 0xF4, 0xEF);

  assert.equal(inspectText(text).findings.length, 0);
});

test("preserves emojis and multilingual text", () => {
  const text = U(
    0x1F600, 0x2705,
    0x4F60, 0x597D,
    0x0627, 0x0644
  );

  assert.equal(inspectText(text).findings.length, 0);
});

const corrupted = [
  ["apostrophe", U(0xE2, 0x20AC, 0x2122)],
  ["em dash", U(0xE2, 0x20AC, 0x201D)],
  ["ellipsis", U(0xE2, 0x20AC, 0xA6)],
  ["middle dot", U(0xC2, 0xB7)],
  ["close button", U(0xC3, 0x2014)],
  ["previous arrow", U(0xE2, 0x20AC, 0xB9)],
  ["next arrow", U(0xE2, 0x20AC, 0xBA)],
  ["double encoded close", U(
    0xC3, 0x192, 0xE2, 0x20AC, 0x201D
  )],
  ["double encoded separator", U(
    0xC3, 0x201A, 0xC2, 0xB7
  )],
  ["double encoded ellipsis", U(
    0xC3, 0xA2, 0xE2, 0x201A,
    0xAC, 0xC2, 0xA6
  )],
  ["double encoded external arrow", U(
    0xC3, 0xA2, 0xE2, 0x20AC,
    0xA0, 0xE2, 0x20AC, 0x201D
  )],
  ["replacement character", U(0xFFFD)],
  ["corrupted emoji", U(0xF0, 0x178)],
  ["corrupted BOM", U(0xEF, 0xBB, 0xBF)],
  ["control character", U(0x81)]
];

for (const [name, text] of corrupted) {
  test(`detects corrupted ${name}`, () => {
    assert.ok(inspectText(text).findings.length > 0);
  });
}

test("rejects invalid UTF-8 bytes", () => {
  assert.throws(() =>
    decodeUtf8(Buffer.from([0xC3, 0x28]))
  );
});

test("accepts valid UTF-8 bytes", () => {
  const text = U(0xE9, 0x2014, 0x1F600);

  assert.equal(
    decodeUtf8(Buffer.from(text, "utf8")),
    text
  );
});

test("accepts a legitimate UTF-8 BOM", () => {
  const bytes = Buffer.from([
    0xEF, 0xBB, 0xBF, 0x41
  ]);

  assert.equal(decodeUtf8(bytes), "A");
});

test("reports correct line and column", () => {
  const result = inspectText(
    "First line\nABC" + U(0xFFFD),
    "example.jsx"
  );

  assert.equal(result.findings[0].line, 2);
  assert.equal(result.findings[0].column, 4);
});

const replacement = U(0xFFFD);

const codePointFallback =
  "n>1114111?`" + replacement +
  "`:String.fromCodePoint(n)";

const surrogateFallback =
  "?(o=String.fromCharCode(a,t),i=1):o=`" +
  replacement +
  "`}else o=String.fromCharCode(a);" +
  "o&&=(t.push(e.slice(r,n),encodeURIComponent(o)))";

test("allows verified Markdown code point fallback", () => {
  const result = inspectText(
    codePointFallback,
    "PortfolioMarkdownViewer-example.js",
    true
  );

  assert.equal(result.findings.length, 0);
  assert.equal(result.allowed, 1);
});

test("allows verified Markdown surrogate fallback", () => {
  const result = inspectText(
    surrogateFallback,
    "PortfolioMarkdownViewer-example.js",
    true
  );

  assert.equal(result.findings.length, 0);
  assert.equal(result.allowed, 1);
});

test("rejects arbitrary Markdown replacement characters", () => {
  const result = inspectText(
    "Loading " + replacement,
    "PortfolioMarkdownViewer-example.js",
    true
  );

  assert.equal(result.findings.length, 1);
});

test("rejects Markdown exceptions in source files", () => {
  const result = inspectText(
    codePointFallback,
    "PortfolioMarkdownViewer-example.js",
    false
  );

  assert.equal(result.findings.length, 1);
});

test("rejects Markdown exceptions in unrelated bundles", () => {
  const result = inspectText(
    codePointFallback,
    "Projects-example.js",
    true
  );

  assert.equal(result.findings.length, 1);
});

// Verified core-js fixture from Stage21E9.5.1.
const trimFixture =
  "var n=ae().PROPER,r=i(),a=dn(),o=`" +
  U(0x200B, 0x0085, 0x180E) +
  "`;t.exports=function(e){return r(function(){" +
  "return!!a[e]()||o[e]()!==o||n&&a[e].name!==e})}}";

test("allows exact core-js compatibility probe", () => {
  const result = inspectText(
    trimFixture,
    "index.es-example.js",
    true
  );

  assert.equal(result.findings.length, 0);
  assert.equal(result.allowed, 1);
});

test("rejects core-js probe in application source", () => {
  const result = inspectText(
    trimFixture,
    "index.es-example.js",
    false
  );

  assert.equal(result.findings.length, 1);
  assert.equal(result.allowed, 0);
});

test("rejects core-js probe in unrelated bundle", () => {
  const result = inspectText(
    trimFixture,
    "Dashboard-example.js",
    true
  );

  assert.equal(result.findings.length, 1);
});

test("rejects arbitrary control in core-js bundle", () => {
  const result = inspectText(
    "Loading " + U(0x85),
    "index.es-example.js",
    true
  );

  assert.equal(result.findings.length, 1);
});

test("rejects altered core-js probe", () => {
  const result = inspectText(
    trimFixture.replace(U(0x180E), "X"),
    "index.es-example.js",
    true
  );

  assert.equal(result.findings.length, 1);
});

// Verified jsPDF fixture from Stage21E9.5.1.
const pdfFixture =
  "this.padding=`" +
  U(0x28, 0xBF, 0x4E, 0x5E, 0x4E,
    0x75, 0x8A, 0x41, 0x64) +
  "\\0NV" +
  U(0xFF, 0xFA, 0x01) +
  "\\b..\\0" +
  U(0xB6, 0xD0, 0x68, 0x3E, 0x80) +
  "/\\f" +
  U(0xA9, 0xFE) +
  "dSiz`;var a=(t+this.padding).substr(0,32)," +
  "o=(n+this.padding).substr(0,32);" +
  "this.O=this.processOwnerPassword(a,o)," +
  "this.P=-(1+(255^i))," +
  "this.encryptionKey=co(a+this.O).substr(0,5)";

test("allows exact jsPDF password padding constant", () => {
  const result = inspectText(
    pdfFixture,
    "jspdf.es.min-example.js",
    true
  );

  assert.equal(result.findings.length, 0);
  assert.equal(result.allowed, 3);
});

test("rejects jsPDF padding in application source", () => {
  const result = inspectText(
    pdfFixture,
    "jspdf.es.min-example.js",
    false
  );

  assert.equal(result.findings.length, 3);
  assert.equal(result.allowed, 0);
});

test("rejects jsPDF padding in unrelated bundle", () => {
  const result = inspectText(
    pdfFixture,
    "Dashboard-example.js",
    true
  );

  assert.equal(result.findings.length, 3);
});

test("rejects arbitrary control in jsPDF bundle", () => {
  const result = inspectText(
    "Loading " + U(0x8A),
    "jspdf.es.min-example.js",
    true
  );

  assert.equal(result.findings.length, 1);
});

test("rejects altered jsPDF padding constant", () => {
  const result = inspectText(
    pdfFixture.replace("dSiz", "dSix"),
    "jspdf.es.min-example.js",
    true
  );

  assert.equal(result.findings.length, 3);
});

test("rejects jsPDF padding without verified context", () => {
  const result = inspectText(
    pdfFixture.replace("this.padding=", "const text="),
    "jspdf.es.min-example.js",
    true
  );

  assert.equal(result.findings.length, 3);
});

test("rejects extra control beside valid jsPDF padding", () => {
  const result = inspectText(
    pdfFixture + U(0x81),
    "jspdf.es.min-example.js",
    true
  );

  assert.equal(result.findings.length, 1);
  assert.equal(result.allowed, 3);
});

test("rejects extra control beside valid core-js probe", () => {
  const result = inspectText(
    trimFixture + U(0x85),
    "index.es-example.js",
    true
  );

  assert.equal(result.findings.length, 1);
  assert.equal(result.allowed, 1);
});

test("rejects mojibake even inside verified library bundle", () => {
  const result = inspectText(
    pdfFixture + U(0xE2, 0x20AC, 0x2122),
    "jspdf.es.min-example.js",
    true
  );

  assert.ok(result.findings.length > 0);
  assert.equal(result.allowed, 3);
});


// Markdown character-definition table regression.
const characterTableFixture =
  "lowercaseX:`x`,lowercaseY:`y`,lowercaseZ:`z`," +
  "leftCurlyBrace:`{`,verticalBar:`|`," +
  "rightCurlyBrace:`}`,tilde:`~`," +
  "replacementCharacter:`" + replacement +
  "`};function z(e,t,n,r){";

test("allows exact generated Markdown character table", () => {
  const result = inspectText(
    characterTableFixture,
    "PortfolioMarkdownViewer-example.js",
    true
  );

  assert.equal(result.findings.length, 0);
  assert.equal(result.allowed, 1);
});

test("rejects Markdown character table in source files", () => {
  const result = inspectText(
    characterTableFixture,
    "PortfolioMarkdownViewer-example.js",
    false
  );

  assert.equal(result.findings.length, 1);
  assert.equal(result.allowed, 0);
});

test("rejects character table in unrelated bundles", () => {
  const result = inspectText(
    characterTableFixture,
    "Dashboard-example.js",
    true
  );

  assert.equal(result.findings.length, 1);
  assert.equal(result.allowed, 0);
});

test("rejects altered Markdown character table context", () => {
  const result = inspectText(
    characterTableFixture.replace(
      "tilde:`~`",
      "tilde:`X`"
    ),
    "PortfolioMarkdownViewer-example.js",
    true
  );

  assert.equal(result.findings.length, 1);
  assert.equal(result.allowed, 0);
});

test("rejects extra replacement beside valid character table", () => {
  const result = inspectText(
    characterTableFixture + replacement,
    "PortfolioMarkdownViewer-example.js",
    true
  );

  assert.equal(result.findings.length, 1);
  assert.equal(result.allowed, 1);
});
