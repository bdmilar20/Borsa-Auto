import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

/**
 * A quiet line saying a panel is shaped by the user's onboarding answers, with
 * the way to change them. Mono and muted, never a banner.
 */
const PersonalisedNote = ({ className }: { className?: string }) => (
  <p className={cn("font-mono text-[10.5px] leading-snug text-muted-foreground", className)}>
    Personalised from your answers ·{" "}
    <Link
      to="/settings"
      className="text-foreground/80 underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-none"
    >
      Edit
    </Link>
  </p>
);

export default PersonalisedNote;
