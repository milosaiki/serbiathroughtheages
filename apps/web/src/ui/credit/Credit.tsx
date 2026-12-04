import type { ImageCredit } from "@/types/history";

type CreditProps = { credit: ImageCredit; style?: React.CSSProperties };

function External({ href, newTab, children }: { href: string; newTab: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <span className="vh"> {newTab}</span>
    </a>
  );
}

/** "artist · license · Wikimedia Commons": the attribution the free licenses require. Hidden with its image if that fails to load. */
export default function Credit({ credit, style }: CreditProps) {
  return (
    <p className="credit" style={style}>
      {credit.artist ? (
        <>
          <span className="credit-artist" title={credit.artist}>{credit.artist}</span>
          <span aria-hidden="true"> · </span>
        </>
      ) : null}
      {credit.licenseUrl ? <External href={credit.licenseUrl} newTab={credit.newTab}>{credit.license}</External> : <span>{credit.license}</span>}
      <span aria-hidden="true"> · </span>
      {credit.sourceUrl ? <External href={credit.sourceUrl} newTab={credit.newTab}>Wikimedia Commons</External> : <span>Wikimedia Commons</span>}
    </p>
  );
}
