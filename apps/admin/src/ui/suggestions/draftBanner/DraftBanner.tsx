import Link from "next/link";
import type { SuggestionCard } from "@/types/sync";
import { OriginBadge } from "@/ui/sync/Badges";
import { ExternalLink } from "@/ui/suggestions/suggestion/Suggestion";
import Notice from "@/ui/form/Notice";
import styles from "@/ui/suggestions/draftBanner/DraftBanner.module.css";

/** Shown above a create form prefilled from a "create" suggestion. Draft text is untrusted: plain text only. */
export default function DraftBanner({ card }: { card: SuggestionCard }) {
  const title = card.body.kind === "create" ? card.body.title : null;

  return (
    <section className={styles.banner} aria-labelledby="draft-banner-title">
      <div className={styles.head}>
        <h2 id="draft-banner-title" className={styles.title}>
          Drafted from Wikipedia — verify every field
        </h2>
        <OriginBadge origin={card.origin} label={card.originLabel} />
      </div>
      <p className={styles.text}>
        Only fields this form knows were filled in; complete the rest. Creating the record also accepts the suggestion
        {title ? (
          <>
            {" "}
            for <span className={styles.value}>“{title}”</span>
          </>
        ) : null}
        .
      </p>
      {card.evidence ? <blockquote className={styles.evidence}>{card.evidence}</blockquote> : null}
      <div className={styles.links}>
        {card.sourceUrl && card.sourceLabel ? <ExternalLink href={card.sourceUrl}>{card.sourceLabel}</ExternalLink> : null}
        <Link href="/suggestions?kind=create">Back to the review queue</Link>
      </div>
    </section>
  );
}

DraftBanner.Gone = function DraftBannerGone() {
  return (
    <Notice tone="info" title="This suggestion is no longer pending." actions={<Link href="/suggestions">Open the review queue</Link>}>
      It was accepted, rejected or set aside since the link was made. The form below is blank.
    </Notice>
  );
};

DraftBanner.Error = function DraftBannerError({ message }: { message: string }) {
  return (
    <Notice tone="error" title="Couldn't load the suggestion.">
      {message} The form below is blank.
    </Notice>
  );
};
