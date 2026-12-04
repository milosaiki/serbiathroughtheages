import { describe, expect, it } from "vitest";
import { wikiLinkSetSchema } from "@srb/contracts";
import { altFromFile, hostOf, isUnresolvedWikipediaLink, safeExternalUrl, safeImageUrl, safeLicenseUrl, safeSourceUrl, sourceSiteName, wikidataUrl } from "@/services/sync/urls";

describe("safeImageUrl", () => {
  it("accepts https on upload.wikimedia.org only", () => {
    const url = "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Gracanica.jpg/640px-Gracanica.jpg";

    expect(safeImageUrl(url)).toBe(url);
  });

  it.each([
    "http://upload.wikimedia.org/a.jpg",
    "https://upload.wikimedia.org.evil.example/a.jpg",
    "https://evil.example/upload.wikimedia.org/a.jpg",
    "https://commons.wikimedia.org/wiki/File:A.jpg",
    "https://user:pass@upload.wikimedia.org/a.jpg",
    "https://upload.wikimedia.org:8443/a.jpg",
    "javascript:alert(1)",
    "data:image/png;base64,AAAA",
    "//upload.wikimedia.org/a.jpg",
    "",
  ])("rejects %s", (url) => {
    expect(safeImageUrl(url)).toBeNull();
  });

  it("rejects non-strings", () => {
    expect(safeImageUrl(null)).toBeNull();
    expect(safeImageUrl({ href: "https://upload.wikimedia.org/a.jpg" })).toBeNull();
  });
});

describe("safeSourceUrl", () => {
  it.each([
    "https://en.wikipedia.org/wiki/Battle_of_Kosovo",
    "https://sr.wikipedia.org/wiki/%D0%9A%D0%BE%D1%81%D0%BE%D0%B2%D0%BE",
    "https://en.m.wikipedia.org/wiki/Studenica",
    "https://www.wikidata.org/wiki/Q181947",
    "https://commons.wikimedia.org/wiki/File:Studenica.jpg",
  ])("accepts %s", (url) => {
    expect(safeSourceUrl(url)).toBe(url);
  });

  it.each([
    "http://en.wikipedia.org/wiki/Kosovo",
    "https://wikipedia.org/wiki/Kosovo",
    "https://en.wikipedia.org.evil.example/wiki/Kosovo",
    "https://evilwikipedia.org/wiki/Kosovo",
    "https://wikidata.org/wiki/Q1",
    "https://upload.wikimedia.org/a.jpg",
    "https://example.com/?u=https://en.wikipedia.org",
    "javascript://en.wikipedia.org/%0aalert(1)",
    "not a url",
  ])("rejects %s", (url) => {
    expect(safeSourceUrl(url)).toBeNull();
  });

  it("normalises the host case", () => {
    expect(safeSourceUrl("https://EN.Wikipedia.org/wiki/X")).toBe("https://en.wikipedia.org/wiki/X");
  });
});

describe("safeLicenseUrl", () => {
  it("also allows creativecommons.org deeds", () => {
    expect(safeLicenseUrl("https://creativecommons.org/licenses/by-sa/4.0")).toBe("https://creativecommons.org/licenses/by-sa/4.0");
    expect(safeLicenseUrl("https://en.wikipedia.org/wiki/Public_domain")).toBe("https://en.wikipedia.org/wiki/Public_domain");
    expect(safeLicenseUrl("http://creativecommons.org/licenses/by/2.0")).toBeNull();
    expect(safeLicenseUrl("https://www.gnu.org/copyleft/fdl.html")).toBeNull();
  });
});

describe("sourceSiteName", () => {
  it("names the site for link labels", () => {
    expect(sourceSiteName("https://sr.wikipedia.org/wiki/X")).toBe("Wikipedia");
    expect(sourceSiteName("https://www.wikidata.org/wiki/Q1")).toBe("Wikidata");
    expect(sourceSiteName("https://commons.wikimedia.org/wiki/File:X.jpg")).toBe("Wikimedia Commons");
  });
});

describe("wikidataUrl", () => {
  it("builds the item page only for plain Q ids", () => {
    expect(wikidataUrl("Q181947")).toBe("https://www.wikidata.org/wiki/Q181947");
    expect(wikidataUrl("Q0")).toBeNull();
    expect(wikidataUrl("P31")).toBeNull();
    expect(wikidataUrl("Q1/../../evil")).toBeNull();
    expect(wikidataUrl(null)).toBeNull();
  });
});

describe("altFromFile", () => {
  it("drops the extension and underscores", () => {
    expect(altFromFile("Studenica_monastery.jpg")).toBe("Studenica monastery");
    expect(altFromFile("File:Battle of Kosovo, Adam Stefanović.JPEG")).toBe("Battle of Kosovo, Adam Stefanović");
    expect(altFromFile("Map.v2.svg")).toBe("Map.v2");
    expect(altFromFile(".png")).toBe("Image from Wikimedia Commons");
  });
});

describe("isUnresolvedWikipediaLink", () => {
  function parsedTitle(input: string): string {
    return wikiLinkSetSchema.parse({ wikipediaTitle: input }).wikipediaTitle;
  }

  it("passes titles and English article URLs (which the shared schema turns into titles)", () => {
    expect(parsedTitle("https://en.wikipedia.org/wiki/Serbian_Empire")).toBe("Serbian Empire");
    expect(parsedTitle("https://en.m.wikipedia.org/wiki/Battle_of_Kosovo#Aftermath")).toBe("Battle of Kosovo");
    expect(isUnresolvedWikipediaLink(parsedTitle("https://en.wikipedia.org/wiki/Serbian_Empire"))).toBe(false);
    expect(isUnresolvedWikipediaLink(parsedTitle("Stefan Dušan"))).toBe(false);
    expect(isUnresolvedWikipediaLink("Kingdom of Serbia (medieval)")).toBe(false);
  });

  it.each(["https://sr.wikipedia.org/wiki/Српско_царство", "https://en.wikipedia.org/w/index.php?title=Serbian_Empire", "en.wikipedia.org/wiki/Serbian_Empire", "http://example.com/x"])("flags %s", (input) => {
    expect(isUnresolvedWikipediaLink(parsedTitle(input))).toBe(true);
  });
});

describe("safeExternalUrl", () => {
  it("accepts any plain https page", () => {
    expect(safeExternalUrl("https://www.britannica.com/biography/Lazar-Hrebeljanovic")).toBe("https://www.britannica.com/biography/Lazar-Hrebeljanovic");
    expect(safeExternalUrl("https://en.wikipedia.org/wiki/Serbian_Empire")).toBe("https://en.wikipedia.org/wiki/Serbian_Empire");
  });

  it.each(["http://britannica.com/x", "https://user:pass@britannica.com/x", "https://britannica.com:8443/x", "javascript:alert(1)", "data:text/html,x", "", 7, null])(
    "rejects %s",
    (value) => {
      expect(safeExternalUrl(value)).toBeNull();
    },
  );
});

describe("hostOf", () => {
  it("drops a leading www.", () => {
    expect(hostOf("https://www.britannica.com/biography/Lazar")).toBe("britannica.com");
    expect(hostOf("https://en.wikipedia.org/wiki/Serbia")).toBe("en.wikipedia.org");
  });

  it("returns null for text that is not a URL", () => {
    expect(hostOf("britannica.com/x")).toBeNull();
  });
});
