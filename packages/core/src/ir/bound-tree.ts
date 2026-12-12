import type { Span } from "../text/span.js";
import type { FormulaType } from "../types/formula-type.js";
import type { ConformPlan } from "../types/union.js";

/** Scalar types an operand can be implicitly converted to. */
export type CoercionTarget = "Number" | "Decimal" | "Text" | "Boolean";

/** Numeric kind an arithmetic or comparison operator works in (`Number` is float). */
export type NumericKind = "Number" | "Decimal";

export type BoundUnaryOperator = "Negate" | "Not" | "Percent";
export type BoundBinaryOperator =
  | "Add"
  | "Sub"
  | "Mul"
  | "Div"
  | "Power"
  | "Concat"
  | "And"
  | "Or"
  | "Eq"
  | "Neq"
  | "Lt"
  | "LtEq"
  | "Gt"
  | "GtEq";

interface BoundBase {
  readonly span: Span;
  readonly type: FormulaType;
}

/**
 * Typed, coercion-explicit tree produced by the binder and consumed by the evaluator.
 * Operand coercions are materialised as `Coerce` nodes so evaluation never re-derives typing rules.
 */
export type BoundNode =
  | (BoundBase & { readonly kind: "NumberLiteral"; readonly text: string })
  | (BoundBase & { readonly kind: "TextLiteral"; readonly value: string })
  | (BoundBase & { readonly kind: "BooleanLiteral"; readonly value: boolean })
  | (BoundBase & {
      readonly kind: "Unary";
      readonly op: BoundUnaryOperator;
      readonly operand: BoundNode;
    })
  | (BoundBase & {
      readonly kind: "Binary";
      readonly op: BoundBinaryOperator;
      /** Numeric kind both operands are coerced to at evaluation; set for arithmetic and ordering. */
      readonly numeric?: NumericKind;
      readonly left: BoundNode;
      readonly right: BoundNode;
    })
  | (BoundBase & {
      readonly kind: "Coerce";
      readonly to: CoercionTarget;
      readonly operand: BoundNode;
      /** Blank operands stay Blank instead of becoming the target's zero value. */
      readonly preserveBlank?: boolean;
      /** Empty text becomes Blank (not the target's zero value) for a non-Text target; `Coalesce`. */
      readonly emptyTextAsBlank?: boolean;
    })
  /** `Decimal(x[, locale])` / `Float(x[, locale])` / `Value`: explicit conversion; Blank and empty text stay Blank. */
  | (BoundBase & {
      readonly kind: "ConvertNumber";
      readonly to: NumericKind;
      readonly operand: BoundNode;
      /** Optional locale (Text or Blank) selecting the culture used to parse text. */
      readonly locale?: BoundNode;
    })
  /**
   * Rebuilds a record or table value as the union type of `If` results and table rows: fields
   * follow the target order, absent fields become Blank, and mismatched scalar fields coerce
   * (Blank, error and rows that are errors pass through unchanged).
   */
  | (BoundBase & {
      readonly kind: "Conform";
      readonly operand: BoundNode;
      readonly plan: ConformPlan;
      /** Empty text in a coerced scalar field becomes Blank instead of the target's zero value. */
      readonly emptyTextAsBlank?: boolean;
    })
  | (BoundBase & {
      readonly kind: "Call";
      readonly fn: string;
      readonly args: readonly BoundNode[];
      /** Scope used by `IfError` replacement arguments. */
      readonly scopeId?: number;
    })
  /** Reference to a schema variable; the evaluator reads it from the supplied runtime values. */
  | (BoundBase & { readonly kind: "Variable"; readonly name: string })
  | (BoundBase & {
      readonly kind: "FieldAccess";
      readonly record: BoundNode;
      readonly field: string;
    })
  /** Record literal; fields are evaluated in order and errors are stored in the field. */
  | (BoundBase & {
      readonly kind: "Record";
      readonly fields: readonly { readonly name: string; readonly value: BoundNode }[];
    })
  /**
   * `With(scope, body)`: evaluates `scope`, then `body` with that record's fields bound as
   * `Local`s of `scopeId`. A Blank scope gives Blank without evaluating `body`.
   */
  | (BoundBase & {
      readonly kind: "With";
      readonly scopeId: number;
      readonly scope: BoundNode;
      readonly body: BoundNode;
    })
  /** Field of the enclosing `With` scope identified by `scopeId` (unique per `With` node). */
  | (BoundBase & { readonly kind: "Local"; readonly scopeId: number; readonly name: string })
  /** The whole row-scope value (`ThisRecord` or an `As` alias) of the scope `scopeId`. */
  | (BoundBase & { readonly kind: "ScopeRecord"; readonly scopeId: number })
  /**
   * Table construction (literal or `Table(...)`). `row` items contribute one row (a record, or an
   * untyped Blank that becomes a Blank row); `rows` items are tables whose rows are spliced in.
   * Rows are conformed to the table's row type, filling missing fields with Blank.
   */
  | (BoundBase & {
      readonly kind: "Table";
      readonly items: readonly { readonly shape: "row" | "rows"; readonly value: BoundNode }[];
    })
  /** `DropColumns(source, name, ...)`; names are bound identifiers, not evaluated expressions. */
  | (BoundBase & {
      readonly kind: "DropColumns";
      readonly source: BoundNode;
      readonly columns: readonly string[];
    })
  /** `ShowColumns(source, name, ...)`; names are bound identifiers, not evaluated expressions. */
  | (BoundBase & {
      readonly kind: "ShowColumns";
      readonly source: BoundNode;
      readonly columns: readonly string[];
    })
  /** `RenameColumns(source, oldName, newName, ...)`; names are syntax-bound identifiers. */
  | (BoundBase & {
      readonly kind: "RenameColumns";
      readonly source: BoundNode;
      readonly renames: readonly {
        readonly oldName: string;
        readonly newName: string;
      }[];
    })
  /**
   * `AddColumns(source, name, expression, ...)`: each expression is bound to the original row
   * scope. Added fields are output only and are not visible to later expressions in the call.
   */
  | (BoundBase & {
      readonly kind: "AddColumns";
      readonly scopeId: number;
      readonly source: BoundNode;
      readonly additions: readonly {
        readonly name: string;
        readonly expression: BoundNode;
      }[];
    })
  /**
   * `Filter(source, predicate)`: evaluates `predicate` once per row with that row bound as the
   * scope `scopeId`. A Blank source gives Blank; an Error predicate yields an error row.
   */
  | (BoundBase & {
      readonly kind: "Filter";
      readonly scopeId: number;
      readonly source: BoundNode;
      readonly predicate: BoundNode;
    })
  /** `First`/`Last`: a selected row, or Blank for an empty or Blank table. */
  | (BoundBase & { readonly kind: "First" | "Last"; readonly source: BoundNode })
  /** Source and Float-coerced count are eager; selection preserves the source table's schema. */
  | (BoundBase & {
      readonly kind: "FirstN" | "LastN";
      readonly source: BoundNode;
      readonly count: BoundNode;
    })
  /** `CountRows(source)`: Blank source gives 0; the first error row is returned. */
  | (BoundBase & { readonly kind: "CountRows"; readonly source: BoundNode })
  /**
   * `LookUp(source, predicate[, projection])`: evaluates `predicate` for every row in the scope
   * `scopeId` (upstream does not short-circuit), then yields the first row, or `projection`
   * evaluated in that row's scope. No row gives Blank.
   */
  | (BoundBase & {
      readonly kind: "LookUp";
      readonly scopeId: number;
      readonly source: BoundNode;
      readonly predicate: BoundNode;
      readonly projection: BoundNode | undefined;
    })
  /** Placeholder for an expression that failed to bind; never evaluated. */
  | (BoundBase & {
      readonly kind: "Invalid";
      /** An out-of-range numeric literal: the only node that carries the type Error (see the binder). */
      readonly errorTyped?: true;
    });
