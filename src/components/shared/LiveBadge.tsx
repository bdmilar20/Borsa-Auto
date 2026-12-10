/* Neutral on purpose: red means a falling price and nothing else (AGENTS.md),
   so "live" is carried by the word and the pulse, not by colour. */
const LiveBadge = ({ fast }: { fast?: boolean }) => (
  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-foreground">
    <span
      aria-hidden
      className={`h-1.5 w-1.5 rounded-full bg-foreground ${fast ? "animate-ping" : "animate-pulse-dot"} motion-reduce:animate-none`}
    />
    LIVE
  </span>
);

export default LiveBadge;
