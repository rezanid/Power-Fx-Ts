import { readFileSync, writeFileSync } from "node:fs";
import process from "node:process";
import { URL, fileURLToPath } from "node:url";
import prettier from "prettier";

const sourcePath = fileURLToPath(
  new URL("../../docs/research/lexer-fidelity-probes/identifier-char-classes.tsv", import.meta.url),
);
const targetPath = fileURLToPath(
  new URL("../../packages/core/src/lexer/identifier-char-data.ts", import.meta.url),
);
const rows = new Map();

for (const line of readFileSync(sourcePath, "utf8").split(/\r?\n/)) {
  const [kind, ranges] = line.split("\t");
  if ((kind !== "start" && kind !== "part") || ranges === undefined) continue;

  const endpoints = [];
  for (const range of ranges.split(",")) {
    const [first, last] = range.split("-").map((hex) => Number.parseInt(hex, 16));
    endpoints.push(first, last ?? first);
  }
  rows.set(kind, endpoints);
}

for (const kind of ["start", "part"]) {
  if (!rows.has(kind)) throw new Error(`Missing ${kind} identifier ranges in ${sourcePath}`);
}

function renderRanges(kind) {
  const values = rows.get(kind);
  const formatted = [];
  for (let i = 0; i < values.length; i += 2) {
    const first = `0x${values[i].toString(16).padStart(4, "0")}`;
    const last = `0x${values[i + 1].toString(16).padStart(4, "0")}`;
    formatted.push(first, last);
  }
  const name = kind === "start" ? "IDENTIFIER_START_RANGES" : "IDENTIFIER_PART_RANGES";
  return `export const ${name}: readonly number[] = Object.freeze([${formatted.join(", ")}]);`;
}

const output = [
  "// Generated from the pinned reference probe; refresh only with explicit Unicode-data review.",
  "// Reference: Power Fx df4ceba5e08220db670c25afead342ce699c50b5.",
  "// Runtime: .NET 10.0.14, macOS 27.2.1, Arm64; see docs/research/lexer-fidelity-probes/README.md.",
  "// The start set includes apostrophe, which the lexer handles first as the quoted-name delimiter.",
  renderRanges("start"),
  renderRanges("part"),
  "",
].join("\n\n");

const prettierOptions = await prettier.resolveConfig(targetPath);
writeFileSync(
  targetPath,
  await prettier.format(output, { ...prettierOptions, filepath: targetPath }),
);
process.stdout.write(`Wrote ${targetPath}\n`);
