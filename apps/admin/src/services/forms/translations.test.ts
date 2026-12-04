import { describe, expect, it } from "vitest";
import { apiFieldErrors, validateCreate, validateUpdate } from "@/services/forms/validate";

function formData(entries: Record<string, string>): FormData {
  const data = new FormData();

  for (const [name, value] of Object.entries(entries)) {
    data.append(name, value);
  }

  return data;
}

const city = { id: "belgrade", name: "Belgrade", lon: "20.46", lat: "44.81" };
const era = {
  sort: "0",
  short: "Raška",
  name: "Grand Principality of Raška",
  yearsLabel: "1166–1217",
  startYear: "1166",
  endYear: "1217",
  capital: "",
  peopleLabel: "Rulers",
  summary: "Nemanja unites the lands.",
  border: "",
  kosovo: "",
};

describe("translations.sr", () => {
  it("omits translations on create when nothing is filled in", () => {
    const result = validateCreate("cities", formData({ ...city, "translations.sr.name": "  " }));

    expect(result.ok && "translations" in result.payload).toBe(false);
  });

  it("sends an empty translations object on update when the section is rendered but empty (clears the stored value)", () => {
    const result = validateUpdate("cities", formData({ name: "Belgrade", lon: "20.46", lat: "44.81", "translations.sr.name": "" }));

    expect(result.ok && result.payload).toMatchObject({ translations: {} });
    expect(result.ok && result.payload.translations && "sr" in result.payload.translations).toBe(false);
  });

  it("leaves translations out of the body when the form has no Serbian section (api keeps the stored value)", () => {
    const result = validateUpdate("cities", formData({ name: "Belgrade", lon: "20.46", lat: "44.81" }));

    expect(result.ok && "translations" in result.payload).toBe(false);
  });

  it("trims scalars and drops blank ones", () => {
    const result = validateUpdate(
      "eras",
      formData({ ...era, "translations.sr.short": "  Рашка ", "translations.sr.name": "", "translations.sr.summary": "Немања" }),
    );

    expect(result.ok && result.payload.translations).toEqual({ sr: { short: "Рашка", summary: "Немања" } });
  });

  it("keeps whole-replacement lists, dropping empty rows", () => {
    const result = validateUpdate(
      "eras",
      formData({
        ...era,
        "translations.sr.events.0._row": "",
        "translations.sr.events.0.year": "1166",
        "translations.sr.events.0.text": "Немања постаје велики жупан",
        "translations.sr.events.1._row": "",
        "translations.sr.events.1.year": " ",
        "translations.sr.events.1.text": "",
      }),
    );

    expect(result.ok && result.payload.translations).toEqual({ sr: { events: [{ year: "1166", text: "Немања постаје велики жупан" }] } });
  });

  it("reports a half-filled Serbian row on the path of its input", () => {
    const result = validateUpdate(
      "eras",
      formData({ ...era, "translations.sr.events.0._row": "", "translations.sr.events.0.year": "1166", "translations.sr.events.0.text": "" }),
    );

    expect(!result.ok && result.fieldErrors).toMatchObject({ "translations.sr.events.0.text": "Required" });
  });

  it("matches neighbour labels by index: trailing blanks drop, a gap falls back to the English label", () => {
    const result = validateUpdate(
      "eras",
      formData({
        ...era,
        "translations.sr.neighbors.0": "",
        "translations.sr.neighbors.0._en": "Bosnia",
        "translations.sr.neighbors.1": "Угарска",
        "translations.sr.neighbors.1._en": "Hungary",
        "translations.sr.neighbors.2": " ",
        "translations.sr.neighbors.2._en": "Bulgaria",
      }),
    );

    expect(result.ok && result.payload.translations).toEqual({ sr: { neighbors: ["Bosnia", "Угарска"] } });
  });

  it("builds person facts and relations", () => {
    const result = validateUpdate(
      "people",
      formData({
        name: "Stefan Nemanja",
        nameCyr: "Стефан Немања",
        title: "Grand Župan",
        reignLabel: "1166–1196",
        life: "c. 1113–1199",
        dynasty: "nemanjic",
        bio: "Founder.",
        "translations.sr.facts.0._row": "",
        "translations.sr.facts.0": "Оснивач",
        "translations.sr.facts.1._row": "",
        "translations.sr.facts.1": "",
        "translations.sr.relations.0._row": "",
        "translations.sr.relations.0.label": "Синови",
        "translations.sr.relations.0.values.0._row": "",
        "translations.sr.relations.0.values.0": "stefan-prvovencani",
        "translations.sr.relations.0.values.1._row": "",
        "translations.sr.relations.0.values.1": "",
      }),
    );

    expect(result.ok && result.payload.translations).toEqual({
      sr: { facts: ["Оснивач"], relations: [{ label: "Синови", values: ["stefan-prvovencani"] }] },
    });
  });

  it("builds dynasty generations from the per-branch labels", () => {
    const result = validateUpdate(
      "dynasties",
      formData({
        sort: "0",
        label: "Nemanjić",
        span: "1166–1371",
        name: "House of Nemanjić",
        note: "Note",
        "generations.0._row": "",
        "generations.0.0._row": "",
        "generations.0.0.from": "Nemanja",
        "generations.0.0.people.0._row": "",
        "generations.0.0.people.0": "stefan-nemanja",
        "translations.sr.generations.0.0": "Немања",
        "translations.sr.generations.0.0._en": "Nemanja",
        "translations.sr.generations.1.0": "",
        "translations.sr.generations.1.0._en": "Stefan",
      }),
    );

    expect(result.ok && result.payload.translations).toEqual({ sr: { generations: [["Немања"]] } });
  });

  it("maps api issues under translations.sr onto the same input paths", () => {
    expect(apiFieldErrors("eras", [{ path: "translations.sr.events.0.text", message: "Required" }])).toEqual({
      "translations.sr.events.0.text": "Required",
    });
  });
});
