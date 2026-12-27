import { describe, expect, it, vi } from "vitest";
import { defineSchema, NumberType } from "@powerfx-ts/core";
import { Engine } from "@powerfx-ts/engine";
import { PowerFxLanguageService, type DocumentSnapshot } from "../src/index.js";

const document = (text: string): DocumentSnapshot => ({ id: "formula", version: 7, text });

describe("schema-only diagnostics", () => {
  it.each(["float", "decimal"] as const)("matches Engine.check in %s mode", async (numberMode) => {
    const options = { numberMode, parse: { allowChaining: true } };
    const engine = new Engine(options);
    const service = new PowerFxLanguageService(options);
    const schema = defineSchema({ Price: NumberType }, "v1");
    const evaluate = vi.spyOn(Engine.prototype, "evaluate");
    const evaluateChecked = vi.spyOn(Engine.prototype, "evaluateChecked");
    try {
      for (const text of ["Price + 1", "Price + Missing", "Price +", "Text(Price)", "1; 2"]) {
        const expected = engine.check(text, { schema });
        const actual = await service.diagnostics({ document: document(text), schema });
        expect(actual).toEqual({
          documentId: "formula",
          documentVersion: 7,
          diagnostics: expected.diagnostics,
          unsupported: expected.unsupported,
          ok: expected.ok,
        });
      }
      expect(evaluate).not.toHaveBeenCalled();
      expect(evaluateChecked).not.toHaveBeenCalled();
    } finally {
      evaluate.mockRestore();
      evaluateChecked.mockRestore();
    }
  });

  it.each(["float", "decimal"] as const)(
    "preserves Round-family overload classifications in %s mode",
    async (numberMode) => {
      const options = { numberMode };
      const engine = new Engine(options);
      const service = new PowerFxLanguageService(options);
      const evaluate = vi.spyOn(Engine.prototype, "evaluate");
      const evaluateChecked = vi.spyOn(Engine.prototype, "evaluateChecked");
      try {
        for (const text of [
          "Round([1,2],0)",
          "If(true,Round([1],0),Round([2],0))",
          "Round([1],{a:1})",
          "Round([1],1e999)",
        ]) {
          const checked = engine.check(text);
          const result = await service.diagnostics({ document: document(text) });
          expect(result).toEqual({
            documentId: "formula",
            documentVersion: 7,
            diagnostics: checked.diagnostics,
            unsupported: checked.unsupported,
            ok: checked.ok,
          });
          if (text === "Round([1],{a:1})" || text === "Round([1],1e999)") {
            expect(result.diagnostics.length).toBeGreaterThan(0);
            expect(result.unsupported).toEqual([]);
          } else {
            expect(result.diagnostics).toEqual([]);
            expect(result.unsupported.length).toBeGreaterThan(0);
          }
        }
        expect(evaluate).not.toHaveBeenCalled();
        expect(evaluateChecked).not.toHaveBeenCalled();
      } finally {
        evaluate.mockRestore();
        evaluateChecked.mockRestore();
      }
    },
  );

  it.each(["float", "decimal"] as const)(
    "preserves nested Round-family diagnostics and recovery in %s mode",
    async (numberMode) => {
      const options = { numberMode };
      const engine = new Engine(options);
      const service = new PowerFxLanguageService(options);
      const invalid = [
        ["If(true,Round([1],{a:1}),0)", 3],
        ["If(true,RoundDown([1],{a:1}),0)", 3],
        ["If(true,RoundUp([1],{a:1}),0)", 3],
        ["If(true,If(true,Round([1],{a:1}),0),0)", 3],
        ["If(true,Round([1],{a:1}),Round([2],0))", 4],
      ] as const;
      for (const [text, diagnosticCount] of invalid) {
        const checked = engine.check(text);
        const result = await service.diagnostics({ document: document(text) });
        expect(result).toEqual({
          documentId: "formula",
          documentVersion: 7,
          diagnostics: checked.diagnostics,
          unsupported: checked.unsupported,
          ok: checked.ok,
        });
        expect(result.diagnostics).toHaveLength(diagnosticCount);
        expect(await engine.evaluate(text)).toMatchObject({ kind: "invalid" });
      }

      for (const text of [
        "If(true,Round([1],0),Round([2],0))",
        "If(true,RoundDown([1],0),RoundDown([2],0))",
        "If(true,RoundUp([1],0),RoundUp([2],0))",
      ]) {
        const checked = engine.check(text);
        const result = await service.diagnostics({ document: document(text) });
        expect(result).toEqual({
          documentId: "formula",
          documentVersion: 7,
          diagnostics: checked.diagnostics,
          unsupported: checked.unsupported,
          ok: checked.ok,
        });
        expect(result.diagnostics).toEqual([]);
        expect(result.unsupported.length).toBeGreaterThan(0);
        expect(await engine.evaluate(text)).toMatchObject({ kind: "unsupported" });
      }
    },
  );

  it("reports invalid source separately from unsupported features", async () => {
    const service = new PowerFxLanguageService();
    const invalid = await service.diagnostics({ document: document("1 +") });
    const unsupported = await service.diagnostics({ document: document("Text(1)") });
    expect(invalid.diagnostics.some((diagnostic) => diagnostic.severity === "error")).toBe(true);
    expect(invalid.unsupported).toEqual([]);
    expect(unsupported.unsupported.length).toBeGreaterThan(0);
    expect(unsupported.ok).toBe(false);
  });

  it.each(["float", "decimal"] as const)(
    "reports grouped Self/Parent access and malformed special syntax in %s mode",
    async (numberMode) => {
      const options = { numberMode, parse: { allowChaining: true } };
      const engine = new Engine(options);
      const service = new PowerFxLanguageService(options);
      const checkThroughService = async (text: string) => {
        const checked = engine.check(text);
        const result = await service.diagnostics({ document: document(text) });
        expect(result).toEqual({
          documentId: "formula",
          documentVersion: 7,
          diagnostics: checked.diagnostics,
          unsupported: checked.unsupported,
          ok: checked.ok,
        });
        return result;
      };
      const grouped = [
        ["(Self).Width", "Self control access"],
        ["(((Self))).Width", "Self control access"],
        ["((Self).Width).Height", "Self control access"],
        ["(Parent).Value", "Parent control access"],
        ["(((Parent))).Value", "Parent control access"],
        ["((Parent).Value).Name", "Parent control access"],
      ];
      for (const [text, feature] of grouped) {
        const result = await checkThroughService(text);
        expect(result.diagnostics, `${numberMode}: ${text}`).toEqual([]);
        expect(
          result.unsupported.map((item) => item.feature),
          `${numberMode}: ${text}`,
        ).toEqual([feature]);
        expect(result.ok, `${numberMode}: ${text}`).toBe(false);
      }

      for (const text of [
        "{Self:1}",
        "{Parent:1}",
        "With({Self:1}, Self)",
        "With({Parent:1}, Parent)",
        "With({x:{Self:1}}, x)",
        "With({x:{Parent:1}}, x)",
        "record.Self",
        "record.Parent",
        "((Self)).",
        "((Parent)).",
        "{Self:1]; 2",
      ]) {
        const result = await checkThroughService(text);
        expect(result.diagnostics.length, `${numberMode}: ${text}`).toBeGreaterThan(0);
        expect(result.unsupported, `${numberMode}: ${text}`).toEqual([]);
        expect(result.ok, `${numberMode}: ${text}`).toBe(false);
      }

      for (const text of [
        "{Self:1}; 2",
        "{Parent:1}; 2",
        "With({Self:1}, Self); 2",
        "With({Parent:1}, Parent); 2",
        "With({x:{Self:1}}, x); 2",
        "With({x:{Parent:1}}, x); 2",
        "record.Self; 2",
        "record.Parent; 2",
      ]) {
        const result = await checkThroughService(text);
        expect(result.diagnostics.length, `${numberMode}: ${text}`).toBeGreaterThan(0);
        expect(
          result.unsupported.map((item) => item.feature),
          `${numberMode}: ${text}`,
        ).toEqual(["Expression chaining"]);
        expect(result.ok, `${numberMode}: ${text}`).toBe(false);
      }

      const chain = await checkThroughService("1; +");
      expect(chain.diagnostics.length).toBeGreaterThan(0);
      expect(chain.unsupported.map((item) => item.feature)).toEqual(["Expression chaining"]);
    },
  );
});

describe("signature help", () => {
  const service = new PowerFxLanguageService();

  it.each([
    ["Round(", "Round", 0, 0],
    ["Round(1,", "Round", 1, 1],
    ["Round(1,2,", "Round", 2, null],
    ["IfError(1,2,3,", "IfError", 3, 1],
    ["IfError(Round(1,", "Round", 1, 1],
    ["IfError(Round(1,2),", "IfError", 1, 1],
    ['IfError("a,b",', "IfError", 1, 1],
    ["IfError({a:1,b:2}, [1,2],", "IfError", 2, 0],
    ["IfError(Other(1,2),", "IfError", 1, 1],
    ["IfError({a: Round(1,", "Round", 1, 1],
    ["IfError(Round({a:1), 2", "IfError", 1, 1],
    ["IfError(Round([1), 2", "IfError", 1, 1],
    ["IfError({a 1, 2", "IfError", 1, 1],
    ["IfError(Round({a:1", "Round", 0, 0],
    ["IfError(Round({a:1), Round(", "Round", 0, 0],
    ["Round(1+)", "Round", 0, 0],
    ["IfError(1,,Round(", "Round", 0, 0],
    ['IfError(\r\n"😀",', "IfError", 1, 1],
    ["IfError(1 +", "IfError", 0, 0],
  ])("%s", async (text, name, activeArgument, activeParameter) => {
    const result = await service.signatureHelp({ document: document(text) }, text.length);
    expect(result).toMatchObject({
      documentId: "formula",
      documentVersion: 7,
      activeArgument,
      activeParameter,
      signature: { name },
    });
  });

  it("uses recovered call boundaries after a missing record delimiter", async () => {
    const text = "Round({a:1)";
    expect(
      await service.signatureHelp({ document: document(text) }, text.length - 1),
    ).toMatchObject({ signature: { name: "Round" }, activeArgument: 0 });
    expect(await service.signatureHelp({ document: document(text) }, text.length)).toBeNull();
  });

  it("handles wide calls without exceeding the JavaScript argument limit", async () => {
    const text = "IfError(" + "1,".repeat(150_000);
    expect(await service.signatureHelp({ document: document(text) }, text.length)).toMatchObject({
      signature: { name: "IfError" },
      activeArgument: 150_000,
      activeParameter: 0,
    });
  });

  it("uses shared arity and parameter structure", async () => {
    expect((await service.signatureHelp({ document: document("Round(") }, 6))?.signature).toEqual({
      name: "Round",
      minArgs: 2,
      maxArgs: 2,
      parameters: ["number", "num_digits"],
    });

    expect((await service.signatureHelp({ document: document("IfError(") }, 8))?.signature).toEqual(
      {
        name: "IfError",
        minArgs: 2,
        maxArgs: null,
        parameters: ["value", "fallback"],
        repeatFrom: 0,
      },
    );
  });

  it("does not expose mutable shared signature metadata", async () => {
    const request = { document: document("Round(") };
    const first = await service.signatureHelp(request, 6);
    if (first === null) throw new Error("Expected signature help");
    const parameters = first.signature.parameters as string[];
    parameters[0] = "changed";
    expect((await service.signatureHelp(request, 6))?.signature.parameters[0]).toBe("number");
  });

  it("handles cursor boundaries and rejects invalid offsets", async () => {
    const text = 'Round("😀", 2)';
    const request = { document: document(text) };
    expect(await service.signatureHelp(request, 0)).toBeNull();
    expect(await service.signatureHelp(request, 5)).toBeNull();
    expect(await service.signatureHelp(request, 6)).toMatchObject({ activeArgument: 0 });
    expect(await service.signatureHelp(request, 8)).toMatchObject({ activeArgument: 0 });
    expect(await service.signatureHelp(request, text.length)).toBeNull();
    for (const offset of [-1, text.length + 1, 1.5, NaN]) {
      await expect(service.signatureHelp(request, offset)).rejects.toThrow(RangeError);
    }
  });

  it("does not mistake strings or comments for calls", async () => {
    for (const text of ['"Round(1,"', "/* IfError( */ 1"]) {
      expect(await service.signatureHelp({ document: document(text) }, text.length)).toBeNull();
    }
  });

  it("observes cancellation before either operation", async () => {
    const reason = new Error("cancelled");
    const request = { document: document("Round("), signal: { aborted: true, reason } };
    await expect(service.diagnostics(request)).rejects.toBe(reason);
    await expect(service.signatureHelp(request, 6)).rejects.toBe(reason);
  });
});
