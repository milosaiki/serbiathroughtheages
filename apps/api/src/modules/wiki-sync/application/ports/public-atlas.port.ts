// PORT: the public atlas (GET /v1/atlas) includes visible media, so media writes must refresh it.

/**
 * Told after media that the atlas shows changed: a run inserted images, an admin hid or unhid one,
 * or visible images were dropped with a wiki link. Must not throw and must not block the caller:
 * implementations do their side effects (cache invalidation, web revalidation) fire-and-forget.
 */
export abstract class PublicAtlas {
  abstract mediaChanged(): void;
}
