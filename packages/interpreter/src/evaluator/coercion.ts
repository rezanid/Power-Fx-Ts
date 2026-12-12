import { EN_US, type CoercionTarget, type NumberCulture, type NumericKind } from "@powerfx-ts/core";
import type { Numerics } from "../numeric/backend.js";
import { parseNumberText } from "../numeric/text-number.js";
import {
  blank,
  boolean,
  decimal,
  error,
  number,
  text,
  type FormulaValue,
} from "../values/values.js";

const invalidNumberText = (value: string) =>
  error("InvalidArgument", `The value '${value}' cannot be converted to a number.`);

/**
 * Implicit coercions between scalar values. Blank coerces to the target's zero value
 * (0, "", false); invalid text yields an `InvalidArgument` error value. `Number` is the float
 * variety and `Decimal` the exact one; Float→Decimal keeps 15 significant digits and reports
 * `InvalidArgument` when out of range, Decimal→Float is the nearest double.
 */
export function coerceValue(
  value: FormulaValue,
  to: CoercionTarget,
  numerics: Numerics,
): FormulaValue {
  if (value.kind === "Error") return value;
  // The binder rejects record coercion, so this is unreachable for bound formulas.
  if (value.kind === "Record" || value.kind === "Table") {
    throw new Error("Records and tables cannot be coerced.");
  }
  switch (to) {
    case "Number":
    case "Decimal": {
      const target = to === "Decimal" ? numerics.decimal : numerics.float;
      const wrap = to === "Decimal" ? decimal : number;
      switch (value.kind) {
        case "Number":
        case "Decimal": {
          if (value.kind === to) return value;
          if (to === "Number")
            return number(numerics.float.fromNumber(numerics.decimal.toNumber(value.value))!);
          const converted = numerics.decimal.fromNumber(numerics.float.toNumber(value.value));
          return converted === undefined
            ? invalidNumberText(numerics.float.format(value.value))
            : decimal(converted);
        }
        case "Blank":
          return wrap(target.zero);
        case "Boolean":
          return wrap(value.value ? target.one : target.zero);
        case "Text": {
          // Upstream converts "" to Blank (which arithmetic reads as zero); other white space is invalid.
          if (value.value === "") return wrap(target.zero);
          const parsed = parseNumberText(value.value, target, EN_US);
          return parsed === undefined ? invalidNumberText(value.value) : wrap(parsed);
        }
      }
      break;
    }
    case "Text":
      switch (value.kind) {
        case "Text":
          return value;
        case "Blank":
          return text("");
        case "Boolean":
          return text(value.value ? "true" : "false");
        case "Number":
          return text(numerics.float.format(value.value));
        case "Decimal":
          return text(numerics.decimal.format(value.value));
      }
      break;
    case "Boolean":
      switch (value.kind) {
        case "Boolean":
          return value;
        case "Blank":
          return boolean(false);
        case "Number":
          return boolean(!numerics.float.isZero(value.value));
        case "Decimal":
          return boolean(!numerics.decimal.isZero(value.value));
        case "Text": {
          const lowered = value.value.toLowerCase();
          if (lowered === "true") return boolean(true);
          if (lowered === "false") return boolean(false);
          return value.value === ""
            ? boolean(false)
            : error("InvalidArgument", "The value could not be interpreted as a boolean.");
        }
      }
  }
}

/**
 * `Decimal(x[, locale])` / `Float(x[, locale])`/`Value`: text is parsed with the culture's number
 * rules (ADR 0010); Blank and empty text stay Blank and whitespace-only text is invalid.
 */
export function convertNumber(
  value: FormulaValue,
  to: NumericKind,
  numerics: Numerics,
  culture: NumberCulture = EN_US,
): FormulaValue {
  if (value.kind === "Blank" || (value.kind === "Text" && value.value === "")) return blank;
  if (value.kind === "Text") {
    const target = to === "Decimal" ? numerics.decimal : numerics.float;
    const parsed = parseNumberText(value.value, target, culture);
    if (parsed === undefined) return invalidNumberText(value.value);
    return to === "Decimal" ? decimal(parsed) : number(parsed);
  }
  return coerceValue(value, to, numerics);
}
