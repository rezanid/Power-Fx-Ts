import { IDENTIFIER_PART_RANGES, IDENTIFIER_START_RANGES } from "./identifier-char-data.js";

function isInRanges(ranges: readonly number[], codeUnit: number): boolean {
  let low = 0;
  let high = ranges.length / 2 - 1;
  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    const first = ranges[middle * 2]!;
    const last = ranges[middle * 2 + 1]!;
    if (codeUnit < first) high = middle - 1;
    else if (codeUnit > last) low = middle + 1;
    else return true;
  }
  return false;
}

export function isIdentifierStartCodeUnit(codeUnit: number): boolean {
  return isInRanges(IDENTIFIER_START_RANGES, codeUnit);
}

export function isIdentifierPartCodeUnit(codeUnit: number): boolean {
  return isInRanges(IDENTIFIER_PART_RANGES, codeUnit);
}
