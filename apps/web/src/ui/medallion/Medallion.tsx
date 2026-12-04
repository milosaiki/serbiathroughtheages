import type { Dynasty, ImageVM } from "@/types/history";
import { cyrillicInitials } from "@/services/history/format";

type MedallionProps = { nameCyr: string; dynasty: Dynasty; size?: number; image?: ImageVM | null; eager?: boolean };

// Decorative: the name always sits next to it. The portrait is layered over the initials, so they
// show while it loads and again if it fails (MediaFallback hides a broken image).
export default function Medallion({ nameCyr, dynasty, size = 48, image, eager = false }: MedallionProps) {
  return (
    <span
      aria-hidden="true"
      className={`med d-${dynasty}`}
      data-media={image ? "" : undefined}
      title={image ? image.portraitTitle : undefined}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}
    >
      {cyrillicInitials(nameCyr)}
      {image ? (
        <img
          key={image.src}
          className="media-img med-img"
          src={image.smallSrc}
          srcSet={image.srcSet}
          sizes={`${size}px`}
          width={size}
          height={size}
          alt=""
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          referrerPolicy="no-referrer"
          draggable={false}
        />
      ) : null}
    </span>
  );
}
