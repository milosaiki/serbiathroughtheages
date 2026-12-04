import { describe, expect, it } from "vitest";
import seed from "@srb/seed/atlas.json";
import type { Atlas, AtlasImage, Reign } from "@/types/history";
import { battlesForPerson, battlesInReign, findImage, findPerson, reignOfBattle } from "./selectors";
import { armsAlt, eraArms, eraArmsById, imageCredit, personPortrait, toImageVM } from "./media";
import { personDetail, personLinkData } from "./personDetail";
import { cyrillicInitials, roman } from "./format";
import { alignTo, resample, SHAPE_POINTS } from "../geo/projection";
import { yearToPercent } from "../geo/timeline";
import { mapView } from "../geo/view";

// The seed carries no reign ids (the api assigns UUIDs), so the fixture adds synthetic ones.
type SeedAtlas = Omit<Atlas, "reigns"> & { reigns: Omit<Reign, "id">[] };
const fixture = seed as unknown as SeedAtlas;
const atlas: Atlas = { ...fixture, reigns: fixture.reigns.map((r) => ({ ...r, id: `seed-reign-${r.sort}` })), images: [] };

describe("history selectors", () => {
  it("lists Vukan's battles as participant during his 1202–1204 rule", () => {
    const vukan = findPerson(atlas, "vukan")!;
    const names = battlesForPerson(atlas, vukan).map((b) => `${b.battle.id}:${b.role}`);
    expect(names).toEqual(["coup1202:fought", "nis1203:rule", "restore1204:fought"]);
  });

  it("does not attribute Kosovo 1389 to Stefan Lazarević's reign card", () => {
    const stefanAsPrince = atlas.reigns.find((r) => r.rulerId === "stefanl" && r.eraId === "moravian")!;
    expect(battlesInReign(atlas, stefanAsPrince).map((b) => b.id)).not.toContain("kosovo1389");
  });

  it("finds the ruling reign for a battle", () => {
    const kosovo = atlas.battles.find((b) => b.id === "kosovo1389")!;
    expect(reignOfBattle(atlas, kosovo)?.rulerId).toBe("lazar");
  });

  it("places every battle with coordinates in some reign", () => {
    for (const battle of atlas.battles) {
      expect(reignOfBattle(atlas, battle), battle.id).toBeDefined();
    }
  });

  it("references only known people", () => {
    const ids = new Set(atlas.people.map((p) => p.id));
    for (const b of atlas.battles) {
      b.participants.forEach((p) => expect(ids.has(p), `${b.id}→${p}`).toBe(true));
    }
    for (const r of atlas.reigns) {
      if (r.rulerId) {
        expect(ids.has(r.rulerId)).toBe(true);
      }
      r.figures.forEach((f) => expect(ids.has(f)).toBe(true));
    }
  });
});

describe("formatting", () => {
  it("builds Cyrillic initials", () => {
    expect(cyrillicInitials("Стефан Немања")).toBe("СН");
    expect(cyrillicInitials("Кнез Лазар")).toBe("Л");
    expect(cyrillicInitials("Стефан Урош II Милутин")).toBe("СМ");
  });
  it("writes roman numerals", () => {
    expect(roman(12)).toBe("XII");
  });
});

describe("geometry", () => {
  it("resamples every border ring to a fixed number of points", () => {
    for (const era of atlas.eras.filter((e) => e.border)) {
      expect(resample(era.border!)).toHaveLength(SHAPE_POINTS);
    }
  });
  it("keeps length when aligning shapes", () => {
    const a = resample(atlas.eras[0].border!);
    const b = resample(atlas.eras[3].border!);
    expect(alignTo(a, b)).toHaveLength(SHAPE_POINTS);
  });
  it("maps years monotonically onto the ruler", () => {
    const xs = [1166, 1300, 1459, 1804, 1918, 2026].map((y) => yearToPercent(atlas.eras, y));
    expect([...xs].sort((p, q) => p - q)).toEqual(xs);
    expect(xs[0]).toBe(0);
  });
  it("builds a container-relative plane width for each view", () => {
    for (const id of ["tilted", "rotated", "flat"] as const) {
      expect(mapView(id).width).toMatch(/^min\(max\([\d.]+cqw, [\d.]+cqh\), [\d.]+cqw\)$/);
    }
  });
  it("gives every reign a period tone and every place a valid window", () => {
    for (const r of atlas.reigns) {
      expect(r.tone, String(r.sort)).toBeTruthy();
    }
    for (const p of atlas.places) {
      expect(p.toYear).toBeGreaterThanOrEqual(p.fromYear);
    }
  });
});

const UPLOAD = "https://upload.wikimedia.org/wikipedia/commons";

function image(overrides: Partial<AtlasImage> & Pick<AtlasImage, "entityType" | "entityId" | "role">): AtlasImage {
  return {
    url: `${UPLOAD}/thumb/a/ab/${overrides.entityId}.jpg/960px-${overrides.entityId}.jpg`,
    smallUrl: `${UPLOAD}/thumb/a/ab/${overrides.entityId}.jpg/250px-${overrides.entityId}.jpg`,
    width: 1200,
    height: 1600,
    sourceUrl: `https://commons.wikimedia.org/wiki/File:${overrides.entityId}.jpg`,
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    artist: "Unknown fresco painter",
    ...overrides,
  };
}

describe("images", () => {
  const lazarPortrait = image({ entityType: "people", entityId: "lazar", role: "image" });
  const empireArms = image({ entityType: "eras", entityId: "empire", role: "coat-of-arms", width: 200, height: 240, artist: null, smallUrl: `${UPLOAD}/b/bc/empire.png`, url: `${UPLOAD}/b/bc/empire.png` });
  const withImages: Atlas = {
    ...atlas,
    images: [
      empireArms,
      image({ entityType: "eras", entityId: "empire", role: "flag" }),
      lazarPortrait,
      // Same entity id, other type: must not leak into the person lookup.
      image({ entityType: "places", entityId: "lazar", role: "image" }),
    ],
  };

  it("finds an image by entity type, id and role", () => {
    expect(findImage(withImages, "people", "lazar", "image")).toBe(lazarPortrait);
    expect(findImage(withImages, "eras", "empire", "coat-of-arms")).toBe(empireArms);
    expect(findImage(withImages, "eras", "empire", "image")).toBeUndefined();
    expect(findImage(withImages, "people", "lazar", "coat-of-arms")).toBeUndefined();
    expect(findImage(withImages, "dynasties", "lazar", "image")).toBeUndefined();
  });

  it("finds nothing in an atlas without images", () => {
    expect(findImage(atlas, "people", "lazar", "image")).toBeUndefined();
    expect(personPortrait(atlas, { id: "lazar", name: "Prince Lazar" }, "en")).toBeNull();
    expect(eraArmsById(atlas, "en")).toEqual({});
  });

  it("builds a portrait with both sizes and a full credit", () => {
    const vm = personPortrait(withImages, { id: "lazar", name: "Prince Lazar" }, "en");
    expect(vm).toMatchObject({ src: lazarPortrait.url, smallSrc: lazarPortrait.smallUrl, width: 1200, height: 1600, alt: "Portrait of Prince Lazar" });
    expect(vm?.srcSet).toBe(`${lazarPortrait.smallUrl} 250w, ${lazarPortrait.url} 960w`);
    expect(vm?.credit).toEqual({
      artist: "Unknown fresco painter",
      license: "CC BY-SA 4.0",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
      sourceUrl: "https://commons.wikimedia.org/wiki/File:lazar.jpg",
      text: "Unknown fresco painter · CC BY-SA 4.0 · Wikimedia Commons",
      newTab: "(opens in a new tab)",
    });
  });

  it("uses a single source and omits a missing artist for small originals", () => {
    const era = withImages.eras.find((e) => e.id === "empire")!;
    const vm = eraArms(withImages, era, "en");
    expect(vm?.srcSet).toBeUndefined();
    expect(vm?.alt).toBe("Coat of arms of the Serbian Empire");
    expect(vm?.credit.text).toBe("CC BY-SA 4.0 · Wikimedia Commons");
    expect(Object.keys(eraArmsById(withImages, "en"))).toEqual(["empire"]);
  });

  it("falls back to the era's flag when it has no coat of arms, and prefers the arms when both exist", () => {
    const despotate = { id: "despotate", name: "Serbian Despotate" };
    const flag = image({ entityType: "eras", entityId: "despotate", role: "flag", url: "https://upload.wikimedia.org/wikipedia/commons/f/f1/Flag.svg" });
    const arms = image({ entityType: "eras", entityId: "despotate", role: "coat-of-arms", url: "https://upload.wikimedia.org/wikipedia/commons/a/a1/Arms.svg" });
    const flagOnly = eraArms({ ...withImages, images: [flag] }, despotate, "en");
    expect(flagOnly?.src).toBe(flag.url);
    expect(flagOnly?.alt).toBe("Flag of the Serbian Despotate");
    expect(eraArms({ ...withImages, images: [arms, flag] }, despotate, "en")?.src).toBe(arms.url);
  });

  it("drops images off upload.wikimedia.org and unsafe credit links", () => {
    expect(toImageVM(image({ entityType: "people", entityId: "x", role: "image", url: "https://evil.example/x.jpg" }), "x", "en")).toBeNull();
    expect(toImageVM(image({ entityType: "people", entityId: "x", role: "image", url: "javascript:alert(1)" }), "x", "en")).toBeNull();
    const vm = toImageVM(image({ entityType: "people", entityId: "x", role: "image", smallUrl: "http://upload.wikimedia.org/x.jpg" }), "x", "en");
    expect(vm?.smallSrc).toBe(vm?.src);
    expect(imageCredit({ artist: "  ", license: "PD", licenseUrl: "javascript:alert(1)", sourceUrl: "https://evil.example/File:x" }, "en")).toEqual({
      artist: null,
      license: "PD",
      licenseUrl: null,
      sourceUrl: null,
      text: "PD · Wikimedia Commons",
      newTab: "(opens in a new tab)",
    });
  });

  it("translates the English phrases Commons writes, not names or licence codes", () => {
    const credit = { licenseUrl: "", sourceUrl: "" };
    expect(imageCredit({ ...credit, artist: "Unknown author", license: "Public domain" }, "sr-Cyrl").text).toBe("Непознат аутор · Јавно власништво · Wikimedia Commons");
    expect(imageCredit({ ...credit, artist: "unknown author", license: "Public domain" }, "sr-Latn").text).toBe("Nepoznat autor · Javno vlasništvo · Wikimedia Commons");
    expect(imageCredit({ ...credit, artist: "Paja Jovanović", license: "CC BY-SA 4.0" }, "sr-Cyrl").text).toBe("Paja Jovanović · CC BY-SA 4.0 · Wikimedia Commons");
  });

  it("writes coat-of-arms alt text", () => {
    expect(armsAlt("House of Nemanjić", "en")).toBe("Coat of arms of the House of Nemanjić");
    expect(armsAlt("Yugoslavia", "en")).toBe("Coat of arms of Yugoslavia");
    expect(armsAlt("Serbian Despotate", "en")).toBe("Coat of arms of the Serbian Despotate");
    expect(armsAlt("Српско царство", "sr-Cyrl")).toBe("Грб: Српско царство");
    expect(armsAlt("Srpsko carstvo", "sr-Latn")).toBe("Grb: Srpsko carstvo");
  });

  it("threads the portrait into the person detail and link view models", () => {
    const lazar = findPerson(withImages, "lazar")!;
    expect(personDetail(withImages, lazar, "en").portrait?.src).toBe(lazarPortrait.url);
    expect(personLinkData(withImages, lazar, "en").image?.smallSrc).toBe(lazarPortrait.smallUrl);
    expect(personDetail(atlas, lazar, "en").portrait).toBeNull();
  });
});
