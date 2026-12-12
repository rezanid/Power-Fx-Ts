import type { BoundNode, FormulaType } from "@powerfx-ts/core";
import type { Numerics } from "../numeric/backend.js";
import type { BlankValue, ErrorValue, FormulaValue, RecordValue } from "../values/values.js";

/** Structural subset of `AbortSignal`, so the interpreter needs neither DOM nor Node typings. */
export interface CancellationSignal {
  readonly aborted: boolean;
  throwIfAborted(): void;
}

/** Host-supplied limits and services for one evaluation. No ambient globals are read. */
export interface EvaluationOptions {
  readonly numerics: Numerics;
  /** Validated runtime values of schema variables, by name. */
  readonly variables?: ReadonlyMap<string, FormulaValue>;
  /** Checked at every node; evaluation throws the signal's reason when aborted. */
  readonly signal?: CancellationSignal;
  /** Maximum number of nodes evaluated; exceeding it throws `EvaluationBudgetExceeded`. */
  readonly maxSteps?: number;
}

export class EvaluationBudgetExceeded extends Error {
  constructor() {
    super("The evaluation step budget was exceeded.");
    this.name = "EvaluationBudgetExceeded";
  }
}

/**
 * Raised when evaluation reaches a construct whose behavior depends on something this engine does
 * not implement and that is only known at run time (a locale name held in a variable). The engine
 * reports it as `unsupported`, never as a formula error.
 */
export class RuntimeUnsupportedError extends Error {
  constructor(
    readonly feature: string,
    readonly node: BoundNode,
  ) {
    super(`Unsupported at run time: ${feature}`);
    this.name = "RuntimeUnsupportedError";
  }
}

/** Services a function implementation may use. Arguments are passed unevaluated. */
export interface EvaluationContext {
  readonly numerics: Numerics;
  checkCancellation(): void;
  evaluate(node: BoundNode): FormulaValue;
  withScope<T>(id: number, value: RecordValue | BlankValue | ErrorValue, run: () => T): T;
}

export type FunctionImplementation = (
  args: readonly BoundNode[],
  context: EvaluationContext,
  returnType: FormulaType,
  scopeId?: number,
) => FormulaValue;
