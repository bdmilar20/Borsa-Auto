const Wordmark = ({ className = "" }: { className?: string }) => (
  <span
    className={`font-display text-[19px] leading-none tracking-[0.01em] text-foreground ${className}`}
  >
    Borsa <span className="text-muted-foreground">Auto</span>
  </span>
);

export default Wordmark;
