import { Star } from "lucide-react";
import { toggleWatch, useWatchlist } from "@/lib/watchlist";
import { cn } from "@/lib/utils";

interface WatchStarProps {
  carId: string;
  label: string;
  /**
   * Hide the control until the containing element is hovered or the star itself
   * is focused. Set this on table rows, where fifteen permanently visible stars
   * would read as decoration; leave it off on cards, which have room.
   *
   * The parent must carry Tailwind's `group` class for this to work.
   */
  revealOnHover?: boolean;
  className?: string;
}

const WatchStar = ({ carId, label, revealOnHover = false, className }: WatchStarProps) => {
  const watchlist = useWatchlist();
  const watched = watchlist.includes(carId);

  return (
    <button
      type="button"
      aria-pressed={watched}
      aria-label={watched ? `Stop tracking ${label}` : `Track ${label}`}
      onClick={(event) => {
        // Stars sit inside rows and cards that navigate on click.
        event.stopPropagation();
        toggleWatch(carId);
      }}
      className={cn(
        "inline-flex h-6 w-6 max-md:h-10 max-md:w-10 items-center justify-center rounded-md transition-all duration-150",
        "hover:bg-secondary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
        // A watched star always shows, whatever the reveal setting — otherwise
        // hiding it would hide the state it represents.
        // Touch screens have no hover, so a hidden star would be unreachable there.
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
