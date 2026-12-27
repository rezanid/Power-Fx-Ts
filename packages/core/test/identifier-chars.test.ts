import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { lex } from "../src/index.js";
import {
  isIdentifierPartCodeUnit,
  isIdentifierStartCodeUnit,
} from "../src/lexer/identifier-chars.js";

const referencePath = new URL(
  "../../../docs/research/lexer-fidelity-probes/identifier-char-classes.tsv",
  import.meta.url,
);
const referenceLines = readFileSync(referencePath, "utf8").trimEnd().split(/\r?\n/);

function referenceFlags(kind: "start" | "part"): Uint8Array {
  const flags = new Uint8Array(0x10000);
  const line = referenceLines.find((candidate) => candidate.startsWith(`${kind}\t`));
  if (line === undefined) throw new Error(`Missing ${kind} ranges from reference probe`);
  const ranges = line.split("\t")[1]!;
  for (const range of ranges.split(",")) {
    const [first, last] = range.split("-").map((hex) => Number.parseInt(hex, 16));
    for (let codeUnit = first; codeUnit <= (last ?? first); codeUnit++) flags[codeUnit] = 1;
  }
  return flags;
}

describe("reference-derived identifier code-unit classes", () => {
  it("matches the captured .NET classifier for every BMP UTF-16 code unit", () => {
    const expectedStart = referenceFlags("start");
    const expectedPart = referenceFlags("part");
    const differences: string[] = [];

    for (let codeUnit = 0; codeUnit <= 0xffff; codeUnit++) {
      if (isIdentifierStartCodeUnit(codeUnit) !== (expectedStart[codeUnit] === 1)) {
        differences.push(`start U+${codeUnit.toString(16).padStart(4, "0")}`);
      }
      if (isIdentifierPartCodeUnit(codeUnit) !== (expectedPart[codeUnit] === 1)) {
        differences.push(`part U+${codeUnit.toString(16).padStart(4, "0")}`);
      }
    }

    expect(differences).toEqual([]);
  });

  it("rejects surrogate code units in bare identifiers but preserves quoted pairs", () => {
    for (const codeUnit of [0xd801, 0xdc00]) {
      expect(isIdentifierStartCodeUnit(codeUnit)).toBe(false);
      expect(isIdentifierPartCodeUnit(codeUnit)).toBe(false);
      expect(lex(String.fromCharCode(codeUnit)).diagnostics[0]?.code).toBe("PFX1004");
    }

    const pair = "\uD801\uDC00";
    expect(lex(pair).diagnostics[0]?.span).toEqual({ start: 0, end: 2 });
    expect(lex(pair).diagnostics[0]?.code).toBe("PFX1014");
    expect(lex(`'${pair}'`).diagnostics).toEqual([]);
    expect(lex(`'${pair}'`).tokens[0]?.value).toBe(pair);
  });
});
