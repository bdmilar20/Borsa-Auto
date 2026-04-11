const LiveBadge = ({ fast }: { fast?: boolean }) => (
  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-down">
    <span className={`h-1.5 w-1.5 rounded-full bg-down ${fast ? 'animate-ping' : 'animate-pulse-dot'}`} />
    LIVE
  </span>
);

export default LiveBadge;
