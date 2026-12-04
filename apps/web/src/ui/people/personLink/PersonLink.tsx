import type { Dynasty, ImageVM } from "@/types/history";
import Medallion from "@/ui/medallion/Medallion";

export type PersonLinkData = { id: string; name: string; nameCyr: string; dynasty: Dynasty; subtitle: string; image: ImageVM | null };

type PersonLinkProps = { person: PersonLinkData; variant: "row" | "node" | "inline"; size?: number; onOpen: () => void };

export default function PersonLink({ person, variant, size, onOpen }: PersonLinkProps) {
  if (variant === "inline") {
    return <button type="button" className="figlink" onClick={onOpen}>{person.name}</button>;
  }

  if (variant === "node") {
    return (
      <button type="button" className="tnode" onClick={onOpen}>
        <Medallion nameCyr={person.nameCyr} dynasty={person.dynasty} size={size ?? 58} image={person.image} />
        <span className="disp nm" style={{ fontSize: 16, lineHeight: 1.2 }}>{person.name}</span>
        <span className="mono" style={{ fontSize: 12, color: "var(--dim)" }}>{person.subtitle}</span>
      </button>
    );
  }

  return (
    <button type="button" className="who" onClick={onOpen} style={{ borderTop: "1px solid var(--line-soft)" }}>
      <Medallion nameCyr={person.nameCyr} dynasty={person.dynasty} size={size ?? 46} image={person.image} />
      <span style={{ minWidth: 0 }}>
        <span className="disp nm" style={{ display: "block", fontSize: 20, lineHeight: 1.1 }}>{person.name}</span>
        <span className="muted" style={{ display: "block", fontSize: 13, marginTop: 4 }}>{person.subtitle}</span>
      </span>
    </button>
  );
}
