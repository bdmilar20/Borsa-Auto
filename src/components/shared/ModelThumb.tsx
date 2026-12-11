import { useState } from "react";
import MakeMark from "@/components/shared/MakeMark";
import { useModelPhotos } from "@/lib/auctionsQueries";
import { wikimediaThumb } from "@/lib/modelPhotos";
import { cn } from "@/lib/utils";

/**
 * A small 3:2 photo of a model for lists and cards: the model's reviewed
 * Wikimedia Commons photo, or the make's monogram on the surface colour when
 * there is none (a wrong car is worse than no car; see ADR 0010).
 *
 * The credit is the tooltip here and the full linked line on the car page the
 * thumbnail leads to, which is where the photo is shown at size. Every list
 * shares one cached query for all photos, so a page of thumbnails costs one
 * request plus the images themselves.
 */
const ModelThumb = ({
  slug,
  make,
  className,
}: {
  slug: string;
  make: string;
  className?: string;
}) => {
  const { data: photos } = useModelPhotos();
  const photo = photos?.get(slug);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const show = photo && !failed;

  return (
    <span
      className={cn(
        "relative flex aspect-[3/2] shrink-0 items-center justify-center overflow-hidden rounded-sm border border-border bg-surface",
        className,
      )}
      title={show ? `${photo.depicts}. Photo: ${photo.author} / ${photo.licence}` : undefined}
    >
      {show ? (
        <img
          src={wikimediaThumb(photo.imageUrl, 500)}
          alt={photo.depicts}
          width={500}
          height={333}
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={cn(
            "h-full w-full object-cover transition-opacity duration-300 motion-reduce:transition-none",
            loaded ? "opacity-100" : "opacity-0",
          )}
        />
      ) : (
        <MakeMark make={make} size="sm" className="border-0 bg-transparent text-muted-foreground" />
      )}
    </span>
  );
};

export default ModelThumb;
