import "server-only";
import type { Resource } from "@srb/contracts";
import { config } from "@/services/config";
import { RESOURCE_META } from "@/services/resources/meta";

export function publicSiteUrl(): string {
  return config.publicSiteUrl;
}

/** Public detail page for the entity, when the site has one (battles, people, dynasties). */
export function publicUrlFor(resource: Resource, id: string): string | null {
  if (!RESOURCE_META[resource].publicPage) {
    return null;
  }

  return `${config.publicSiteUrl}/${resource}/${encodeURIComponent(id)}`;
}
