import { describe, expect, it } from "vitest";
import { apiFieldErrors, parseForm, validateCreate, validateUpdate } from "@/services/forms/validate";

function formData(entries: Record<string, string>): FormData {
  const data = new FormData();

  for (const [name, value] of Object.entries(entries)) {
    data.append(name, value);
  }

  return data;
}

const era = {
  id: "raska",
  sort: "0",
  short: "Raška",
  name: "Grand Principality of Raška",
  yearsLabel: "1166–1217",
  startYear: "1166",
  endYear: "1217",
  capital: "ras",
  peopleLabel: "Rulers",
  summary: "Nemanja unites the lands.",
  border: "[[17.3, 43.7], [17.4, 43.8], [17.5, 43.9]]",
  kosovo: "",
  "neighbors.0._row": "",
  "neighbors.0.label": "Bosnia",
  "neighbors.0.lon": "17.4",
  "neighbors.0.lat": "44.3",
  "events.1._row": "",
  "events.1.year": "1166",
  "events.1.text": "Nemanja becomes Grand Župan",
};

describe("eras", () => {
  it("builds a valid create payload with numbers, null kosovo and compacted rows", () => {
    const result = validateCreate("eras", formData(era));

    expect(result.ok).toBe(true);
    expect(result.ok && result.payload).toMatchObject({
      id: "raska",
      sort: 0,
      startYear: 1166,
      kosovo: null,
      border: [[17.3, 43.7], [17.4, 43.8], [17.5, 43.9]],
      neighbors: [{ label: "Bosnia", lon: 17.4, lat: 44.3 }],
      events: [{ year: "1166", text: "Nemanja becomes Grand Župan" }],
    });
  });

  it("omits the id on update (strict schema) and accepts a blank capital as null", () => {
    const result = validateUpdate("eras", formData({ ...era, capital: "" }));

    expect(result.ok && "id" in result.payload).toBe(false);
    expect(result.ok && result.payload.capital).toBeNull();
  });

  it("clears the border with the checkbox", () => {
    const result = validateUpdate("eras", formData({ ...era, "border.clear": "on" }));

    expect(result.ok && result.payload.border).toBeNull();
  });

  it("maps errors onto field paths with friendly messages", () => {
    const result = validateCreate("eras", formData({ ...era, id: "Bad Id", sort: "", startYear: "abc", endYear: "1100.5", border: "[[1,2]", "events.1.text": " " }));

    expect(result.ok).toBe(false);
    expect(!result.ok && result.fieldErrors).toMatchObject({
      id: "Use lowercase letters, digits and single hyphens",
      sort: "Required",
      startYear: "Enter a number",
      endYear: "Enter a whole number",
      border: expect.stringMatching(/Not valid JSON/),
      "events.0.text": "Required",
    });
  });

  it("reports the year-order refinement on endYear and ring points on the ring field", () => {
    const result = validateUpdate("eras", formData({ ...era, endYear: "1100", kosovo: "[[1,2],[3,4],[5,600]]" }));

    expect(!result.ok && result.fieldErrors).toMatchObject({
      kosovo: "Point 3 latitude: Must be 90 or less",
    });

    const order = validateUpdate("eras", formData({ ...era, endYear: "1100" }));
    expect(!order.ok && order.fieldErrors.endYear).toBe("End year must be on or after start year");
  });
});

describe("people", () => {
  const person = {
    id: "nemanja",
    name: "Stefan Nemanja",
    nameCyr: "Стефан Немања",
    title: "Grand Župan",
    reignLabel: "1166–1196",
    "reignRanges.0.0": "1166",
    "reignRanges.0.1": "1196",
    life: "c. 1113–1199",
    dynasty: "nemanjic",
    bio: "Founder.",
    "facts.0": "Founded Studenica",
    "relations.0.label": "Sons",
    "relations.0.values.0": "vukan",
    "relations.0.values.1": "sava",
  };

  it("parses tuples, facts and nested relation values", () => {
    const result = validateCreate("people", formData(person));

    expect(result.ok && result.payload).toMatchObject({
      reignRanges: [[1166, 1196]],
      facts: ["Founded Studenica"],
      relations: [{ label: "Sons", values: ["vukan", "sava"] }],
    });
  });

  it("reports an inverted range on the row and an empty enum as a choice error", () => {
    const result = validateCreate("people", formData({ ...person, "reignRanges.0.1": "1100", dynasty: "" }));

    expect(!result.ok && result.fieldErrors).toMatchObject({ "reignRanges.0": "Range end must be on or after start", dynasty: "Required" });
  });

  it("requires at least one value per relation", () => {
    const { "relations.0.values.0": _a, "relations.0.values.1": _b, ...rest } = person;
    const result = validateUpdate("people", formData({ ...rest, "relations.0._row": "" }));

    expect(!result.ok && result.fieldErrors["relations.0.values"]).toBe("Add at least 1");
  });
});

describe("battles", () => {
  const battle = {
    id: "kosovo",
    eraId: "moravian",
    year: "1389",
    dateLabel: "15 June 1389",
    name: "Battle of Kosovo",
    place: "Kosovo Polje",
    lon: "",
    lat: "",
    "participants.0": "lazar",
    "participants.1._row": "",
    "participants.1": "milos-obilic",
    tone: "mixed",
    result: "Pyrrhic",
    serbianSide: "Lazar",
    opponent: "Murad I",
    summary: "Both rulers fell.",
  };

  it("treats blank coordinates as null and the checkbox as a boolean", () => {
    const result = validateCreate("battles", formData({ ...battle, notUnderRule: "on" }));

    expect(result.ok && result.payload).toMatchObject({ lon: null, lat: null, notUnderRule: true, participants: ["lazar", "milos-obilic"], year: 1389, background: null, facts: [] });
  });

  it("requires both coordinates together and a chosen participant", () => {
    const result = validateCreate("battles", formData({ ...battle, lon: "21.1", "participants.1": "" }));

    expect(!result.ok && result.fieldErrors["participants.1"]).toBe("Required");

    const paired = validateCreate("battles", formData({ ...battle, lon: "21.1" }));
    expect(!paired.ok && paired.fieldErrors.lat).toBe("Longitude and latitude must both be set or both be empty");
  });
});

describe("reigns", () => {
  const reign = { sort: "12", eraId: "moravian", rulerId: "", startYear: "1371", endYear: "1389", label: "", note: " ", title: "Interregnum", text: "", tone: "medieval" };

  it("never sends an id and maps blank optional text to null", () => {
    const result = validateCreate("reigns", formData({ ...reign, id: "ignored" }));

    expect(result.ok && result.payload).toEqual({
      sort: 12,
      eraId: "moravian",
      rulerId: null,
      startYear: 1371,
      endYear: 1389,
      label: null,
      note: null,
      title: "Interregnum",
      text: null,
      figures: [],
      tone: "medieval",
    });
  });

  it("needs a ruler or a title", () => {
    const result = validateUpdate("reigns", formData({ ...reign, title: "" }));

    expect(!result.ok && result.fieldErrors.title).toBe("A reign needs a ruler or a title");
  });
});

describe("dynasties", () => {
  it("parses generations → groups → people", () => {
    const result = validateCreate(
      "dynasties",
      formData({
        id: "nemanjic",
        sort: "0",
        label: "Nemanjić",
        span: "1166–1371",
        name: "House of Nemanjić",
        note: "Two centuries.",
        "generations.0.0.from": "Founder's father",
        "generations.0.0.people.0": "zavida",
        "generations.1.0.from": "Nemanja & Ana",
        "generations.1.0.people.0": "vukan",
        "generations.1.0.people.1": "stefan1",
        "generations.1.1.from": "Vukan",
        "generations.1.1.people.0": "djordje",
      }),
    );

    expect(result.ok && result.payload.generations).toEqual([
      [{ from: "Founder's father", people: ["zavida"] }],
      [
        { from: "Nemanja & Ana", people: ["vukan", "stefan1"] },
        { from: "Vukan", people: ["djordje"] },
      ],
    ]);
  });

  it("flags empty generations and groups without people", () => {
    const result = validateUpdate(
      "dynasties",
      formData({ sort: "0", label: "L", span: "S", name: "N", note: "x", "generations.0._row": "", "generations.1._row": "", "generations.1.0._row": "", "generations.1.0.from": "a" }),
    );

    expect(!result.ok && result.fieldErrors).toMatchObject({ "generations.0": "Add at least 1", "generations.1.0.people": "Add at least 1" });
  });

  it("requires at least one generation", () => {
    const result = validateUpdate("dynasties", formData({ sort: "0", label: "L", span: "S", name: "N", note: "x" }));

    expect(!result.ok && result.fieldErrors.generations).toBe("Add at least 1");
  });
});

describe("cities and places", () => {
  it("requires coordinates for cities", () => {
    const result = validateCreate("cities", formData({ id: "nis", name: "Niš", lon: "", lat: "43.3" }));

    expect(!result.ok && result.fieldErrors.lon).toBe("Required");
  });

  it("parses a place and checks the year order", () => {
    const place = { id: "studenica", name: "Studenica", kind: "monastery", lon: "20.531", lat: "43.486", fromYear: "1190", toYear: "1459", description: "Mother church." };

    expect(validateCreate("places", formData(place)).ok).toBe(true);

    const result = validateUpdate("places", formData({ ...place, kind: "castle", toYear: "1000" }));
    expect(!result.ok && result.fieldErrors).toMatchObject({ kind: "Choose one of the options" });
  });
});

describe("parseForm and api issues", () => {
  it("leaves the id out of update payloads for every slug resource", () => {
    expect("id" in parseForm("cities", "update", formData({ id: "x", name: "a" })).data).toBe(false);
    expect(parseForm("cities", "create", formData({ id: " x " })).data.id).toBe("x");
  });

  it("maps api issues with the same collapsing rules", () => {
    expect(apiFieldErrors("eras", [{ path: "border.0.0", message: "Bad" }, { path: "capital", message: 'Unknown city "zz"' }])).toEqual({
      border: "Point 1 longitude: Bad",
      capital: 'Unknown city "zz"',
    });
  });
});
