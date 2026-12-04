import "server-only";
import { cache } from "react";
import { API_VERSION_PREFIX, ATLAS_CACHE_TAG, type Locale } from "@srb/contracts";
import { apiUrl, contentRevalidateSeconds } from "@/services/config/serverConfig";
import type { Atlas } from "@/types/history";

const ATLAS_KEYS = ["eras", "people", "battles", "reigns", "dynasties", "cities", "places"] as const;

export class ContentLoadError extends Error {
  readonly url: string;
  readonly status: number | null;

  constructor(url: string, status: number | null, detail: string, cause?: unknown) {
    super(`Failed to load the atlas from ${url} (${status === null ? "no response" : `HTTP ${status}`}): ${detail}. Check that API_URL points at a running api.`, { cause });
    this.name = "ContentLoadError";
    this.url = url;
    this.status = status;
  }
}

function atlasUrl(locale: Locale): string {
  return `${apiUrl()}${API_VERSION_PREFIX}/atlas?locale=${encodeURIComponent(locale)}`;
}

async function request(url: string): Promise<Response> {
  try {
    return await fetch(url, {
      headers: { accept: "application/json" },
      next: { revalidate: contentRevalidateSeconds(), tags: [ATLAS_CACHE_TAG] },
    });
  } catch (error) {
    throw new ContentLoadError(url, null, error instanceof Error ? error.message : "network error", error);
  }
}

type AtlasRecord = Omit<Atlas, "images"> & { images?: unknown };

function isAtlas(value: unknown): value is AtlasRecord {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const record = value as Record<string, unknown>;
  return ATLAS_KEYS.every((key) => Array.isArray(record[key]));
}

/** `images` is newer than the rest of the payload: an api without it still renders, with the drawn fallbacks. */
function withImages(record: AtlasRecord): Atlas {
  return { ...record, images: Array.isArray(record.images) ? (record.images as Atlas["images"]) : [] };
}

async function readAtlas(url: string, response: Response): Promise<Atlas> {
  let body: unknown;

  try {
    body = await response.json();
  } catch (error) {
    throw new ContentLoadError(url, response.status, "response body is not valid JSON", error);
  }

  if (!isAtlas(body)) {
    throw new ContentLoadError(url, response.status, "response is not an Atlas payload");
  }

  return withImages(body);
}

async function fetchAtlas(locale: Locale): Promise<Atlas> {
  const url = atlasUrl(locale);
  const response = await request(url);

  if (!response.ok) {
    throw new ContentLoadError(url, response.status, response.statusText || "unexpected status");
  }

  return readAtlas(url, response);
}

/** The atlas as `locale` reads it; the api localizes it (`GET /v1/atlas?locale=`). */
export const getAtlas = cache(async function getAtlas(locale: Locale): Promise<Atlas> {
  return fetchAtlas(locale);
});
