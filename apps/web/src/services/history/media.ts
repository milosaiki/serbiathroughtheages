// Atlas images → display-ready view models. Pure. The api only stores upload.wikimedia.org files,
// but every URL is still checked here so views never render an unchecked src or href.
import type { Atlas, AtlasImage, DynastyTree, Era, ImageCredit, ImageVM, Person } from "@/types/history";
import type { Locale } from "@/services/i18n/locales";
import { format, getMessages, type Messages } from "@/services/i18n/messages";
import { findImage } from "./selectors";

const IMAGE_HOST = "upload.wikimedia.org";
const SOURCE_HOST = "commons.wikimedia.org";
/** License deeds live on creativecommons.org; Commons links the rest (PD, GFDL…) to wiki pages. */
const LICENSE_HOSTS = new Set(["creativecommons.org", "commons.wikimedia.org", "en.wikipedia.org", "www.gnu.org"]);
const SMALL_WIDTH = 250;
const LARGE_WIDTH = 960;

function parseHttps(value: unknown): URL | null {
  if (typeof value !== "string" || value.length === 0 || value.length > 2048) {
    return null;
  }
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username !== "" || url.password !== "" || url.port !== "") {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}

function urlOnHost(value: unknown, hosts: ReadonlySet<string>): string | null {
  const url = parseHttps(value);
  return url && hosts.has(url.hostname) ? url.href : null;
}

const IMAGE_HOSTS: ReadonlySet<string> = new Set([IMAGE_HOST]);
const SOURCE_HOSTS: ReadonlySet<string> = new Set([SOURCE_HOST]);

function plainText(value: string | null): string | null {
  const text = value?.replace(/\s+/g, " ").trim() ?? "";
  return text.length > 0 ? text : null;
}

function dimension(value: number): number {
  return Number.isFinite(value) && value > 0 ? Math.round(value) : 1;
}

/** Commons writes these two phrases in English; names and licence codes ("CC BY-SA 4.0") stay as they are. */
function commonsPhrase(text: string | null, m: Messages["media"]): string | null {
  const key = text?.toLowerCase();
  if (key === "unknown author") {
    return m.unknownAuthor;
  }
  if (key === "public domain") {
    return m.publicDomain;
  }
  return text;
}

export function imageCredit(image: Pick<AtlasImage, "artist" | "license" | "licenseUrl" | "sourceUrl">, locale: Locale): ImageCredit {
  const m = getMessages(locale).media;
  const artist = commonsPhrase(plainText(image.artist), m);
  const license = commonsPhrase(plainText(image.license), m) ?? m.freeLicense;
  return {
    artist,
    license,
    licenseUrl: urlOnHost(image.licenseUrl, LICENSE_HOSTS),
    sourceUrl: urlOnHost(image.sourceUrl, SOURCE_HOSTS),
    text: [artist, license, "Wikimedia Commons"].filter((part) => part !== null).join(" · "),
    newTab: m.newTab,
  };
}

/** Null when the file is not on upload.wikimedia.org: render the drawn fallback instead. */
export function toImageVM(image: AtlasImage | undefined, alt: string, locale: Locale): ImageVM | null {
  const src = image ? urlOnHost(image.url, IMAGE_HOSTS) : null;
  if (!image || !src) {
    return null;
  }
  const width = dimension(image.width);
  const height = dimension(image.height);
  const smallSrc = urlOnHost(image.smallUrl, IMAGE_HOSTS) ?? src;
  const srcSet = smallSrc === src ? undefined : `${smallSrc} ${Math.min(SMALL_WIDTH, width)}w, ${src} ${Math.min(LARGE_WIDTH, width)}w`;
  const credit = imageCredit(image, locale);
  const m = getMessages(locale).media;
  return {
    src,
    smallSrc,
    srcSet,
    width,
    height,
    alt,
    credit,
    title: format(m.imageTitle, { alt, credit: credit.text }),
    portraitTitle: format(m.portraitTitle, { credit: credit.text }),
  };
}

const NEEDS_ARTICLE = /^(?:Grand|Kingdom|Principality|Republic|Serbian|Socialist|Federal|Despotate|Empire|House|Houses)\b/;

/** English: "Coat of arms of the Serbian Empire", "Coat of arms of Yugoslavia". Serbian: "Грб: Српско царство". */
export function armsAlt(name: string, locale: Locale): string {
  if (locale !== "en") {
    return format(getMessages(locale).media.arms, { name });
  }
  if (/^the /i.test(name)) {
    return `Coat of arms of the ${name.slice(4)}`;
  }
  return NEEDS_ARTICLE.test(name) ? `Coat of arms of the ${name}` : `Coat of arms of ${name}`;
}

/** English: "Flag of the Serbian Empire", "Flag of Yugoslavia". Serbian: "Застава: Српско царство". */
export function flagAlt(name: string, locale: Locale): string {
  if (locale !== "en") {
    return format(getMessages(locale).media.flag, { name });
  }
  return armsAlt(name, locale).replace(/^Coat of arms of/, "Flag of");
}

export function personPortrait(atlas: Atlas, person: Pick<Person, "id" | "name">, locale: Locale): ImageVM | null {
  const alt = format(getMessages(locale).media.portrait, { name: person.name });
  return toImageVM(findImage(atlas, "people", person.id, "image"), alt, locale);
}

/** The era's coat of arms, else its flag; null → the drawn emblem. */
export function eraArms(atlas: Atlas, era: Pick<Era, "id" | "name">, locale: Locale): ImageVM | null {
  return (
    toImageVM(findImage(atlas, "eras", era.id, "coat-of-arms"), armsAlt(era.name, locale), locale) ??
    toImageVM(findImage(atlas, "eras", era.id, "flag"), flagAlt(era.name, locale), locale)
  );
}

export function dynastyArms(atlas: Atlas, tree: Pick<DynastyTree, "id" | "name">, locale: Locale): ImageVM | null {
  return toImageVM(findImage(atlas, "dynasties", tree.id, "coat-of-arms"), armsAlt(tree.name, locale), locale);
}

/** Era id → its coat of arms, for the header badge (which only knows the current era id). */
export function eraArmsById(atlas: Atlas, locale: Locale): Record<string, ImageVM> {
  const result: Record<string, ImageVM> = {};
  for (const era of atlas.eras) {
    const arms = eraArms(atlas, era, locale);
    if (arms) {
      result[era.id] = arms;
    }
  }
  return result;
}
