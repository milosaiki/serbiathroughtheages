import { describe, expect, it } from "vitest";
import { entitySourceCreateSchema, syncSourceCreateSchema } from "@srb/contracts";
import { labelInputId, readSourceForm, readSourceUpdate, sourceFormValues } from "@/services/sync/sourceForm";

function form(entries: Record<string, string>): FormData {
  const data = new FormData();

  for (const [key, value] of Object.entries(entries)) {
    data.set(key, value);
  }

  return data;
}

describe("sourceFormValues", () => {
  it("leaves a blank label out", () => {
    expect(sourceFormValues(form({ sourceUrl: "https://a.example/x", sourceLabel: "  " }))).toEqual({ url: "https://a.example/x" });
    expect(sourceFormValues(form({ sourceUrl: "https://a.example/x", sourceLabel: " Britannica " }))).toEqual({ url: "https://a.example/x", label: "Britannica" });
  });
});

describe("readSourceForm", () => {
  it("returns the contract body for a valid https URL", () => {
    const result = readSourceForm(syncSourceCreateSchema, form({ sourceUrl: " https://www.britannica.com/biography/Lazar ", sourceLabel: "Britannica" }));

    expect(result).toEqual({ ok: true, body: { url: "https://www.britannica.com/biography/Lazar", label: "Britannica" } });
  });

  it("asks for a URL when it is empty", () => {
    expect(readSourceForm(entitySourceCreateSchema, form({ sourceUrl: "" }))).toEqual({ ok: false, fieldErrors: { sourceUrl: "Enter the page's full https:// URL" } });
  });

  it("keys schema issues by input name", () => {
    const result = readSourceForm(entitySourceCreateSchema, form({ sourceUrl: "http://example.com", sourceLabel: "x".repeat(121) }));

    expect(result.ok).toBe(false);
    expect(!result.ok && result.fieldErrors.sourceUrl).toBe("Use a full https:// URL");
    expect(!result.ok && typeof result.fieldErrors.sourceLabel).toBe("string");
  });
});

describe("readSourceUpdate", () => {
  it("reads the switch value", () => {
    expect(readSourceUpdate(form({ enabled: "false" }))).toEqual({ enabled: false });
    expect(readSourceUpdate(form({ enabled: "true" }))).toEqual({ enabled: true });
    expect(readSourceUpdate(form({ enabled: "yes" }))).toEqual({});
  });

  it("clears the label when it is submitted blank", () => {
    expect(readSourceUpdate(form({ sourceLabel: " " }))).toEqual({ label: null });
    expect(readSourceUpdate(form({ sourceLabel: "Britannica" }))).toEqual({ label: "Britannica" });
  });
});

describe("labelInputId", () => {
  it("is unique per source and never the add form's label id", () => {
    expect(labelInputId("src_1")).toBe("f-sourceLabel-src_1");
    expect(labelInputId("src_1")).not.toBe(labelInputId("src_2"));
  });
});
