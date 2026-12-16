import { Link } from "react-router-dom";
import { DATA_SOURCE_NAME, DATA_SOURCE_URL, PRIVACY_URL, TERMS_URL } from "@/landing/config";
import { formatUtcStamp } from "@/lib/dataQuality";
import { useDataAsOf } from "@/lib/dataQualityQueries";

const link = "transition-colors hover:text-foreground";

const DataAsOf = () => {
  const { data } = useDataAsOf();
  if (!data) return null;
  const ingest = data.ingestAt
    ? `Results ingest last succeeded ${data.ingestAt.toISOString().slice(0, 16).replace("T", " ")} UTC`
    : undefined;
  const stamp = data.pricesAt ?? data.ingestAt;
  return (
    <Link to="/data#freshness" title={ingest} className="font-mono tabular-nums transition-colors hover:text-foreground">
      Sales through {data.date}
      {stamp && ` · as of ${formatUtcStamp(stamp)}`}
      {data.delayed && " · update delayed"}
    </Link>
  );
};

const AppFooter = () => (
  <footer className="mt-16 border-t border-border py-6 text-xs text-muted-foreground">
    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
      <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2 font-mono uppercase tracking-[0.08em]">
        <Link to="/methodology" className={link}>
          How the index works
        </Link>
        <Link to="/data" className={link}>
          Data quality
        </Link>
        <a href={PRIVACY_URL} className={link}>
          Privacy
        </a>
        <a href={TERMS_URL} className={link}>
          Terms
        </a>
      </nav>
      <div className="flex flex-col gap-1 md:items-end">
        <DataAsOf />
        <p>
          Data:{" "}
          <a href={DATA_SOURCE_URL} target="_blank" rel="noreferrer" className="underline-offset-4 hover:text-foreground hover:underline">
            {DATA_SOURCE_NAME}
          </a>{" "}
          sold results, loaded daily; prices and indexes recalculated hourly. Market data, not an appraisal or investment advice.
        </p>
      </div>
    </div>
  </footer>
);

export default AppFooter;
