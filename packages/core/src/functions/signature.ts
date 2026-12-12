import {
  BlankType,
  BooleanType,
  DecimalType,
  NumberType,
  tableType,
  TextType,
  UnknownType,
  type FormulaType,
  type RecordField,
  type RecordTypeOf,
} from "../types/formula-type.js";
import type { CoercionTarget } from "../ir/bound-tree.js";
import { unionTypes } from "../types/union.js";

export interface FunctionCheck {
  readonly returnType: FormulaType;
  /** Per-argument coercion target; `undefined` leaves the argument as is. */
  readonly coercions: readonly (CoercionTarget | undefined)[];
  /** Arguments whose Blank values stay Blank when coerced (e.g. `If` results). */
  readonly preserveBlank?: readonly boolean[];
  /** Arguments rejected by the function's signature, with the type each argument must provide. */
  readonly argumentTypeErrors?: readonly {
    readonly index: number;
    readonly expected: FormulaType;
  }[];
  /** Emit the generic invalid-function-arguments diagnostic alongside argument type errors. */
  readonly reportInvalidFunctionArguments?: boolean;
}

/**
 * Signature shared by the binder (typing) and the interpreter (implementation lookup by name).
 * Registering a name here without an interpreter implementation is caught by a test.
 */
export interface FunctionSignature {
  readonly name: string;
  readonly minArgs: number;
  readonly maxArgs: number;
  /** Editor-facing parameter names; `repeatFrom` starts a repeating parameter sequence. */
  readonly authoring?: {
    readonly parameters: readonly string[];
    readonly repeatFrom?: number;
  };
  /** Arguments are evaluated on demand by the implementation (e.g. `If`). */
  readonly lazy: boolean;
  /** Called only when the argument count is within bounds. */
  readonly check: (
    argTypes: readonly FormulaType[],
    numberMode?: "float" | "decimal",
  ) => FunctionCheck;
}

export interface FunctionRegistry {
  get(name: string): FunctionSignature | undefined;
  names(): readonly string[];
}

export function createFunctionRegistry(signatures: readonly FunctionSignature[]): FunctionRegistry {
  const map = new Map(signatures.map((s) => [s.name, s]));
  return { get: (name) => map.get(name), names: () => [...map.keys()] };
}

/** First non-Blank result type, to which the other results are coerced. */
function resultTarget(types: readonly FormulaType[]): FormulaType {
  return types.find((t) => t.kind !== "Blank" && t.kind !== "Unknown") ?? BlankType;
}

function coercionTo(from: FormulaType, to: FormulaType): CoercionTarget | undefined {
  if (from.kind === to.kind) return undefined;
  if (
    to.kind === "Number" ||
    to.kind === "Decimal" ||
    to.kind === "Text" ||
    to.kind === "Boolean"
  ) {
    return to.kind;
  }
  return undefined;
}

/**
 * `If(cond, then [, cond2, then2, ...] [, else])`. Conditions coerce to Boolean; the result type is
 * the first non-Blank result argument, to which the others are coerced.
 */
const IF: FunctionSignature = {
  name: "If",
  minArgs: 2,
  maxArgs: Infinity,
  lazy: true,
  check(argTypes) {
    const results = argTypes.filter((_, i) => isResultArgument(i, argTypes.length));
    const target = resultTarget(results);
    return {
      returnType: target,
      coercions: argTypes.map((t, i) =>
        isResultArgument(i, argTypes.length) ? coercionTo(t, target) : coercionTo(t, BooleanType),
      ),
      preserveBlank: argTypes.map((_, i) => isResultArgument(i, argTypes.length)),
    };
  },
};

/** Odd positions are results; with an odd argument count the last is the `else` result. */
function isResultArgument(index: number, count: number): boolean {
  return index % 2 === 1 || (count % 2 === 1 && index === count - 1);
}

const errorDetailsType: RecordTypeOf = {
  kind: "Record",
  fields: [
    { name: "HttpResponse", type: TextType },
    { name: "HttpStatusCode", type: NumberType },
  ],
};

/** Reified Error schema from the pinned Power Fx `ErrorType.ReifiedError()`. */
export const IF_ERROR_RECORD_TYPE: RecordTypeOf = {
  kind: "Record",
  system: "Error",
  fields: [
    { name: "Details", type: errorDetailsType },
    { name: "Kind", type: NumberType },
    { name: "Message", type: TextType },
    { name: "Observed", type: TextType },
    { name: "Source", type: TextType },
  ],
};

/** Reified AllErrors table; its table and row types are sealed system values upstream. */
export const IF_ERROR_TABLE_TYPE: Extract<FormulaType, { kind: "Table" }> = {
  kind: "Table",
  system: "Error",
  row: IF_ERROR_RECORD_TYPE,
};

/** Local fields available inside replacement expressions, not the optional final default. */
export const IF_ERROR_SCOPE_FIELDS: readonly RecordField[] = [
  { name: "FirstError", type: IF_ERROR_RECORD_TYPE },
  { name: "AllErrors", type: IF_ERROR_TABLE_TYPE },
  { name: "ErrorResult", type: BlankType },
];

export interface IfErrorFold {
  readonly type: FormulaType | undefined;
  /** Possible return positions: the last value (or default), then each replacement. */
  readonly resultIndices: readonly number[];
}

/**
 * PowerFxV1 `IfError` return typing. The last value/default anchors a left-biased union, followed
 * by each replacement result; preceding value expressions are tested for Error but never returned.
 */
export function foldIfError(argTypes: readonly FormulaType[]): IfErrorFold {
  if (argTypes.length < 2) return { type: undefined, resultIndices: [] };
  const lastValueIndex = argTypes.length % 2 === 0 ? argTypes.length - 2 : argTypes.length - 1;
  const resultIndices = [lastValueIndex];
  for (let index = 1; index < argTypes.length; index += 2) resultIndices.push(index);

  let type = argTypes[lastValueIndex]!;
  for (const index of resultIndices.slice(1)) {
    const union = unionTypes(type, argTypes[index]!);
    if (union === undefined) return { type: undefined, resultIndices };
    type = union;
  }
  return { type, resultIndices };
}

const IF_ERROR: FunctionSignature = {
  name: "IfError",
  minArgs: 2,
  maxArgs: Infinity,
  authoring: { parameters: ["value", "fallback"], repeatFrom: 0 },
  lazy: true,
  check(argTypes) {
    const fold = foldIfError(argTypes);
    const results = new Set(fold.resultIndices);
    return {
      returnType: fold.type ?? UnknownType,
      coercions: argTypes.map((type, index) =>
        fold.type !== undefined && results.has(index) ? coercionTo(type, fold.type) : undefined,
      ),
      preserveBlank: argTypes.map((_, index) => results.has(index)),
    };
  },
};

/** One argument rejected by the `Coalesce` type fold (indexes refer to the call's arguments). */
export type CoalesceIssue =
  | { readonly index: number; readonly kind: "ErrorTyped" }
  | {
      readonly index: number;
      readonly kind: "Mismatch";
      /** The running type the argument had to match, as upstream names it (`"Error"` after an Error first argument). */
      readonly expected: FormulaType | "Error";
      readonly provided: FormulaType;
    };

export interface CoalesceFold {
  /** The running type after the fold; `"Error"` when the first argument is Error-typed. */
  readonly type: FormulaType | "Error";
  /** Scalar arguments that are coerced to the running type at their position in the fold. */
  readonly coercions: readonly (CoercionTarget | undefined)[];
  readonly issues: readonly CoalesceIssue[];
}

/**
 * Upstream `CoalesceFunction.CheckTypesLatest` (PowerFxV1 rules): fold left to right. An Unknown
 * argument stands for upstream's Error type. A Blank argument is skipped, a Blank running type
 * takes the next argument's type, otherwise the running type becomes
 * `TryUnionWithCoerce(running, arg, coerceToLeftTypeOnly)` and an argument of a different scalar
 * type is coerced to it. Records and tables are adjusted to the final union by the binder.
 */
export function foldCoalesce(argTypes: readonly FormulaType[]): CoalesceFold {
  const first = argTypes[0];
  let type: FormulaType | "Error" =
    first === undefined || first.kind === "Unknown" ? "Error" : BlankType;
  const issues: CoalesceIssue[] = [];
  const coercions: (CoercionTarget | undefined)[] = [];
  argTypes.forEach((arg, index) => {
    coercions.push(undefined);
    if (arg.kind === "Unknown") {
      issues.push({ index, kind: "ErrorTyped" });
      return;
    }
    if (arg.kind === "Blank") return;
    if (type === "Error") {
      issues.push({ index, kind: "Mismatch", expected: "Error", provided: arg });
      return;
    }
    const union = unionTypes(type, arg);
    if (union === undefined) {
      issues.push({ index, kind: "Mismatch", expected: type, provided: arg });
      return;
    }
    if (type.kind !== "Blank") coercions[index] = coercionTo(arg, union);
    type = union;
  });
  return { type, coercions, issues };
}

/** `Coalesce(arg, ...)`: the first argument that is neither Blank nor empty text; later arguments are lazy. */
const COALESCE: FunctionSignature = {
  name: "Coalesce",
  minArgs: 1,
  maxArgs: Infinity,
  lazy: true,
  check(argTypes) {
    const fold = foldCoalesce(argTypes);
    return {
      returnType: fold.type === "Error" ? BlankType : fold.type,
      coercions: fold.coercions,
      preserveBlank: argTypes.map(() => true),
    };
  },
};

const BLANK: FunctionSignature = {
  name: "Blank",
  minArgs: 0,
  maxArgs: 0,
  lazy: false,
  check: () => ({ returnType: BlankType, coercions: [] }),
};

const IS_BLANK: FunctionSignature = {
  name: "IsBlank",
  minArgs: 1,
  maxArgs: 1,
  lazy: false,
  check: () => ({ returnType: BooleanType, coercions: [undefined] }),
};

const IS_BLANK_OR_ERROR: FunctionSignature = {
  name: "IsBlankOrError",
  minArgs: 1,
  maxArgs: 1,
  lazy: false,
  check: () => ({ returnType: BooleanType, coercions: [undefined] }),
};

const IS_EMPTY: FunctionSignature = {
  name: "IsEmpty",
  minArgs: 1,
  maxArgs: 1,
  lazy: false,
  check(argTypes) {
    const type = argTypes[0]!;
    return {
      returnType: BooleanType,
      coercions: [undefined],
      argumentTypeErrors:
        type.kind === "Blank" || type.kind === "Table"
          ? []
          : [{ index: 0, expected: tableType([]) }],
    };
  },
};

const LEN: FunctionSignature = {
  name: "Len",
  minArgs: 1,
  maxArgs: 1,
  lazy: false,
  check(argTypes, numberMode) {
    const type = argTypes[0]!;
    const accepted = ["Text", "Number", "Decimal", "Boolean", "Blank"].includes(type.kind);
    return {
      returnType: numberMode === "decimal" ? DecimalType : NumberType,
      coercions: [accepted ? "Text" : undefined],
      argumentTypeErrors: accepted ? [] : [{ index: 0, expected: TextType }],
      reportInvalidFunctionArguments: true,
    };
  },
};

const LOWER_UPPER = (name: "Lower" | "Upper"): FunctionSignature => ({
  name,
  minArgs: 1,
  maxArgs: 1,
  lazy: false,
  check(argTypes) {
    const type = argTypes[0]!;
    const accepted = ["Text", "Number", "Decimal", "Boolean", "Blank"].includes(type.kind);
    return {
      returnType: TextType,
      coercions: [accepted ? "Text" : undefined],
      argumentTypeErrors: accepted ? [] : [{ index: 0, expected: TextType }],
      reportInvalidFunctionArguments: true,
    };
  },
});

const SCALAR_MATH = (
  name: "Abs" | "Int" | "Trunc" | "Round" | "RoundDown" | "RoundUp",
): FunctionSignature => ({
  name,
  minArgs: name === "Abs" || name === "Int" || name === "Trunc" ? 1 : 2,
  maxArgs: name === "Abs" || name === "Int" ? 1 : 2,
  ...(name === "Round" ? { authoring: { parameters: ["number", "num_digits"] } } : {}),
  lazy: false,
  check(argTypes, numberMode) {
    const first = argTypes[0]!;
    const kind =
      first.kind === "Decimal" || (numberMode === "decimal" && first.kind !== "Number")
        ? "Decimal"
        : "Number";
    const result = kind === "Decimal" ? DecimalType : NumberType;
    const targets = argTypes.map((_, index) => (index === 0 ? result : NumberType));
    const accepted = (type: FormulaType) =>
      ["Number", "Decimal", "Text", "Boolean", "Blank"].includes(type.kind);
    return {
      returnType: result,
      coercions: argTypes.map((type, index) =>
        accepted(type) ? (index === 0 ? kind : "Number") : undefined,
      ),
      argumentTypeErrors: argTypes.flatMap((type, index) =>
        accepted(type) ? [] : [{ index, expected: targets[index]! }],
      ),
      reportInvalidFunctionArguments: true,
    };
  },
});

export const BUILTIN_SIGNATURES: readonly FunctionSignature[] = [
  IF,
  IF_ERROR,
  COALESCE,
  BLANK,
  IS_BLANK,
  IS_BLANK_OR_ERROR,
  IS_EMPTY,
  LEN,
  LOWER_UPPER("Lower"),
  LOWER_UPPER("Upper"),
  SCALAR_MATH("Abs"),
  SCALAR_MATH("Int"),
  SCALAR_MATH("Trunc"),
  SCALAR_MATH("Round"),
  SCALAR_MATH("RoundDown"),
  SCALAR_MATH("RoundUp"),
];
export const BUILTIN_FUNCTIONS: FunctionRegistry = createFunctionRegistry(BUILTIN_SIGNATURES);
