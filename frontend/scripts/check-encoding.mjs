import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TextDecoder } from "node:util";

const frontendRoot = fileURLToPath(
  new URL("../", import.meta.url)
);

const extensions = new Set([
  ".js", ".jsx", ".ts", ".tsx",
  ".mjs", ".cjs", ".html", ".htm",
  ".css", ".scss", ".json", ".svg"
]);

const rules = [
  {
    name: "Unicode replacement character",
    pattern: /\uFFFD/gu
  },
  {
    name: "Corrupted punctuation",
    pattern: /\u00E2\u20AC/gu
  },
  {
    name: "Corrupted symbol",
    pattern: /\u00E2\u0153/gu
  },
  {
    name: "Corrupted accent or double encoding",
    pattern: /\u00C3[\u0080-\u00BF\u0192\u2014]/gu
  },
  {
    name: "Corrupted spacing or separator",
    pattern: /\u00C2[\u0080-\u00BF]/gu
  },
  {
    name: "Corrupted emoji prefix",
    pattern: /\u00F0\u0178/gu
  },
  {
    name: "Corrupted UTF-8 BOM",
    pattern: /\u00EF\u00BB\u00BF/gu
  },
  {
    name: "Corrupted box drawing character",
    pattern: /\u00E2\u201D/gu
  },
  {
    name: "Unexpected control character",
    pattern: /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/gu
  }
];

export function decodeUtf8(bytes) {
  return new TextDecoder("utf-8", {
    fatal: true
  }).decode(bytes);
}

function bundleName(filename) {
  return filename.split(/[\\/]/).pop();
}

// Verified Markdown error-handling fallbacks.
export function isAllowedGeneratedReplacement(
  filename,
  text,
  index
) {
  if (
    !/^PortfolioMarkdownViewer-[\w-]+\.js$/
      .test(bundleName(filename))
  ) {
    return false;
  }

  if (text[index] !== "\uFFFD") {
    return false;
  }

  const before = text.slice(
    Math.max(0, index - 220),
    index
  );

  const after = text.slice(
    index + 1,
    index + 220
  );

  const invalidCodePoint =
    /(?:>1114111)\?`$/.test(before) &&
    /^`:String\.fromCodePoint\(/.test(after);

  const invalidSurrogate =
    /String\.fromCharCode\([^)]*\),\w+=1\):\w+=`$/
      .test(before) &&
    /^`}else \w+=String\.fromCharCode\(/
      .test(after) &&
    /encodeURIComponent\(/.test(after);

  // Markdown character-definition table emitted by the bundler.
  // Match the surrounding character names and table boundary.
  const characterTable =
    before.endsWith(
      "lowercaseX:`x`,lowercaseY:`y`,lowercaseZ:`z`," +
      "leftCurlyBrace:`{`,verticalBar:`|`," +
      "rightCurlyBrace:`}`,tilde:`~`," +
      "replacementCharacter:`"
    ) &&
    /^`};function \w+\(\w+,\w+,\w+,\w+\)\{/.test(after);

  return invalidCodePoint || invalidSurrogate || characterTable;
}

// Exact core-js compatibility test string.
const coreJsTrimProbe =
  "`\u200B\u0085\u180E`";

// Exact generated jsPDF padding representation.
// Backslashes are preserved as JavaScript source text.
const pdfPaddingLiteral =
  "`" +
  String.fromCharCode(
    0x28, 0xBF, 0x4E, 0x5E,
    0x4E, 0x75, 0x8A, 0x41, 0x64
  ) +
  "\\0NV" +
  String.fromCharCode(0xFF, 0xFA, 0x01) +
  "\\b..\\0" +
  String.fromCharCode(
    0xB6, 0xD0, 0x68, 0x3E, 0x80
  ) +
  "/\\f" +
  String.fromCharCode(0xA9, 0xFE) +
  "dSiz`";

export function isAllowedGeneratedControl(
  filename,
  text,
  index
) {
  const basename = bundleName(filename);
  const character = text[index];

  // core-js String.trim compatibility probe.
  if (
    /^index\.es-[\w-]+\.js$/.test(basename) &&
    character === "\u0085"
  ) {
    const start = index - 2;

    if (
      start >= 0 &&
      text.slice(
        start,
        start + coreJsTrimProbe.length
      ) === coreJsTrimProbe
    ) {
      const before = text.slice(
        Math.max(0, start - 180),
        start
      );

      const after = text.slice(
        start + coreJsTrimProbe.length,
        start + coreJsTrimProbe.length + 220
      );

      const validContext =
        /\.PROPER,\w+=\w+\(\),\w+=\w+\(\),\w+=$/
          .test(before) &&
        /^;\w+\.exports=function\(\w+\)\{return \w+\(function\(\)\{return!!/
          .test(after) &&
        /\.name!==/.test(after);

      if (validContext) {
        return true;
      }
    }
  }

  // jsPDF standard password padding constant.
  if (
    /^jspdf\.es\.min-[\w-]+\.js$/.test(basename) &&
    ["\u008A", "\u0001", "\u0080"].includes(character)
  ) {
    const offset = pdfPaddingLiteral.indexOf(character);

    if (offset < 0) {
      return false;
    }

    const start = index - offset;

    if (
      start < 0 ||
      text.slice(
        start,
        start + pdfPaddingLiteral.length
      ) !== pdfPaddingLiteral
    ) {
      return false;
    }

    const before = text.slice(
      Math.max(0, start - 180),
      start
    );

    const after = text.slice(
      start + pdfPaddingLiteral.length,
      start + pdfPaddingLiteral.length + 400
    );

    return (
      /this\.padding=$/.test(before) &&
      /^;var \w+=\(\w+\+this\.padding\)\.substr\(0,32\),\w+=\(\w+\+this\.padding\)\.substr\(0,32\);/
        .test(after) &&
      /this\.O=this\.processOwnerPassword\(/
        .test(after) &&
      /this\.encryptionKey=/.test(after)
    );
  }

  return false;
}

export function inspectText(
  text,
  filename = "",
  generated = false
) {
  const findings = [];
  let allowed = 0;

  for (const rule of rules) {
    for (const match of text.matchAll(rule.pattern)) {
      const index = match.index;

      if (generated) {
        const allowedReplacement =
          match[0] === "\uFFFD" &&
          isAllowedGeneratedReplacement(
            filename,
            text,
            index
          );

        const allowedControl =
          rule.name === "Unexpected control character" &&
          isAllowedGeneratedControl(
            filename,
            text,
            index
          );

        if (allowedReplacement || allowedControl) {
          allowed++;
          continue;
        }
      }

      const previous = text.slice(0, index);
      const line = previous.split("\n").length;
      const column = index - previous.lastIndexOf("\n");

      const codePoints = Array.from(match[0])
        .map(character =>
          "U+" +
          character.codePointAt(0)
            .toString(16)
            .toUpperCase()
            .padStart(4, "0")
        )
        .join(" ");

      findings.push({
        filename,
        line,
        column,
        rule: rule.name,
        codePoints
      });
    }
  }

  return { findings, allowed };
}

function collectFiles(directory) {
  const files = [];

  for (const entry of fs.readdirSync(directory, {
    withFileTypes: true
  })) {
    const filename = path.join(directory, entry.name);

    if (entry.isSymbolicLink()) {
      continue;
    }

    if (entry.isDirectory()) {
      if (
        !["node_modules", ".git", "coverage"]
          .includes(entry.name)
      ) {
        files.push(...collectFiles(filename));
      }

      continue;
    }

    if (
      entry.isFile() &&
      extensions.has(path.extname(entry.name).toLowerCase())
    ) {
      files.push(filename);
    }
  }

  return files;
}

export function runScan(mode = "source") {
  if (!["source", "dist"].includes(mode)) {
    throw new Error(`Unsupported scan mode: ${mode}`);
  }

  const generated = mode === "dist";

  const directories = generated
    ? ["dist"]
    : ["src", "public", "scripts"];

  const files = [];

  for (const directory of directories) {
    const target = path.join(frontendRoot, directory);

    if (!fs.existsSync(target)) {
      if (directory === "public") continue;

      throw new Error(
        `Required scan directory not found: ${target}`
      );
    }

    files.push(...collectFiles(target));
  }

  if (!generated) {
    for (const entry of fs.readdirSync(frontendRoot, {
      withFileTypes: true
    })) {
      if (
        entry.isFile() &&
        entry.name !== "package-lock.json" &&
        extensions.has(
          path.extname(entry.name).toLowerCase()
        )
      ) {
        files.push(path.join(frontendRoot, entry.name));
      }
    }
  }

  if (files.length === 0) {
    throw new Error("No files found to validate.");
  }

  let invalidUtf8 = 0;
  let allowed = 0;
  const findings = [];

  for (const filename of files) {
    const relative = path.relative(
      frontendRoot,
      filename
    );

    let text;

    try {
      text = decodeUtf8(
        fs.readFileSync(filename)
      );
    } catch (error) {
      invalidUtf8++;

      console.error(
        `INVALID UTF-8: ${relative}: ${error.message}`
      );

      continue;
    }

    const result = inspectText(
      text,
      relative,
      generated
    );

    findings.push(...result.findings);
    allowed += result.allowed;

    if (result.allowed > 0) {
      console.log(
        `Verified library exceptions: ${relative}: ${result.allowed}`
      );
    }
  }

  for (const finding of findings) {
    console.error(
      `${finding.filename}:${finding.line}:${finding.column}` +
      ` - ${finding.rule} (${finding.codePoints})`
    );
  }

  console.log("\n=== ENCODING VALIDATION ===");
  console.log(`Mode: ${mode}`);
  console.log(`Files scanned: ${files.length}`);
  console.log(`Invalid UTF-8 files: ${invalidUtf8}`);
  console.log(`Suspicious findings: ${findings.length}`);
  console.log(`Allowed generated fallbacks: ${allowed}`);

  const passed =
    invalidUtf8 === 0 &&
    findings.length === 0;

  console.log(passed ? "PASS" : "FAIL");

  return passed;
}

const invokedDirectly =
  process.argv[1] &&
  path.resolve(process.argv[1]) ===
    fileURLToPath(import.meta.url);

if (invokedDirectly) {
  try {
    process.exitCode = runScan(
      process.argv[2] || "source"
    ) ? 0 : 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}