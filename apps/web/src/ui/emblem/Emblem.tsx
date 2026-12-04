import type { ImageVM } from "@/types/history";
import type { EmblemKind } from "@/services/history/tone";

type EmblemProps = {
  /** The drawn emblem: shown when there is no image, or if the image fails to load. */
  kind?: EmblemKind;
  /** A Commons coat of arms, shown uncropped in the same square. */
  image?: ImageVM | null;
  size?: number;
  /** Accessible name. Without it the emblem is decorative. */
  title?: string;
  eager?: boolean;
};

const SHIELD = "M10 6H90V48C90 74 70 88 50 96C30 88 10 74 10 48Z";
const EAGLE_HALF =
  "M50 34C54 30 56 26 57 22L59 16C61 12 67 11 70 14L75 17L70 19L72 22L66 21C63 22 61 26 60 31L62 34L70 26L78 20L88 14L94 13L91 20L96 22L91 27L96 30L90 34L95 38L88 41L92 46L84 47L86 52L77 51L66 50L60 54L58 62L62 68L67 70L64 72L60 70L61 74L57 72L55 66L54 70L58 80L54 79L55 86L50 84Z";
const CROWN = "M39 13L41 3L45.5 8L50 1L54.5 8L59 3L61 13Z";
const STAR = "M50 6L54.7 20.5H70L57.6 29.4L62.4 44L50 35L37.6 44L42.4 29.4L30 20.5H45.3Z";
const FLAME = "M0 0C-4 -6 -3 -12 0 -18C3 -12 4 -6 0 0Z";

function Eagle({ fill, crown, crownFill }: { fill: string; crown?: boolean; crownFill?: string }) {
  return (
    <g>
      <path d={EAGLE_HALF} fill={fill} />
      <path d={EAGLE_HALF} fill={fill} transform="translate(100 0) scale(-1 1)" />
      {crown ? <path d={CROWN} fill={crownFill ?? fill} /> : null}
    </g>
  );
}

function SerbianCross({ color, width = 5 }: { color: string; width?: number }) {
  return (
    <g fill="none" stroke={color} strokeWidth={width} strokeLinecap="butt">
      <path d="M50 12V88M12 50H88" />
      <path d="M38 22A10 10 0 1 0 38 40" />
      <path d="M62 22A10 10 0 1 1 62 40" />
      <path d="M38 60A10 10 0 1 0 38 78" />
      <path d="M62 60A10 10 0 1 1 62 78" />
    </g>
  );
}

function CrossShield({ x, y, s, field, cross }: { x: number; y: number; s: number; field: string; cross: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d={SHIELD} fill={field} stroke={cross} strokeWidth="4" />
      <SerbianCross color={cross} width={7} />
    </g>
  );
}

function QuarteredShield({ x, y, s, field, line }: { x: number; y: number; s: number; field: string; line: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d={SHIELD} fill={field} stroke={line} strokeWidth="5" />
      <path d="M50 6V94M10 46H90" fill="none" stroke={line} strokeWidth="6" />
    </g>
  );
}

function Art({ kind }: { kind: EmblemKind }) {
  if (kind === "nemanjic-eagle") {
    return (
      <>
        <path d={SHIELD} fill="#8E1C1C" stroke="#E0B252" strokeWidth="3" />
        <g transform="translate(15 14) scale(.7)"><Eagle fill="#F3D27A" /></g>
      </>
    );
  }
  if (kind === "serbian-cross") {
    return <SerbianCross color="#C9935A" width={6} />;
  }
  if (kind === "principality-shield") {
    return (
      <>
        <path d={CROWN} fill="#E8C27A" transform="translate(-10 -1) scale(1.2)" />
        <g transform="translate(14 16) scale(.72)"><path d={SHIELD} fill="#B0262B" stroke="#E8C27A" strokeWidth="4" /><SerbianCross color="#F4EBD2" width={7} /></g>
      </>
    );
  }
  if (kind === "kingdom-eagle") {
    return (
      <>
        <Eagle fill="#F1ECE0" crown crownFill="#CDB06A" />
        <CrossShield x={39} y={36} s={0.22} field="#B0262B" cross="#F1ECE0" />
      </>
    );
  }
  if (kind === "royal-eagle") {
    return (
      <>
        <Eagle fill="#D9DEE6" crown crownFill="#D9DEE6" />
        <CrossShield x={39} y={36} s={0.22} field="#1F3D7A" cross="#D9DEE6" />
      </>
    );
  }
  if (kind === "socialist-star") {
    return (
      <>
        <path d={STAR} fill="#E2443A" />
        {[-50, -30, -10, 10, 30, 50].map((a) => (
          <g key={a} transform={`translate(50 92) rotate(${a}) translate(0 -26)`}>
            <path d={FLAME} fill="#F2B544" transform="scale(1.3)" />
            <rect x="-2" y="0" width="4" height="22" fill="#C9C1AE" />
          </g>
        ))}
      </>
    );
  }
  if (kind === "federal-eagle") {
    return (
      <>
        <path d={SHIELD} fill="#B9434A" stroke="#CFD9E8" strokeWidth="3" />
        <g transform="translate(15 16) scale(.7)"><Eagle fill="#FFFFFF" /></g>
        <QuarteredShield x={41.5} y={39} s={0.17} field="#B9434A" line="#FFFFFF" />
      </>
    );
  }
  return (
    <>
      <path d={SHIELD} fill="#C6363C" stroke="#E6C36A" strokeWidth="3" />
      <g transform="translate(15 16) scale(.7)"><Eagle fill="#FFFFFF" crown crownFill="#E6C36A" /></g>
      <CrossShield x={42.5} y={40} s={0.15} field="#C6363C" cross="#FFFFFF" />
    </>
  );
}

function Drawn({ kind, size, title }: { kind: EmblemKind; size: number; title?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true} style={{ display: "block", overflow: "visible" }}>
      <Art kind={kind} />
    </svg>
  );
}

export default function Emblem({ kind, image, size = 48, title, eager = false }: EmblemProps) {
  if (!image) {
    return kind ? <Drawn kind={kind} size={size} title={title} /> : null;
  }

  return (
    <span className="arms" data-media="" aria-hidden={title ? undefined : true} title={image.title} style={{ width: size, height: size }}>
      <img
        key={image.src}
        className="media-img arms-img"
        src={image.smallSrc}
        srcSet={image.srcSet}
        sizes={`${size}px`}
        width={size}
        height={size}
        alt={title ? image.alt : ""}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        referrerPolicy="no-referrer"
        draggable={false}
      />
      {kind ? (
        <span className="media-fallback">
          <Drawn kind={kind} size={size} title={title} />
        </span>
      ) : null}
    </span>
  );
}
