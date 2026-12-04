import Link from "next/link";
import type { SyncEntityType } from "@srb/contracts";
import type { EntitySyncData, MediaView, SuggestionCard, WikiLinkView } from "@/types/sync";
import EntitySources from "@/components/wiki/entitySources/EntitySources";
import EntitySync from "@/components/wiki/entitySync/EntitySync";
import MediaToggle from "@/components/wiki/mediaToggle/MediaToggle";
import WikiLink from "@/components/wiki/wikiLink/WikiLink";
import { MethodBadge, OriginBadge } from "@/ui/sync/Badges";
import { ExternalLink } from "@/ui/suggestions/suggestion/Suggestion";
import styles from "@/ui/wiki/WikiPanel.module.css";

// Server-rendered; the link actions and image toggles are client islands. All text from Wikipedia,
// Commons and Claude is rendered as text; every href/src has already passed the URL guards.

type WikiPanelProps = {
  entityType: SyncEntityType;
  entityId: string;
  /** "person", "battle": for "Sync this person". */
  singular: string;
  link: WikiLinkView | null;
  /** Other sources and the latest per-record run. */
  sync: EntitySyncData;
  images: MediaView[];
  pending: SuggestionCard[];
  morePending: boolean;
  queueHref: string;
};

function Article({ link }: { link: WikiLinkView | null }) {
  if (!link) {
    return <p className={styles.muted}>Not linked. The next sync tries to match this record automatically, or link an article yourself.</p>;
  }

  return (
    <>
      <div className={styles.article}>
        {link.url ? (
          <ExternalLink href={link.url} className={styles.articleLink}>
            {link.title}
          </ExternalLink>
        ) : (
          <span className={styles.articleLink}>{link.title}</span>
        )}
        <MethodBadge method={link.method} label={link.methodLabel} />
      </div>
      <dl className={styles.meta}>
        <div>
          <dt>Wikidata</dt>
          <dd>{link.wikidataUrl && link.wikidataId ? <ExternalLink href={link.wikidataUrl}>{link.wikidataId}</ExternalLink> : "—"}</dd>
        </div>
        <div>
          <dt>Last synced</dt>
          <dd>{link.lastSynced}</dd>
        </div>
      </dl>
    </>
  );
}

function Attribution({ image }: { image: MediaView }) {
  return (
    <figcaption className={styles.attribution}>
      <span>{image.artist ?? "Unknown artist"}</span>
      {" · "}
      {image.licenseUrl ? <ExternalLink href={image.licenseUrl}>{image.license}</ExternalLink> : <span>{image.license}</span>}
      {image.sourceUrl ? (
        <>
          {" · "}
          <ExternalLink href={image.sourceUrl}>Commons</ExternalLink>
        </>
      ) : null}
      {image.credit && image.credit !== image.artist ? <span className={styles.credit}>{image.credit}</span> : null}
    </figcaption>
  );
}

function MediaItem({ image }: { image: MediaView }) {
  return (
    <li>
      <figure className={styles.figure} data-hidden={image.hidden ? "true" : "false"}>
        <div className={styles.frame}>
          {image.src ? (
            // Plain <img>: Commons thumbnails, sized from the stored dimensions to avoid layout shift.
            <img className={styles.image} src={image.src} width={image.width} height={image.height} alt={image.alt} loading="lazy" decoding="async" referrerPolicy="no-referrer" />
          ) : (
            <span className={styles.noPreview}>No preview: the image is not hosted on upload.wikimedia.org.</span>
          )}
          {image.hidden ? <span className={styles.hiddenTag}>Hidden</span> : null}
        </div>
        <span className={styles.role}>{image.roleLabel}</span>
        <Attribution image={image} />
        <MediaToggle id={image.id} hidden={image.hidden} alt={image.alt} roleLabel={image.roleLabel} />
      </figure>
    </li>
  );
}

/** Ordered by role (see toMediaViews); each figure names its role. */
function Images({ images }: { images: MediaView[] }) {
  if (images.length === 0) {
    return <p className={styles.muted}>No images yet. Once the record is linked, the next sync attaches free images from Wikimedia Commons.</p>;
  }

  return (
    <ul className={styles.grid}>
      {images.map((image) => (
        <MediaItem key={image.id} image={image} />
      ))}
    </ul>
  );
}

const TITLE = "Sources & sync";

/** Other sources + the Sync button; one quiet line when this api doesn't serve them. */
function SourcesAndSync({ entityType, entityId, singular, sync, queueHref }: Pick<WikiPanelProps, "entityType" | "entityId" | "singular" | "sync" | "queueHref">) {
  if (!sync.available) {
    return (
      <div className={styles.section}>
        <h3 className={styles.subtitle}>Other sources</h3>
        <p className={sync.tone === "error" ? styles.error : styles.muted} role={sync.tone === "error" ? "alert" : undefined}>
          {sync.message}
        </p>
      </div>
    );
  }

  return (
    <>
      <EntitySources entityType={entityType} entityId={entityId} sources={sync.sources} canAdd={sync.canAdd} />
      <EntitySync entityType={entityType} entityId={entityId} singular={singular} run={sync.run} queueHref={queueHref} />
    </>
  );
}

function Pending({ pending, morePending, queueHref }: { pending: SuggestionCard[]; morePending: boolean; queueHref: string }) {
  if (pending.length === 0) {
    return <p className={styles.muted}>No pending suggestions for this record.</p>;
  }

  return (
    <>
      <ul className={styles.pending}>
        {pending.map((card) => (
          <li key={card.id} className={styles.pendingItem}>
            <span className={styles.pendingKind}>{card.kindLabel}</span>
            <OriginBadge origin={card.origin} label={card.originLabel} />
            <span className={styles.pendingText}>{card.summary}</span>
          </li>
        ))}
      </ul>
      <Link href={queueHref}>{morePending ? "See all in the review queue" : "Review in the queue"}</Link>
    </>
  );
}

export default function WikiPanel({ entityType, entityId, singular, link, sync, images, pending, morePending, queueHref }: WikiPanelProps) {
  const hidden = images.filter((image) => image.hidden).length;

  return (
    <section className={styles.panel} aria-labelledby="wiki-panel-title">
      <div className={styles.head}>
        <h2 id="wiki-panel-title" className={styles.title}>
          {TITLE}
        </h2>
      </div>

      <div className={styles.section}>
        <h3 className={styles.subtitle}>Linked article</h3>
        <Article link={link} />
        <WikiLink entityType={entityType} entityId={entityId} currentTitle={link?.title ?? null} />
      </div>

      <SourcesAndSync entityType={entityType} entityId={entityId} singular={singular} sync={sync} queueHref={queueHref} />

      <div className={styles.section}>
        <h3 className={styles.subtitle}>
          Images{images.length > 0 ? ` (${images.length}${hidden > 0 ? `, ${hidden} hidden` : ""})` : ""}
        </h3>
        <Images images={images} />
      </div>

      <div className={styles.section}>
        <h3 className={styles.subtitle}>Pending suggestions</h3>
        <Pending pending={pending} morePending={morePending} queueHref={queueHref} />
      </div>
    </section>
  );
}

WikiPanel.Loading = function WikiPanelLoading() {
  return <span className={styles.skeleton} aria-busy="true" aria-label="Loading sources and sync" />;
};

WikiPanel.Unavailable = function WikiPanelUnavailable() {
  return (
    <section className={styles.panel} aria-labelledby="wiki-panel-title">
      <h2 id="wiki-panel-title" className={styles.title}>
        {TITLE}
      </h2>
      <p className={styles.muted}>Wikipedia data unavailable.</p>
    </section>
  );
};

WikiPanel.Error = function WikiPanelError({ message }: { message: string }) {
  return (
    <section className={styles.panel} aria-labelledby="wiki-panel-title">
      <h2 id="wiki-panel-title" className={styles.title}>
        {TITLE}
      </h2>
      <p className={styles.error} role="alert">
        Couldn&apos;t load Wikipedia data. {message}
      </p>
    </section>
  );
};
