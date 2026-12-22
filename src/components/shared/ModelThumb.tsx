import { useState } from "react";
import MakeMark from "@/components/shared/MakeMark";
import { useModelPhotos } from "@/lib/auctionsQueries";
import { wikimediaThumb } from "@/lib/modelPhotos";
import { cn } from "@/lib/utils";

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
