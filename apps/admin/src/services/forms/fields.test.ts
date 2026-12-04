import { describe, expect, it } from "vitest";
import {
  formReader,
  readChoice,
  readFlag,
  readNullableNumber,
  readNullableText,
  readNumber,
  readRing,
  readRows,
  rowIndices,
} from "@/services/forms/fields";
import { formatRing, describeRing } from "@/services/forms/ring";
import { humanizePath, ringCollapse, toFieldErrors, fieldId } from "@/services/forms/issues";

function form(entries: Record<string, string>) {
  const data = new FormData();

  for (const [name, value] of Object.entries(entries)) {
    data.append(name, value);
  }

  return formReader(data);
}

describe("scalar readers", () => {
  it("coerces numbers: blank → undefined/null, garbage → NaN, decimal comma accepted", () => {
    const f = form({ a: " 12 ", b: "", c: "12abc", d: "-3,5", e: "1e3", f: "-" });

    expect(readNumber(f, "a")).toBe(12);
    expect(readNumber(f, "b")).toBeUndefined();
    expect(readNullableNumber(f, "b")).toBeNull();
    expect(readNumber(f, "c")).toBeNaN();
    expect(readNumber(f, "d")).toBe(-3.5);
    expect(readNumber(f, "e")).toBe(1000);
    expect(readNumber(f, "f")).toBeNaN();
    expect(readNumber(f, "missing")).toBeUndefined();
  });

  it("turns blank optional text and choices into null/undefined", () => {
    const f = form({ note: "   ", title: " Despot ", tone: "" });

    expect(readNullableText(f, "note")).toBeNull();
    expect(readNullableText(f, "title")).toBe("Despot");
    expect(readChoice(f, "tone")).toBeUndefined();
  });

  it("reads checkboxes by presence", () => {
    expect(readFlag(form({ notUnderRule: "on" }), "notUnderRule")).toBe(true);
    expect(readFlag(form({}), "notUnderRule")).toBe(false);
  });
});

describe("repeater rows", () => {
  it("finds rows by marker or field and compacts gaps in order", () => {
    const f = form({ "facts.4": "d", "facts.0": "a", "facts.2._row": "", "facts.2": "c", "factsX.1": "no" });

    expect(rowIndices(f, "facts")).toEqual([0, 2, 4]);
    expect(readRows(f, "facts", (row) => f.get(row))).toEqual(["a", "c", "d"]);
  });

  it("keeps an empty row that only has its marker", () => {
    const f = form({ "generations.0._row": "", "generations.0.0.from": "x", "generations.1._row": "" });

    expect(readRows(f, "generations", (generation) => readRows(f, generation, (group) => f.get(`${group}.from`)))).toEqual([["x"], []]);
  });
});

describe("rings", () => {
  it("parses JSON, honours clear, and reports bad JSON on the field", () => {
    expect(readRing(form({ border: "[[1,2],[3,4],[5,6]]" }), "border").value).toEqual([[1, 2], [3, 4], [5, 6]]);
    expect(readRing(form({ border: "[[1,2]]", "border.clear": "on" }), "border")).toEqual({ value: null, issue: null });
    expect(readRing(form({ border: "  " }), "border").value).toBeNull();
    expect(readRing(form({ border: "[[1,2]," }), "border").issue?.path).toBe("border");
  });

  it("describes ring text for the live hint", () => {
    expect(describeRing("")).toEqual({ kind: "empty" });
    expect(describeRing("[[1,2],[3,4],[5,6]]")).toEqual({ kind: "ok", points: 3 });
    expect(describeRing("[[1,2]]")).toMatchObject({ kind: "invalid" });
    expect(describeRing("[[1,2],[3,4],[500,6]]")).toMatchObject({ kind: "invalid", message: expect.stringMatching(/^point 3/) });
    expect(describeRing("{")).toEqual({ kind: "invalid", message: "Not valid JSON" });
  });

  it("formats one pair per line and round-trips", () => {
    const text = formatRing([[17.381, 43.782], [17.393, 43.857], [17.459, 43.845]]);

    expect(text.split("\n")).toHaveLength(5);
    expect(JSON.parse(text)).toEqual([[17.381, 43.782], [17.393, 43.857], [17.459, 43.845]]);
    expect(formatRing(null)).toBe("");
  });
});

describe("issue helpers", () => {
  it("keeps the first message per path and collapses ring paths", () => {
    const errors = toFieldErrors(
      [
        { path: "border", message: "Not valid JSON" },
        { path: "border", message: "Required" },
        { path: "kosovo.3.1", message: "Too big" },
        { path: "events.2.text", message: "Required" },
      ],
      { border: ringCollapse, kosovo: ringCollapse },
    );

    expect(errors).toEqual({ border: "Not valid JSON", kosovo: "Point 4 latitude: Too big", "events.2.text": "Required" });
  });

  it("humanizes paths and builds safe ids", () => {
    expect(humanizePath("events.2.text")).toBe("Events, row 3, text");
    expect(humanizePath("startYear")).toBe("Start year");
    expect(humanizePath("")).toBe("Form");
    expect(humanizePath("translations.sr.events.0.text")).toBe("Serbian events, row 1, text");
    expect(fieldId("generations.0.1.people.2")).toBe("f-generations-0-1-people-2");
  });
});
