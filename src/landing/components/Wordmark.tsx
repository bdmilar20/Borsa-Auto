const Wordmark = ({ className = "" }: { className?: string }) => (
  <span className={`flex items-center gap-2.5 ${className}`}>
    <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
      <span className="absolute inline-flex h-full w-full rounded-full bg-amber animate-pulse-dot" />
    </span>
    <span className="text-[15px] font-semibold tracking-[-0.01em] text-foreground">
      Borsa <span className="text-muted-foreground">Auto</span>
    </span>
  </span>
);

export default Wordmark;
