const Wordmark = ({ className = "" }: { className?: string }) => (
  <span className={`flex items-center gap-2.5 ${className}`}>
    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-foreground/70" aria-hidden="true" />
    <span className="font-display text-[19px] leading-none tracking-[0.01em] text-foreground">
      Borsa <span className="text-muted-foreground">Auto</span>
    </span>
  </span>
);

export default Wordmark;
