import { describe, expect, it } from "vitest";
import { getMessages } from "@/services/i18n/messages";
import { kosovoNote } from "./kosovo";

const m = getMessages("en").map;

describe("kosovoNote", () => {
  it("describes UN administration before the 2008 declaration", () => {
    expect(kosovoNote(1999, m)).toContain("United Nations administration since June 1999");
    expect(kosovoNote(2007, m)).toContain("Resolution 1244");
  });

  it("describes the disputed declaration from 2008 on", () => {
    expect(kosovoNote(2008, m)).toContain("declared independence in 2008");
    expect(kosovoNote(2026, m)).toContain("Serbia does not recognise it");
  });
});
