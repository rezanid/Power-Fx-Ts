import {
  BUILTIN_FUNCTIONS,
  isTrivia,
  parse,
  type Diagnostic,
  type ExpressionNode,
  type FunctionSignature,
  type Schema,
  type Span,
  type TokenKind,
  type UnsupportedFeature,
} from "@powerfx-ts/core";
import { Engine, type EngineOptions } from "@powerfx-ts/engine";

export interface DocumentSnapshot {
  readonly id: string;
  readonly version: number;
  readonly text: string;
}

export interface ServiceRequest {
  readonly document: DocumentSnapshot;
  readonly schema?: Schema;
  readonly signal?: { readonly aborted: boolean; readonly reason?: unknown };
}

export interface DiagnosticsResult {
  readonly documentId: string;
  readonly documentVersion: number;
  readonly diagnostics: readonly Diagnostic[];
  readonly unsupported: readonly UnsupportedFeature[];
  readonly ok: boolean;
}

export interface SignatureHelp {
  readonly documentId: string;
  readonly documentVersion: number;
  /** Source from the function name through the cursor, not the complete call. */
  readonly callSpan: Span;
  /** Zero-based argument index, including arguments beyond the maximum arity. */
  readonly activeArgument: number;
  /** Index into parameters, or null when the active argument has no corresponding parameter. */
  readonly activeParameter: number | null;
  readonly signature: {
    readonly name: string;
    readonly minArgs: number;
    /** Null denotes an unbounded maximum, for serialization. */
    readonly maxArgs: number | null;
    readonly parameters: readonly string[];
    readonly repeatFrom?: number;
  };
}

interface Frame {
  readonly kind: "ParenOpen" | "BraceOpen" | "BracketOpen";
  readonly start: number;
  readonly signature?: FunctionSignature;
  arguments: number;
}

function callLocations(root: ExpressionNode): { calls: Set<number>; errors: Span[] } {
  const calls = new Set<number>();
  const errors: Span[] = [];
  const pending = [root];
  while (pending.length > 0) {
    const node = pending.pop()!;
    switch (node.kind) {
      case "Call":
        calls.add(node.callee.span.start);
        pending.push(...node.args);
        break;
      case "Binary":
        pending.push(node.left, node.right);
        break;
      case "Unary":
        pending.push(node.operand);
        break;
      case "DottedName":
      case "As":
        pending.push(node.left);
        break;
      case "Group":
        pending.push(node.expression);
        break;
      case "Record":
        node.fields.forEach((field) => pending.push(field.value));
        break;
      case "Table":
      case "Chain":
        node.items.forEach((item) => pending.push(item));
        break;
      case "Error":
        errors.push(node.span);
        node.operands?.forEach((operand) => pending.push(operand));
        break;
    }
  }
  return { calls, errors };
}

function checkCancelled(request: ServiceRequest): void {
  if (request.signal?.aborted === true) {
    throw request.signal.reason ?? new Error("Operation cancelled");
  }
}

/**
 * Editor-neutral, schema-only authoring. Offsets and spans use UTF-16 code units; spans are
 * half-open. The cursor may be anywhere from zero through text.length, inclusive.
 */
export class PowerFxLanguageService {
  private readonly engine: Engine;

  constructor(private readonly options: EngineOptions = {}) {
    this.engine = new Engine(options);
  }

  async diagnostics(request: ServiceRequest): Promise<DiagnosticsResult> {
    checkCancelled(request);
    const result = this.engine.check(
      request.document.text,
      request.schema === undefined ? {} : { schema: request.schema },
    );
    checkCancelled(request);
    return {
      documentId: request.document.id,
      documentVersion: request.document.version,
      diagnostics: result.diagnostics,
      unsupported: result.unsupported,
      ok: result.ok,
    };
  }

  async signatureHelp(request: ServiceRequest, offset: number): Promise<SignatureHelp | null> {
    checkCancelled(request);
    const { document } = request;
    if (!Number.isInteger(offset) || offset < 0 || offset > document.text.length) {
      throw new RangeError("Offset must be an integer within the document.");
    }

    const parsed = parse(document.text, {
      ...this.options.parse,
      numberMode: this.engine.numberMode,
    });
    const locations = callLocations(parsed.root);
    const frames: Frame[] = [];
    let previous: (typeof parsed.tokens)[number] | undefined;
    const closeToOpen: Partial<Record<TokenKind, Frame["kind"]>> = {
      ParenClose: "ParenOpen",
      BraceClose: "BraceOpen",
      BracketClose: "BracketOpen",
    };
    for (const token of parsed.tokens) {
      if (token.span.end > offset || token.kind === "Eof") break;
      if (isTrivia(token.kind)) continue;
      if (
        token.kind === "ParenOpen" ||
        token.kind === "BraceOpen" ||
        token.kind === "BracketOpen"
      ) {
        const signature =
          token.kind === "ParenOpen" &&
          previous?.kind === "Ident" &&
          (locations.calls.has(previous.span.start) ||
            locations.errors.some(
              (span) => span.start <= previous!.span.start && previous!.span.end <= span.end,
            ))
            ? BUILTIN_FUNCTIONS.get(previous.value ?? previous.text)
            : undefined;
        frames.push({
          kind: token.kind,
          start: signature === undefined ? token.span.start : previous!.span.start,
          ...(signature === undefined ? {} : { signature }),
          arguments: 0,
        });
      } else if (token.kind === "Comma") {
        const frame = frames.at(-1);
        if (frame !== undefined && frame.kind === "ParenOpen") frame.arguments++;
      } else if (closeToOpen[token.kind] !== undefined) {
        if (frames.at(-1)?.kind === closeToOpen[token.kind]) frames.pop();
      }
      previous = token;
    }
    checkCancelled(request);
    const frame = [...frames]
      .reverse()
      .find((candidate) => candidate.signature?.authoring !== undefined);
    if (frame?.signature?.authoring === undefined) return null;
    const { signature } = frame;
    const authoring = signature.authoring!;
    const { parameters, repeatFrom } = authoring;
    const activeParameter =
      frame.arguments < parameters.length
        ? frame.arguments
        : repeatFrom === undefined
          ? null
          : repeatFrom + ((frame.arguments - repeatFrom) % (parameters.length - repeatFrom));
    return {
      documentId: document.id,
      documentVersion: document.version,
      callSpan: { start: frame.start, end: offset },
      activeArgument: frame.arguments,
      activeParameter,
      signature: {
        name: signature.name,
        minArgs: signature.minArgs,
        maxArgs: Number.isFinite(signature.maxArgs) ? signature.maxArgs : null,
        parameters: [...parameters],
        ...(repeatFrom === undefined ? {} : { repeatFrom }),
      },
    };
  }
}

export const PACKAGE_NAME = "@powerfx-ts/language-service";
