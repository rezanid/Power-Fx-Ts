import { BUILTIN_SIGNATURES } from "@powerfx-ts/core";
import type { FunctionImplementation } from "../runtime/context.js";
import { LOWER_EN_US, UPPER_EN_US } from "./text-case-map.js";
import {
  blank,
  boolean,
  combineErrors,
  decimal,
  error,
  numericError,
  number,
  record,
  table,
  text,
  type ErrorKind,
  type FormulaValue,
} from "../values/values.js";
import { coerceValue } from "../evaluator/coercion.js";

/** Numeric values from the pinned Power Fx public ErrorKind enum. */
const ERROR_KIND_CODES: Readonly<Record<ErrorKind, number>> = {
  Div0: 13,
  Numeric: 24,
  InvalidArgument: 25,
};

const errorScopeRecord = (
  kind: ErrorKind,
  message: string,
  context: Parameters<FunctionImplementation>[1],
) => {
  const kindValue = context.numerics.float.fromNumber(ERROR_KIND_CODES[kind]);
  if (kindValue === undefined)
    throw new Error(`The Float backend cannot represent ErrorKind ${kind}.`);
  return record([
    { name: "Details", value: blank },
    { name: "Kind", value: number(kindValue) },
    { name: "Message", value: text(message) },
    { name: "Observed", value: blank },
    { name: "Source", value: blank },
  ]);
};

/** `IfError` catches only reached value errors; each replacement runs in its error scope. */
const ifErrorFunction: FunctionImplementation = (args, context, _returnType, scopeId) => {
  if (scopeId === undefined) throw new Error("IfError is missing its bound scope.");
  for (let index = 0; index < args.length - 1; index += 2) {
    const value = context.evaluate(args[index]!);
    if (value.kind === "Error") {
      if (value.errors.length === 0) throw new Error("IfError received an empty Error value.");
      const allErrors = value.errors.map((item) => {
        context.checkCancellation();
        return errorScopeRecord(item.kind, item.message, context);
      });
      const scope = record([
        { name: "FirstError", value: allErrors[0]! },
        { name: "AllErrors", value: table(allErrors) },
      ]);
      return context.withScope(scopeId, scope, () => context.evaluate(args[index + 1]!));
    }

    if (index + 1 === args.length - 1) return value;
    if (index + 2 === args.length - 1) return context.evaluate(args[index + 2]!);
  }
  throw new Error("IfError reached an impossible argument position.");
};

function mapSimpleCase(
  value: string,
  ranges: readonly (readonly [number, number, number])[],
): string {
  let result = "";
  for (let index = 0; index < value.length;) {
    const codePoint = value.codePointAt(index)!;
    let low = 0;
    let high = ranges.length - 1;
    let mapped = codePoint;
    while (low <= high) {
      const middle = low + Math.floor((high - low) / 2);
      const [start, end, delta] = ranges[middle]!;
      if (codePoint < start) high = middle - 1;
      else if (codePoint > end) low = middle + 1;
      else {
        mapped += delta;
        break;
      }
    }
    result += String.fromCodePoint(mapped);
    index += codePoint > 0xffff ? 2 : 1;
  }
  return result;
}

const lenFunction: FunctionImplementation = (args, context, returnType) => {
  const value = context.evaluate(args[0]!);
  if (value.kind === "Error") return value;
  if (value.kind !== "Text") throw new Error("Len argument was not coerced to text.");
  if (returnType.kind === "Decimal") {
    const result = context.numerics.decimal.fromNumber(value.value.length);
    return result === undefined ? error("Numeric") : decimal(result);
  }
  const result = context.numerics.float.fromNumber(value.value.length);
  return result === undefined ? error("Numeric") : number(result);
};

const lowerFunction: FunctionImplementation = (args, context) => {
  const value = context.evaluate(args[0]!);
  if (value.kind === "Error") return value;
  if (value.kind !== "Text") throw new Error("Lower argument was not coerced to text.");
  return text(mapSimpleCase(value.value, LOWER_EN_US));
};

const upperFunction: FunctionImplementation = (args, context) => {
  const value = context.evaluate(args[0]!);
  if (value.kind === "Error") return value;
  if (value.kind !== "Text") throw new Error("Upper argument was not coerced to text.");
  return text(mapSimpleCase(value.value, UPPER_EN_US));
};

const scalarMath =
  (name: "Abs" | "Int" | "Trunc" | "Round" | "RoundDown" | "RoundUp"): FunctionImplementation =>
  (args, context, returnType) => {
    if (returnType.kind !== "Number" && returnType.kind !== "Decimal") {
      throw new Error(`${name} requires a numeric result type.`);
    }
    const operand = coerceValue(context.evaluate(args[0]!), returnType.kind, context.numerics);
    const precision =
      args[1] === undefined
        ? undefined
        : coerceValue(context.evaluate(args[1]), "Number", context.numerics);
    if (operand.kind === "Error" || precision?.kind === "Error") {
      return precision === undefined ? operand : combineErrors(operand, precision);
    }
    if (
      (operand.kind !== "Number" && operand.kind !== "Decimal") ||
      (precision !== undefined && precision.kind !== "Number")
    ) {
      throw new Error(`${name} arguments were not coerced to numeric values.`);
    }
    const backend = operand.kind === "Decimal" ? context.numerics.decimal : context.numerics.float;
    const digits = precision === undefined ? 0 : context.numerics.float.toNumber(precision.value);
    if (!Number.isFinite(digits)) return error("Numeric");
    const result =
      name === "Abs"
        ? backend.abs(operand.value)
        : name === "Int"
          ? backend.floor(operand.value)
          : name === "Round"
            ? backend.round(operand.value, digits)
            : name === "RoundUp"
              ? backend.roundUp(operand.value, digits)
              : backend.trunc(operand.value, digits);
    return result.ok
      ? operand.kind === "Decimal"
        ? decimal(result.value)
        : number(result.value)
      : numericError(result.kind, backend.name, name);
  };

/** `If(cond, then [, cond2, then2, ...] [, else])`; evaluates only the branches it needs. */
const ifFunction: FunctionImplementation = (args, context) => {
  const count = args.length;
  let i = 0;
  for (; i + 1 < count; i += 2) {
    const condition = coerceValue(context.evaluate(args[i]!), "Boolean", context.numerics);
    if (condition.kind === "Error") return condition;
    if (condition.kind === "Boolean" && condition.value) return context.evaluate(args[i + 1]!);
  }
  return i < count ? context.evaluate(args[i]!) : blank;
};

/**
 * `Coalesce(arg, ...)`: the first argument that is neither Blank nor empty text, evaluated left to
 * right (the binder already coerced each argument, mapping empty text to Blank). A reached Error
 * is returned unchanged; arguments after the result are never evaluated.
 */
const coalesceFunction: FunctionImplementation = (args, context) => {
  for (const arg of args) {
    const value = context.evaluate(arg);
    if (value.kind === "Error") return value;
    if (!isBlank(value)) return value;
  }
  return blank;
};

/** `IsEmpty(table)`: Blank is treated as an empty table; rows are counted regardless of value. */
const isEmptyFunction: FunctionImplementation = (args, context) => {
  const value = context.evaluate(args[0]!);
  if (value.kind === "Error") return value;
  if (value.kind === "Blank") return boolean(true);
  if (value.kind === "Table") return boolean(value.rows.length === 0);
  throw new Error("IsEmpty argument is neither a table, Blank, nor Error.");
};

const isBlank = (value: FormulaValue): boolean =>
  value.kind === "Blank" || (value.kind === "Text" && value.value === "");

export const BUILTIN_IMPLEMENTATIONS: ReadonlyMap<string, FunctionImplementation> = new Map([
  ["If", ifFunction],
  ["IfError", ifErrorFunction],
  ["Coalesce", coalesceFunction],
  ["Blank", () => blank],
  ["IsEmpty", isEmptyFunction],
  ["Len", lenFunction],
  ["Lower", lowerFunction],
  ["Upper", upperFunction],
  ["Abs", scalarMath("Abs")],
  ["Int", scalarMath("Int")],
  ["Trunc", scalarMath("Trunc")],
  ["Round", scalarMath("Round")],
  ["RoundDown", scalarMath("RoundDown")],
  ["RoundUp", scalarMath("RoundUp")],
  [
    "IsBlank",
    (args, context) => {
      const value = context.evaluate(args[0]!);
      return value.kind === "Error" ? value : boolean(isBlank(value));
    },
  ],
  [
    "IsBlankOrError",
    (args, context) => {
      const value = context.evaluate(args[0]!);
      return boolean(value.kind === "Error" || isBlank(value));
    },
  ],
]);

/** Names registered for binding that lack an implementation; must be empty (checked by a test). */
export function missingImplementations(): string[] {
  return BUILTIN_SIGNATURES.map((s) => s.name).filter((n) => !BUILTIN_IMPLEMENTATIONS.has(n));
}
