const LiveDot = ({ fast }: { fast?: boolean }) => (
  <span
    aria-hidden
    className={`h-1.5 w-1.5 shrink-0 rounded-full bg-foreground ${fast ? "animate-ping" : "animate-pulse-dot"} motion-reduce:animate-none`}
  />
);

export default LiveDot;
