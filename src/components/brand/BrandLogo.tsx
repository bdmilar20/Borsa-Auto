import { cn } from "@/lib/utils";

type BrandMarkProps = {
  className?: string;
};

/** The open frame and diagonal from the Direction 3 valuation-stamp concept. */
export const BrandMark = ({ className }: BrandMarkProps) => (
  <svg
    aria-hidden="true"
    className={cn("shrink-0", className)}
    fill="none"
    viewBox="0 0 64 64"
    xmlns="http://www.w3.org/2000/svg"
  >
    <path d="M42 6H6v36m16 16h36V22" stroke="currentColor" strokeWidth="3" />
    <path d="M7 57 57 7" stroke="currentColor" strokeWidth="3.5" />
    <path
      d="M15 14v21m0-21h8c7 0 7 10 0 10h-8m0 0h8c8 0 8 11 0 11h-8"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinejoin="round"
    />
    <path
      d="m34 51 9-18 9 18m-14-7h10"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinejoin="round"
    />
  </svg>
);

type BrandLogoProps = {
  className?: string;
  layout?: "horizontal" | "stacked";
  markClassName?: string;
  wordmarkClassName?: string;
};

/** Text-only version for spaces where the emblem would be redundant. */
export const BrandWordmark = ({ className }: { className?: string }) => (
  <span className={cn("font-display text-[21px] leading-none whitespace-nowrap", className)}>
    Borsa Auto
  </span>
);

/** Horizontal or stacked lockup; the lettering uses the site's display face. */
const BrandLogo = ({ className, layout = "horizontal", markClassName, wordmarkClassName }: BrandLogoProps) => (
  <span
    className={cn(
      "inline-flex items-center text-foreground",
      layout === "stacked" ? "flex-col gap-1.5 text-center" : "gap-2.5",
      className,
    )}
  >
    <BrandMark
      className={cn(layout === "stacked" ? "h-12 w-12" : "h-7 w-7", "text-highlight", markClassName)}
    />
    <BrandWordmark className={wordmarkClassName} />
  </span>
);

export default BrandLogo;
