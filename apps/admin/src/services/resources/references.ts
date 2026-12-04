import type { Resource } from "@srb/contracts";
import type { ReferenceLink } from "@/types/form";
import { RESOURCE_META, editHref, isResource } from "@/services/resources/meta";

export type ParsedReference = { resource: Resource | null; type: string; id: string };

/** "battles:kosovo" → { resource: "battles", id: "kosovo" }. Unknown prefixes keep resource null. */
export function parseReference(reference: string): ParsedReference {
  const separator = reference.indexOf(":");

  if (separator === -1) {
    return { resource: null, type: "", id: reference };
  }

  const type = reference.slice(0, separator);
  const id = reference.slice(separator + 1);

  return { resource: isResource(type) ? type : null, type, id };
}

export type LabelLookup = (resource: Resource, id: string) => string | undefined;

export function toReferenceLinks(references: string[], lookup: LabelLookup = () => undefined): ReferenceLink[] {
  return references.map((reference) => {
    const parsed = parseReference(reference);

    if (!parsed.resource) {
      return { resource: null, id: parsed.id, label: reference, href: null };
    }

    return {
      resource: parsed.resource,
      id: parsed.id,
      label: lookup(parsed.resource, parsed.id) ?? parsed.id,
      href: editHref(parsed.resource, parsed.id),
    };
  });
}

function groupLabel(link: ReferenceLink): string {
  return link.resource ? RESOURCE_META[link.resource].label.toLowerCase() : "other records";
}

/** "Can't delete: used by battles Kosovo (1389), Maritsa (1371); reigns #12 Lazar (1371–1389)". */
export function describeReferences(links: ReferenceLink[]): string {
  if (links.length === 0) {
    return "Can't delete: other records still use this one.";
  }

  const groups = new Map<string, string[]>();

  for (const link of links) {
    const key = groupLabel(link);
    groups.set(key, [...(groups.get(key) ?? []), link.label]);
  }

  const parts = [...groups.entries()].map(([group, labels]) => `${group} ${labels.join(", ")}`);

  return `Can't delete: used by ${parts.join("; ")}.`;
}
