import Link from "next/link";
import type { Decision, SuggestionBody, SuggestionCard } from "@/types/sync";
import { OriginBadge, SuggestionStatusBadge } from "@/ui/sync/Badges";
import controls from "@/ui/form/controls.module.css";
import styles from "@/ui/suggestions/Suggestions.module.css";

// Every string here is untrusted (Wikipedia, Wikidata, Claude): rendered as React text only.

type SuggestionProps = {
  card: SuggestionCard;
  /** The decision in flight for this card, if any. */
  pending: Decision | null;
  /** Another decision is in flight. */
  disabled: boolean;
  onDecide: (decision: Decision) => void;
};

export function ExternalLink({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <a href={href} className={className} target="_blank" rel="noopener noreferrer">
      {children} <span aria-hidden="true">↗</span>
      <span className="visually-hidden">(opens in a new tab)</span>
    </a>
  );
}

function LinkBody({ body }: { body: Extract<SuggestionBody, { kind: "link" }> }) {
  return (
    <div className={styles.body}>
      <span className={styles.label}>Proposed article</span>
      <span className={styles.value}>{body.title}</span>
      {body.url ? (
        <ExternalLink href={body.url} className={styles.url}>
          {body.url}
        </ExternalLink>
      ) : null}
    </div>
  );
}

function FieldBody({ body }: { body: Extract<SuggestionBody, { kind: "field" }> }) {
  return (
    <div className={styles.body}>
      <span className={styles.label}>{body.field}</span>
      <dl className={styles.diff} data-layout={body.long ? "stacked" : "inline"}>
        <div className={styles.diffCell}>
          <dt className={styles.label}>Current</dt>
          <dd>{body.current}</dd>
        </div>
        <div className={`${styles.diffCell} ${styles.proposed}`}>
          <dt className={styles.label}>Proposed</dt>
          <dd>{body.proposed}</dd>
        </div>
      </dl>
      {body.distance ? <span className={styles.distance}>Moves the point by {body.distance}.</span> : null}
    </div>
  );
}

function EventBody({ body }: { body: Extract<SuggestionBody, { kind: "event" }> }) {
  return (
    <div className={styles.body}>
      <span className={styles.label}>
        Event for {body.era.href ? <Link href={body.era.href}>{body.era.label}</Link> : body.era.label}
      </span>
      <p className={styles.event}>
        <span className={styles.year}>{body.year}</span>
        <span className={styles.value}>{body.text}</span>
      </p>
    </div>
  );
}

function ItemBody({ body }: { body: Extract<SuggestionBody, { kind: "item" }> }) {
  return (
    <div className={styles.body}>
      <span className={styles.label}>{body.label}</span>
      <span className={styles.value}>{body.text}</span>
    </div>
  );
}

function CreateBody({ body }: { body: Extract<SuggestionBody, { kind: "create" }> }) {
  return (
    <div className={styles.body}>
      <span className={styles.label}>{body.title ? `Draft from “${body.title}”` : "Draft"}</span>
      {body.details.length > 0 ? (
        <dl className={styles.details}>
          {body.details.map((detail) => (
            <div key={detail.label}>
              <dt>{detail.label}</dt>
              <dd>{detail.value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className={styles.muted}>The draft has no usable fields yet. You fill them in on the next screen.</p>
      )}
    </div>
  );
}

function Body({ body }: { body: SuggestionBody }) {
  switch (body.kind) {
    case "link":
      return <LinkBody body={body} />;
    case "field":
      return <FieldBody body={body} />;
    case "event":
      return <EventBody body={body} />;
    case "item":
      return <ItemBody body={body} />;
    case "create":
      return <CreateBody body={body} />;
  }
}

function Title({ card, id }: { card: SuggestionCard; id: string }) {
  if (card.body.kind === "create") {
    return (
      <h3 id={id} className={styles.title}>
        New {card.body.resourceLabel}
      </h3>
    );
  }

  return (
    <h3 id={id} className={styles.title}>
      {card.target?.href ? <Link href={card.target.href}>{card.target.label}</Link> : card.target?.label}
    </h3>
  );
}

function Actions({ card, pending, disabled, onDecide }: SuggestionProps) {
  const busy = pending !== null || disabled;

  return (
    <div className={styles.buttons}>
      {card.body.kind === "create" ? (
        <Link href={card.body.reviewHref} className={`${controls.button} ${controls.primary}`}>
          Review &amp; create
        </Link>
      ) : (
        <button type="button" className={`${controls.button} ${controls.primary}`} disabled={busy} onClick={() => onDecide("accept")}>
          {pending === "accept" ? "Accepting…" : "Accept"}
        </button>
      )}
      <button type="button" className={controls.button} disabled={busy} onClick={() => onDecide("reject")}>
        {pending === "reject" ? "Rejecting…" : "Reject"}
      </button>
    </div>
  );
}

export default function Suggestion(props: SuggestionProps) {
  const { card, pending } = props;
  const titleId = `suggestion-${card.id}`;

  return (
    <article className={styles.card} aria-labelledby={titleId} aria-busy={pending !== null}>
      <div className={styles.head}>
        <span className={styles.kind}>{card.kindLabel}</span>
        <OriginBadge origin={card.origin} label={card.originLabel} />
        {card.status !== "pending" ? <SuggestionStatusBadge status={card.status} label={card.statusLabel} /> : null}
        <span className={styles.date}>Suggested {card.createdAt}</span>
      </div>

      <Title card={card} id={titleId} />
      <Body body={card.body} />

      {card.evidence ? (
        <figure className={styles.body}>
          <figcaption className={styles.label}>
            Evidence
            {card.sourceHost ? <span className={styles.from}> from {card.sourceHost}</span> : null}
          </figcaption>
          <blockquote className={styles.evidence}>{card.evidence}</blockquote>
        </figure>
      ) : null}

      <div className={styles.foot}>
        {card.sourceUrl && card.sourceLabel ? (
          <ExternalLink href={card.sourceUrl} className={styles.source}>
            {card.sourceLabel}
          </ExternalLink>
        ) : (
          <span className={styles.muted}>No source link</span>
        )}
        {card.status === "pending" ? <Actions {...props} /> : <span className={styles.muted}>{card.decision}</span>}
      </div>
    </article>
  );
}
