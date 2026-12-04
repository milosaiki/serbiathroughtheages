import { describe, expect, it } from "vitest";
import { describeReferences, parseReference, toReferenceLinks } from "@/services/resources/references";
import { buildListView, filterRows } from "@/services/resources/rows";

describe("parseReference", () => {
  it("splits on the first colon and recognises resources", () => {
    expect(parseReference("battles:kosovo")).toEqual({ resource: "battles", type: "battles", id: "kosovo" });
    expect(parseReference("widgets:1")).toEqual({ resource: null, type: "widgets", id: "1" });
    expect(parseReference("plain")).toEqual({ resource: null, type: "", id: "plain" });
  });
});

describe("toReferenceLinks / describeReferences", () => {
  it("labels and links known references, grouped by resource", () => {
    const lookup = (resource: string, id: string) => (resource === "reigns" && id === "u-1" ? "#12 Lazar (1371–1389)" : undefined);
    const links = toReferenceLinks(["battles:kosovo", "battles:maritsa", "reigns:u-1", "odd"], lookup);

    expect(links[0]).toEqual({ resource: "battles", id: "kosovo", label: "kosovo", href: "/battles/kosovo" });
    expect(links[2]?.label).toBe("#12 Lazar (1371–1389)");
    expect(links[3]).toEqual({ resource: null, id: "odd", label: "odd", href: null });
    expect(describeReferences(links)).toBe("Can't delete: used by battles kosovo, maritsa; reigns #12 Lazar (1371–1389); other records odd.");
  });

  it("has a sentence for a 409 without references", () => {
    expect(describeReferences([])).toMatch(/other records/);
  });
});

describe("list rows", () => {
  const view = buildListView(
    "cities",
    [
      { id: "belgrade", name: "Belgrade", lon: 20.46, lat: 44.82 },
      { id: "nis", name: "Niš", lon: 21.9, lat: 43.32 },
    ],
  );

  it("builds one cell per column and an edit link", () => {
    expect(view.columns.map((column) => column.key)).toEqual(["name", "id", "coords"]);
    expect(view.rows[0]?.cells.map((cell) => cell.text)).toEqual(["Belgrade", "belgrade", "20.46, 44.82"]);
    expect(view.rows[0]?.href).toBe("/cities/belgrade");
  });

  it("filters on every term, case-insensitively", () => {
    expect(filterRows(view.rows, "  ").length).toBe(2);
    expect(filterRows(view.rows, "BEL 20").map((row) => row.id)).toEqual(["belgrade"]);
    expect(filterRows(view.rows, "zzz")).toEqual([]);
  });
});
