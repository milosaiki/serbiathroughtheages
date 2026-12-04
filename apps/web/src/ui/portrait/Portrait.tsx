import type { Dynasty, ImageVM } from "@/types/history";
import { cyrillicInitials } from "@/services/history/format";

type PortraitProps = { image: ImageVM; nameCyr: string; dynasty: Dynasty; width?: number };

const RATIO = 5 / 4;

/** Arched frame for a ruler's portrait (frescoes are tall, the face near the top). Initials underneath as the fallback. */
export default function Portrait({ image, nameCyr, dynasty, width = 112 }: PortraitProps) {
  const height = Math.round(width * RATIO);
  return (
    <span className={`portrait d-${dynasty}`} data-media="" style={{ width, height, fontSize: Math.round(width * 0.36), borderRadius: `${width / 2}px ${width / 2}px 6px 6px` }}>
      <span aria-hidden="true">{cyrillicInitials(nameCyr)}</span>
      <img
        key={image.src}
        className="media-img portrait-img"
        src={image.src}
        srcSet={image.srcSet}
        sizes={`${width}px`}
        width={width}
        height={height}
        alt={image.alt}
        decoding="async"
        referrerPolicy="no-referrer"
        draggable={false}
      />
    </span>
  );
}
