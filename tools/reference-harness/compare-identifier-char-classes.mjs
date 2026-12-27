import { readFileSync } from "node:fs";
import process from "node:process";
import { URL, fileURLToPath } from "node:url";

const referencePath = fileURLToPath(
  new URL("../../docs/research/lexer-fidelity-probes/identifier-char-classes.tsv", import.meta.url),
);
const generatedPath = fileURLToPath(
  new URL("../../packages/core/src/lexer/identifier-char-data.ts", import.meta.url),
);
const lines = readFileSync(referencePath, "utf8").trimEnd().split(/\r?\n/);
const reference = {
  start: Array.from({ length: 0x10000 }, () => false),
  part: Array.from({ length: 0x10000 }, () => false),
};

for (const line of lines) {
  const [kind, ranges] = line.split("\t");
  if (kind !== "start" && kind !== "part") continue;
  for (const range of ranges.split(",")) {
    const [first, last] = range.split("-").map((hex) => Number.parseInt(hex, 16));
    for (let codeUnit = first; codeUnit <= (last ?? first); codeUnit++) {
      reference[kind][codeUnit] = true;
    }
  }
}

const generatedText = readFileSync(generatedPath, "utf8");
function generatedRanges(name) {
  const declaration = generatedText.indexOf(`export const ${name}:`);
  const open = generatedText.indexOf("Object.freeze([", declaration);
  const close = generatedText.indexOf("]);", open);
  if (declaration < 0 || open < 0 || close < 0) {
    throw new Error(`Missing ${name} in ${generatedPath}`);
  }
  const body = generatedText.slice(open, close);
  return [...body.matchAll(/0x([0-9a-f]{4})/gi)].map(([, hex]) => Number.parseInt(hex, 16));
}

const generated = {
  start: generatedRanges("IDENTIFIER_START_RANGES"),
  part: generatedRanges("IDENTIFIER_PART_RANGES"),
};
function isInRanges(ranges, codeUnit) {
  let low = 0;
  let high = ranges.length / 2 - 1;
  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    const first = ranges[middle * 2];
    const last = ranges[middle * 2 + 1];
    if (codeUnit < first) high = middle - 1;
    else if (codeUnit > last) low = middle + 1;
    else return true;
  }
  return false;
}

const baselineJavaScript = {
  start: /^[\p{L}\p{Nl}_]$/u,
  part: /^[\p{L}\p{Nl}\p{Nd}\p{Mn}\p{Mc}\p{Pc}_]$/u,
};
const withFormatContinuation = {
  start: baselineJavaScript.start,
  part: /^[\p{L}\p{Nl}\p{Nd}\p{Mn}\p{Mc}\p{Pc}\p{Cf}_]$/u,
};

function mismatches(kind, classifier) {
  const result = [];
  for (let codeUnit = 0; codeUnit <= 0xffff; codeUnit++) {
    const expected = reference[kind][codeUnit] && !(kind === "start" && codeUnit === 0x27);
    const actual = classifier.test(String.fromCharCode(codeUnit));
    if (expected !== actual) {
      result.push({ codeUnit, expected, actual });
    }
  }
  return result;
}

process.stdout.write(
  `Node ${process.version}; V8 ${process.versions.v8}; Unicode ${process.versions.unicode}\n`,
);
process.stdout.write("UTF-16 BMP code units compared: 65536\n");
for (const [name, classifiers] of Object.entries({ baselineJavaScript, withFormatContinuation })) {
  for (const kind of ["start", "part"]) {
    const differences = mismatches(kind, classifiers[kind]);
    process.stdout.write(`${name}.${kind}: ${differences.length} BMP mismatches\n`);
    if (differences.length > 0) {
      process.stdout.write(
        differences
          .map(
            ({ codeUnit, expected, actual }) =>
              `U+${codeUnit.toString(16).padStart(4, "0")} reference=${expected} JavaScript=${actual}`,
          )
          .join("\n") + "\n",
      );
    }
  }
}

for (const kind of ["start", "part"]) {
  let differenceCount = 0;
  for (let codeUnit = 0; codeUnit <= 0xffff; codeUnit++) {
    if (reference[kind][codeUnit] !== isInRanges(generated[kind], codeUnit)) {
      differenceCount++;
    }
  }
  process.stdout.write(`generated.${kind}: ${differenceCount} BMP mismatches\n`);
  if (differenceCount !== 0) throw new Error(`Generated ${kind} ranges differ from reference`);
}

for (const [name, units] of [
  ["high surrogate alone", [0xd801]],
  ["low surrogate alone", [0xdc00]],
  ["U+10400 pair", [0xd801, 0xdc00]],
]) {
  process.stdout.write(
    `${name}: ${units.map((unit) => `U+${unit.toString(16).padStart(4, "0")}`).join(" ")}; ` +
      `per-unit start/part=${units.map((unit) => `${baselineJavaScript.start.test(String.fromCharCode(unit))}/${baselineJavaScript.part.test(String.fromCharCode(unit))}`).join(",")}\n`,
  );
}
