import { describe, expect, it } from "vitest";
import { battleDraft, draftModel, personDraft, placeDraft, slugify } from "@/services/sync/draft";

describe("slugify", () => {
  it("transliterates Serbian Latin and collapses punctuation", () => {
    expect(slugify("Žiča")).toBe("zica");
    expect(slugify("Đurađ Branković")).toBe("djuradj-brankovic");
    expect(slugify("  Siege of Belgrade (1456) ")).toBe("siege-of-belgrade-1456");
    expect(slugify("Стефан")).toBe("");
  });
});

describe("personDraft", () => {
  it("keeps only known, well-typed fields and derives the id from the name", () => {
    const values = personDraft({
      name: "Stefan Lazarević",
      nameCyr: "Стефан Лазаревић",
      life: "c. 1377–1427",
      dynasty: "lazarevic",
      facts: ["Despot of Serbia", 42, ""],
      reignRanges: [[1389, 1427], [1500, 1400], "x"],
      relations: [{ label: "Father", values: ["lazar"] }, { label: "", values: ["x"] }],
      birthPlace: "Kruševac",
      bio: "   ",
    });

    expect(values).toEqual({
      id: "stefan-lazarevic",
      name: "Stefan Lazarević",
      nameCyr: "Стефан Лазаревић",
      life: "c. 1377–1427",
      dynasty: "lazarevic",
      facts: ["Despot of Serbia"],
      reignRanges: [[1389, 1427]],
      relations: [{ label: "Father", values: ["lazar"] }],
    });
  });

  it("drops an unknown dynasty and prefers a valid draft id", () => {
    const values = personDraft({ id: "stefan-iii", name: "Stefan III", dynasty: "habsburg" });

    expect(values).toEqual({ id: "stefan-iii", name: "Stefan III" });
  });
});

describe("battleDraft", () => {
  it("maps fields, coerces a numeric year string and strips 'Battle of' from the id", () => {
    const values = battleDraft({
      name: "Battle of Maritsa",
      year: "1371",
      place: "Chernomen",
      lon: 26.07,
      lat: 41.95,
      tone: "loss",
      participants: ["vukasin", "Not A Slug"],
      notUnderRule: "no",
      eraId: "serbian-empire",
    });

    expect(values).toEqual({
      id: "maritsa",
      name: "Battle of Maritsa",
      year: 1371,
      place: "Chernomen",
      lon: 26.07,
      lat: 41.95,
      tone: "loss",
      participants: ["vukasin"],
      eraId: "serbian-empire",
    });
  });

  it("falls back to a coordinates pair and rejects out-of-range years", () => {
    const values = battleDraft({ name: "Battle of Kosovo", year: 99999, coordinates: { lon: 21.1, lat: 42.7 } });

    expect(values).toEqual({ id: "kosovo", name: "Battle of Kosovo", lon: 21.1, lat: 42.7 });
  });
});

describe("placeDraft", () => {
  it("maps a monastery draft", () => {
    const values = placeDraft({ name: "Gračanica", kind: "monastery", fromYear: 1321, toYear: 2026, lon: 21.19, lat: 42.6, description: "Serbian Orthodox monastery." });

    expect(values).toEqual({ id: "gracanica", name: "Gračanica", kind: "monastery", fromYear: 1321, toYear: 2026, lon: 21.19, lat: 42.6, description: "Serbian Orthodox monastery." });
  });

  it("drops an unknown kind and invalid coordinates, and leaves out the id without a name", () => {
    expect(placeDraft({ kind: "castle", lon: 500, lat: 42 })).toEqual({ lat: 42 });
  });
});

describe("draftModel", () => {
  it("wraps the values in a create-form model for the resource", () => {
    expect(draftModel("places", { name: "Ras" })).toEqual({ resource: "places", entity: { id: "ras", name: "Ras" } });
  });
});
