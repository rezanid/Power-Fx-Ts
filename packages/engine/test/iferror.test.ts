import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EvaluationBudgetExceeded } from "@powerfx-ts/interpreter";
import { Engine } from "../src/index.js";
import { replayRows } from "./reference-probe.js";

const sealedSystemCases = new Set([
  "IfError(1/0, AddColumns(FirstError, Foo, 1), Blank())",
  "IfError(1/0, AddColumns(AllErrors, Foo, 1), Blank())",
  "IfError(1/0, RenameColumns(AllErrors, Message, Msg), Blank())",
  "IfError(1/0, AddColumns(Table(FirstError), Extra, 1), Blank())",
  "IfError(1/0, With(FirstError, AddColumns(ThisRecord, Extra, 1)), Blank())",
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
    replayRows(
      engine,
      loadProbe(`iferror-review-v1-${mode}.tsv`).filter((row) => !sealedSystemCases.has(row.expr)),
    );
    replayRows(engine, loadProbe(`iferror-reverse-union-v1-${mode}.tsv`));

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
        if (checks === 6) throw reason;
      },
    };
    await expect(new Engine().evaluate("IfError(1 / 0, FirstError.Kind)", { signal })).rejects.toBe(
      reason,
    );
    expect(checks).toBe(6);
  });

  it("checks cancellation for each AllErrors entry before evaluating the replacement", async () => {
    const reason = new Error("cancel during error reification");
    let checks = 0;
    const signal = {
      get aborted() {
        return false;
      },
      throwIfAborted() {
        checks++;
        if (checks === 10) throw reason;
      },
    };
    await expect(
      new Engine().evaluate("IfError(1 / 0 + 2 / 0, FirstError.Kind)", { signal }),
    ).rejects.toBe(reason);
    expect(checks).toBe(10);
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

  it("preserves Error metadata for a Power overflow", async () => {
    const engine = new Engine();
    const result = await engine.evaluate('IfError(Float("1e200") ^ 2, FirstError, Blank())');
    expect(result.kind).toBe("value");
    if (result.kind !== "value" || result.value.kind !== "Record") {
      throw new Error("expected the reified Power error record");
    }
    const kind = result.value.fields.find((field) => field.name === "Kind")?.value;
    expect(kind?.kind).toBe("Number");
    if (kind?.kind !== "Number") throw new Error("expected the Numeric ErrorKind");
    expect(engine.formatNumber(kind.value)).toBe("24");
    expect(result.value.fields.find((field) => field.name === "Message")?.value).toEqual({
      kind: "Text",
      value: "Overflow",
    });
  });

  describe.each(["float", "decimal"] as const)(
    "IfError reverse-order empty-record union (%s)",
    (mode) => {
      const engine = new Engine({ numberMode: mode });
      const cases = [
        {
          expression: "IfError(1/0, With({e:FirstError}, IfError(1/0, {}, e)), Blank())",
          message: "Blank",
          kind: "Blank",
        },
        {
          expression: "IfError(1/0, With({e:FirstError}, IfError(1, {}, e)), Blank())",
          message: "Invalid operation: division by zero.",
          kind: "Number",
        },
      ] as const;

      it.each(cases)(
        "preserves the sealed Error schema when $expression selects its branch",
        async ({ expression, message, kind }) => {
          const checked = engine.check(expression);
          expect(checked.ok).toBe(true);
          expect(checked.type).toMatchObject({ kind: "Record", system: "Error" });

          const result = await engine.evaluate(expression);
          expect(result.kind).toBe("value");
          if (result.kind !== "value" || result.value.kind !== "Record") {
            throw new Error("expected the sealed Error record value");
          }

          const fields = new Map(result.value.fields.map((field) => [field.name, field.value]));
          expect([...fields.keys()]).toEqual(["Details", "Kind", "Message", "Observed", "Source"]);
          expect(fields.get("Details")?.kind).toBe("Blank");
          expect(fields.get("Observed")?.kind).toBe("Blank");
          expect(fields.get("Source")?.kind).toBe("Blank");
          if (kind === "Blank") {
            expect(fields.get("Kind")?.kind).toBe("Blank");
            expect(fields.get("Message")).toMatchObject({ kind: "Blank" });
          } else {
            const errorKind = fields.get("Kind");
            expect(errorKind?.kind).toBe("Number");
            if (errorKind?.kind !== "Number") throw new Error("expected Div0 ErrorKind");
            expect(engine.formatNumber(errorKind.value)).toBe("13");
            expect(fields.get("Message")).toEqual({ kind: "Text", value: message });
          }
        },
      );
    },
  );

  it("unions an empty record with the sealed Error result type", async () => {
    for (const expression of ["IfError(1/0, FirstError, {})", "IfError(1, FirstError, {})"]) {
      const checked = new Engine().check(expression);
      expect(checked.ok).toBe(true);
      expect(checked.type).toMatchObject({ kind: "Record", system: "Error" });
    }

    const blankDefault = await new Engine().evaluate("IfError(1, FirstError, {})");
    expect(blankDefault.kind).toBe("value");
    if (blankDefault.kind !== "value" || blankDefault.value.kind !== "Record") {
      throw new Error("expected the sealed Error record");
    }
    expect(blankDefault.value.fields.map((field) => [field.name, field.value.kind])).toEqual([
      ["Details", "Blank"],
      ["Kind", "Blank"],
      ["Message", "Blank"],
      ["Observed", "Blank"],
      ["Source", "Blank"],
    ]);
  });

  it("keeps projections available for sealed Error tables", async () => {
    const result = await new Engine().evaluate(
      "IfError(1/0, ShowColumns(Table(FirstError), Kind), Blank())",
    );
    expect(result.kind).toBe("value");
    if (result.kind !== "value") throw new Error("expected a projected table");
    expect(result.value.kind).toBe("Table");
    if (result.value.kind !== "Table" || result.value.rows[0]?.kind !== "Record") {
      throw new Error("expected one projected Error row");
    }
    expect(result.value.rows).toHaveLength(1);
    expect(result.value.rows[0].fields.map((field) => field.name)).toEqual(["Kind"]);
  });

  it("preserves the sealed Error row and ThisRecord identities", () => {
    const tableType = new Engine().check("IfError(1/0, Table(FirstError), Blank())").type;
    expect(tableType).toMatchObject({
      kind: "Table",
      row: { kind: "Record", system: "Error" },
    });
    if (tableType.kind !== "Table") throw new Error("expected a table type");
    expect(tableType.system).toBeUndefined();

    const withType = new Engine().check("IfError(1/0, With(FirstError, ThisRecord), Blank())").type;
    expect(withType).toMatchObject({ kind: "Record", system: "Error" });
  });
});
