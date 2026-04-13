import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import { cars } from "@/data/mockData";
import DeltaBadge from "@/components/shared/DeltaBadge";

const recentSearches = ["Porsche 911 SC", "Toyota Land Cruiser", "Ferrari 308"];
const popularPills = ["Air-cooled Porsche", "E30 M3", "JDM icons", "Italian classics"];

const popularMapping: Record<string, string> = {
  "Air-cooled Porsche": "porsche",
  "E30 M3": "e30 m3",
  "JDM icons": "toyota",
  "Italian classics": "ferrari",
};

function highlightMatch(text: string, query: string) {
  if (!query) return <>{text}</>;
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <span className="text-amber">{text.slice(idx, idx + query.length)}</span>
      {text.slice(idx + query.length)}
    </>
  );
}

const DashboardSearch = () => {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [selectedIdx, setSelectedIdx] = useState(-1);
  const navigate = useNavigate();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const results = useMemo(() => {
    if (!query.trim()) return [];
    const q = query.toLowerCase();
    return cars.filter((c) => {
      const fullName = `${c.make} ${c.model}`.toLowerCase();
      if (fullName.includes(q)) return true;
      if (c.make.toLowerCase().includes(q)) return true;
      if (c.model.toLowerCase().includes(q)) return true;
      // Year search
      const yearNum = parseInt(q);
      if (!isNaN(yearNum) && yearNum >= c.yearStart && yearNum <= c.yearEnd) return true;
      return false;
    }).slice(0, 8);
  }, [query]);

  const hasQuery = query.trim().length > 0;

  const handleSelect = useCallback((carId: string) => {
    setOpen(false);
    setQuery("");
    navigate(`/car/${carId}`);
  }, [navigate]);

  const handlePillClick = (pill: string) => {
    const mapped = popularMapping[pill] || pill;
    setQuery(mapped);
  };

  const handleRecentClick = (term: string) => {
    setQuery(term);
  };

  useEffect(() => {
    setSelectedIdx(-1);
  }, [query]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      setOpen(false);
      setQuery("");
      inputRef.current?.blur();
      return;
    }
    if (!hasQuery || results.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIdx((prev) => (prev < results.length - 1 ? prev + 1 : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIdx((prev) => (prev > 0 ? prev - 1 : results.length - 1));
    } else if (e.key === "Enter" && selectedIdx >= 0) {
      e.preventDefault();
      handleSelect(results[selectedIdx].id);
    }
  };

  return (
    <div ref={containerRef} className="relative flex-1">
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
      <input
        ref={inputRef}
        type="text"
        placeholder="Search makes, models, years..."
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onFocus={() => setOpen(true)}
        onKeyDown={handleKeyDown}
        className="w-full h-10 rounded-lg border border-border bg-card pl-10 pr-4 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-amber transition-all"
      />

      {open && (
        <div className="absolute top-full left-0 right-0 mt-1.5 rounded-xl border border-border bg-surface z-50 overflow-hidden animate-in fade-in-0 slide-in-from-top-1 duration-150">
          {!hasQuery ? (
            <div className="p-3 space-y-4">
              {/* Recent Searches */}
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground mb-2 px-1">
                  Recent Searches
                </p>
                <div className="space-y-0.5">
                  {recentSearches.map((term) => (
                    <button
                      key={term}
                      onClick={() => handleRecentClick(term)}
                      className="w-full text-left px-2 py-1.5 text-sm text-foreground hover:bg-[#161618] rounded-md transition-colors flex items-center gap-2"
                    >
                      <Search className="h-3 w-3 text-muted-foreground" />
                      {term}
                    </button>
                  ))}
                </div>
              </div>

              {/* Popular */}
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground mb-2 px-1">
                  Popular
                </p>
                <div className="flex flex-wrap gap-2 px-1">
                  {popularPills.map((pill) => (
                    <button
                      key={pill}
                      onClick={() => handlePillClick(pill)}
                      className="px-3 py-1 text-xs rounded-full border border-border text-muted-foreground hover:text-foreground hover:border-amber/50 transition-colors"
                    >
                      {pill}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : results.length > 0 ? (
            <div className="max-h-[360px] overflow-y-auto">
              {results.map((car, i) => (
                <button
                  key={car.id}
                  onClick={() => handleSelect(car.id)}
                  className={`w-full text-left px-4 py-2.5 flex items-center justify-between transition-colors ${
                    i === selectedIdx ? "bg-[#161618]" : "hover:bg-[#161618]"
                  }`}
                >
                  <div>
                    <p className="text-sm text-foreground">
                      {highlightMatch(`${car.make} ${car.model}`, query)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {car.yearStart}–{car.yearEnd}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-muted-foreground tabular-nums">
                      ${car.avgPrice.toLocaleString()}
                    </span>
                    <DeltaBadge value={car.change6mo} className="text-xs" />
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="p-6 text-center">
              <p className="text-sm text-muted-foreground">
                No results for "<span className="text-foreground">{query}</span>"
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Try searching by make — e.g. "Porsche" or "Toyota"
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default DashboardSearch;
