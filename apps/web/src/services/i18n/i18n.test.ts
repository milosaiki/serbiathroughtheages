import { describe, expect, it } from "vitest";
import { toLatin } from "@srb/contracts";
import { localeOfPath, localePath, stripLocale, urlPrefix } from "./locales";
import { format, getMessages, plural, type Messages } from "./messages";

function strings(value: unknown): string[] {
  if (typeof value === "string") {
    return [value];
  }
  if (typeof value !== "object" || value === null) {
    return [];
  }
  return Object.values(value).flatMap(strings);
}

function keys(value: unknown, prefix = ""): string[] {
  if (typeof value !== "object" || value === null) {
    return [prefix];
  }
  return Object.entries(value).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k));
}

function placeholders(text: string): string[] {
  return (text.match(/\{[a-zA-Z]+\}/g) ?? []).sort();
}

describe("toLatin", () => {
  it("transliterates Serbian Cyrillic, digraphs included", () => {
    expect(toLatin("Ђурђевдан, љубав, њива, џеп, Ћирилица")).toBe("Đurđevdan, ljubav, njiva, džep, Ćirilica");
    expect(toLatin("Љубомир Њежић Џаја")).toBe("Ljubomir Nježić Džaja");
  });

  it("keeps all-caps words all caps", () => {
    expect(toLatin("СРБИЈА КРОЗ ВЕКОВЕ")).toBe("SRBIJA KROZ VEKOVE");
    expect(toLatin("ЉУБОВ, ЊЕГОШ, ЏЕП")).toBe("LJUBOV, NJEGOŠ, DŽEP");
  });

  it("leaves Latin text, digits and Roman numerals alone", () => {
    expect(toLatin("Урош V (1355–1371), Wikimedia")).toBe("Uroš V (1355–1371), Wikimedia");
  });
});

describe("locale paths", () => {
  it("serves Cyrillic unprefixed and the others under /lat and /en", () => {
    expect(localePath("sr-Cyrl", "/battles/kosovo")).toBe("/battles/kosovo");
    expect(localePath("sr-Latn", "/battles/kosovo")).toBe("/lat/battles/kosovo");
    expect(localePath("en", "/")).toBe("/en");
    expect(localePath("en", "/?focus=kosovo")).toBe("/en?focus=kosovo");
    expect(urlPrefix("sr-Cyrl")).toBe("");
  });

  it("strips public and internal prefixes to the same site path", () => {
    expect(stripLocale("/cyr/battles")).toBe("/battles");
    expect(stripLocale("/battles")).toBe("/battles");
    expect(stripLocale("/lat")).toBe("/");
    expect(stripLocale("/en/people/lazar")).toBe("/people/lazar");
    expect(stripLocale("/english")).toBe("/english");
  });

  it("reads the locale of a public path", () => {
    expect(localeOfPath("/")).toBe("sr-Cyrl");
    expect(localeOfPath("/lat/battles")).toBe("sr-Latn");
    expect(localeOfPath("/en")).toBe("en");
  });
});

describe("messages", () => {
  const en = getMessages("en");
  const cyr = getMessages("sr-Cyrl");
  const lat = getMessages("sr-Latn");

  it("gives every locale the same keys", () => {
    expect(keys(cyr)).toEqual(keys(en));
    expect(keys(lat)).toEqual(keys(en));
  });

  it("keeps the same placeholders in every translation", () => {
    const enStrings = strings(en);
    strings(cyr).forEach((text, i) => expect(placeholders(text)).toEqual(placeholders(enStrings[i])));
    strings(lat).forEach((text, i) => expect(placeholders(text)).toEqual(placeholders(enStrings[i])));
  });

  it("writes the Cyrillic dictionary in Cyrillic only", () => {
    const latin = strings(cyr).filter((text) => /[A-Za-z]/.test(text.replace(/\{[a-zA-Z]+\}/g, "")));
    expect(latin).toEqual([]);
  });

  it("derives Latin from Cyrillic", () => {
    expect(lat.nav.battles).toBe("Bitke");
    expect(lat.brand.title).toBe("SRBIJA KROZ VEKOVE");
    expect(lat.realms.medieval).toBe("Država Nemanjića");
  });

  it("fills placeholders and picks Serbian plural forms", () => {
    expect(format(en.map.openBattle, { name: "Kosovo", date: "1389" })).toBe("Kosovo, 1389. Open battle");
    const forms: Messages["step"]["battlesCount"] = cyr.step.battlesCount;
    expect(plural("sr-Cyrl", forms, 1)).toBe("1 битка у овом периоду");
    expect(plural("sr-Cyrl", forms, 3)).toBe("3 битке у овом периоду");
    expect(plural("sr-Cyrl", forms, 5)).toBe("5 битака у овом периоду");
    expect(plural("sr-Cyrl", forms, 21)).toBe("21 битка у овом периоду");
    expect(plural("en", en.step.battlesCount, 2)).toBe("2 battles in this period");
  });
});
