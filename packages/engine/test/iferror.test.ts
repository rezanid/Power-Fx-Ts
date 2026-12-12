import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EvaluationBudgetExceeded } from "@powerfx-ts/interpreter";
import { Engine } from "../src/index.js";
import { replayRows } from "./reference-probe.js";

const sealedSystemCases = new Set([
  "IfError(1/0, AddColumns(FirstError, Foo, 1), Blank())",
  "IfError(1/0, AddColumns(AllErrors, Foo, 1), Blank())",
  "IfError(1/0, RenameColumns(AllErrors, Message, Msg), Blank())",
]);

const loadProbe = (file: string) =>
  readFileSync(new URL(`../../../docs/research/iferror-probes/${file}`, import.meta.url), "utf8")
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => {
      const [expr = "", type = "", result = ""] = line.split("\t");
      return { expr, type, result: result.replace(/\\u0027/gi, "'") };
    });

describe.each(["float", "decimal"] as const)(
  "IfError matches the pinned reference (%s)",
  (mode) => {
    const engine = new Engine({ numberMode: mode });
    const rows = loadProbe(`reference-v1-${mode}.tsv`);
    replayRows(
      engine,
      rows.filter((row) => !sealedSystemCases.has(row.expr)),
    );
    replayRows(engine, loadProbe(`iferror-runtime-message-v1-${mode}.tsv`));

    for (const expression of sealedSystemCases) {
      it(`keeps unsupported sealed-system transformation explicit: ${expression}`, async () => {
        const result = await engine.evaluate(expression);
        expect(result.kind).toBe("unsupported");
        if (result.kind === "unsupported") {
          expect(result.features.some((feature) => feature.feature.includes("sealed Error"))).toBe(
            true,
          );
        }
      });
    }
  },
);

describe("IfError evaluation contract", () => {
  it("does not evaluate a skipped replacement", async () => {
    const engine = new Engine({ maxSteps: 2 });
    const result = await engine.evaluate("IfError(1, 1 / 0)");
    expect(result.kind).toBe("value");
    if (result.kind === "value") expect(result.value).toMatchObject({ kind: "Number" });

    await expect(new Engine({ maxSteps: 1 }).evaluate("IfError(1, 1 / 0)")).rejects.toBeInstanceOf(
      EvaluationBudgetExceeded,
    );
  });

  it("charges every reached value and replacement node to the evaluation budget", async () => {
    const formula = "IfError(1 / 0, FirstError.Kind)";
    expect(await new Engine({ maxSteps: 6 }).evaluate(formula)).toMatchObject({ kind: "value" });
    await expect(new Engine({ maxSteps: 5 }).evaluate(formula)).rejects.toBeInstanceOf(
      EvaluationBudgetExceeded,
    );
  });

  it("checks cancellation while evaluating a replacement", async () => {
    const reason = new Error("cancelled");
    let checks = 0;
    const signal = {
      get aborted() {
        return false;
      },
      throwIfAborted() {
        checks++;
        if (checks === 5) throw reason;
      },
    };
    await expect(new Engine().evaluate("IfError(1 / 0, FirstError.Kind)", { signal })).rejects.toBe(
      reason,
    );
    expect(checks).toBe(5);
  });

  it("returns an error from a replacement without catching it again", async () => {
    const result = await new Engine().evaluate("IfError(1 / 0, 1 / 0, 9)");
    expect(result.kind).toBe("value");
    if (result.kind === "value") {
      expect(result.value.kind).toBe("Error");
      if (result.value.kind === "Error") {
        expect(result.value.errors[0]?.kind).toBe("Div0");
        expect(result.value.errors[0]?.message).toBe("Invalid operation: division by zero.");
      }
    }
  });

  it("builds immutable FirstError and AllErrors values", async () => {
    const result = await new Engine().evaluate(
      'IfError(1 / 0 + Value("bad"), {first: FirstError, all: AllErrors}, Blank())',
    );
    expect(result.kind).toBe("value");
    if (result.kind !== "value" || result.value.kind !== "Record") {
      throw new Error("expected an error-scope record");
    }

    const first = result.value.fields.find((field) => field.name === "first")?.value;
    const all = result.value.fields.find((field) => field.name === "all")?.value;
    expect(first?.kind).toBe("Record");
    expect(all?.kind).toBe("Table");
    if (first?.kind !== "Record" || all?.kind !== "Table") throw new Error("invalid error scope");
    expect(first.fields.find((field) => field.name === "Kind")?.value).toMatchObject({
      kind: "Number",
    });
    expect(all.rows).toHaveLength(2);
    const messages = all.rows.map((row) =>
      row.kind === "Record"
        ? row.fields.find((field) => field.name === "Message")?.value
        : undefined,
    );
    expect(messages).toEqual([
      { kind: "Text", value: "Invalid operation: division by zero." },
      { kind: "Text", value: "The value 'bad' cannot be converted to a number." },
    ]);
    expect(Object.isFrozen(first)).toBe(true);
    expect(Object.isFrozen(first.fields)).toBe(true);
    expect(Object.isFrozen(all)).toBe(true);
    expect(Object.isFrozen(all.rows)).toBe(true);
  });
});
