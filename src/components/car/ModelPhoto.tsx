import { useState } from "react";
import MakeMark from "@/components/shared/MakeMark";
import { useModelPhoto } from "@/lib/auctionsQueries";
import { wikimediaThumb } from "@/lib/modelPhotos";
import { cn } from "@/lib/utils";

const ModelPhoto = ({ slug, make, className }: { slug: string; make: string; className?: string }) => {
  const { data: photo, isLoading, isLoadingError } = useModelPhoto(slug);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const show = photo && !failed;
  const unavailable = failed || isLoadingError;

  return (
    <figure className={cn("min-w-0", className)}>
      <div className="relative aspect-[3/2] overflow-hidden rounded-md border border-border bg-surface">
        {show ? (
          <img
            src={wikimediaThumb(photo.imageUrl, 960)}
            srcSet={`${wikimediaThumb(photo.imageUrl, 500)} 500w, ${wikimediaThumb(photo.imageUrl, 960)} 960w`}
            sizes="(min-width: 1280px) 360px, 100vw"
            alt={photo.depicts}
            width={960}
            height={640}
            loading="lazy"
            decoding="async"
            onLoad={() => setLoaded(true)}
            onError={() => setFailed(true)}
            className={cn(
              "h-full w-full object-cover transition-opacity duration-300 motion-reduce:transition-none",
              loaded ? "opacity-100" : "opacity-0",
            )}
          />
        ) : isLoading ? (
          <div className="h-full w-full animate-pulse bg-muted/40 motion-reduce:animate-none" aria-hidden />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2" role="img" aria-label={unavailable ? `Photo of the ${make} unavailable` : `No photo of the ${make} yet`}>
            <MakeMark make={make} size="lg" />
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">{unavailable ? "Photo unavailable right now" : "No licensed photo yet"}</span>
          </div>
        )}
      </div>
      <figcaption className="mt-1.5 min-h-[16px] truncate font-mono text-[10px] leading-4 text-muted-foreground">
        {show && (
          <>
            <a
              href={photo.filePageUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="transition-colors hover:text-foreground"
              title={`${photo.depicts}, via Wikimedia Commons`}
            >
              Photo: {photo.author}
            </a>
            {" / "}
            {photo.licenceUrl ? (
              <a href={photo.licenceUrl} target="_blank" rel="noopener noreferrer license" className="transition-colors hover:text-foreground">
                {photo.licence}
              </a>
            ) : (
              photo.licence
            )}
          </>
        )}
      </figcaption>
    </figure>
  );
};

export default ModelPhoto;
