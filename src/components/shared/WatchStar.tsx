import { Star } from "lucide-react";
import { useAuth } from "@/lib/useAuth";
import { setWatched, useWatchlist } from "@/lib/watchlist";
import { cn } from "@/lib/utils";

interface WatchStarProps {
  carId: string;
  label: string;
  revealOnHover?: boolean;
  className?: string;
}

const WatchStar = ({ carId, label, revealOnHover = false, className }: WatchStarProps) => {
  const owner = useAuth().session?.user.id ?? null;
  const watchlist = useWatchlist();
  const watched = watchlist.includes(carId);

  return (
    <button
      type="button"
      aria-pressed={watched}
      aria-label={watched ? `Stop tracking ${label}` : `Track ${label}`}
      onClick={(event) => {
        event.stopPropagation();
        void setWatched(owner, carId, !watched);
      }}
      className={cn(
        "inline-flex h-6 w-6 max-md:h-10 max-md:w-10 items-center justify-center rounded-md transition-all duration-150",
        "hover:bg-secondary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
        revealOnHover &&
          !watched &&
          "opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100",
        watched ? "text-foreground" : "text-muted-foreground hover:text-foreground",
        className,
      )}
    >
      <Star className="h-3.5 w-3.5" fill={watched ? "currentColor" : "none"} strokeWidth={1.5} />
    </button>
  );
};

export default WatchStar;
