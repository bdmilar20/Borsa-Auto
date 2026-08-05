import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AreaChart, Area, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import AppLayout from "@/components/layout/AppLayout";
import SectionLabel from "@/components/shared/SectionLabel";
import DeltaBadge from "@/components/shared/DeltaBadge";
import Sparkline from "@/components/shared/Sparkline";
import { garageCars, monthLabels24, defaultWatchlists, Watchlist, cars } from "@/data/mockData";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Plus, Car, MoreHorizontal } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const chartColors = ["hsl(38, 92%, 50%)", "hsl(142, 71%, 45%)", "hsl(0, 84%, 60%)"];

const Garage = () => {
  const navigate = useNavigate();
  const [addOpen, setAddOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"cars" | "watchlists">("cars");
  const [watchlists, setWatchlists] = useState<Watchlist[]>(defaultWatchlists);
  const [newWlOpen, setNewWlOpen] = useState(false);
  const [newWlName, setNewWlName] = useState("");
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameName, setRenameName] = useState("");

  const totalValue = garageCars.reduce((s, c) => s + c.currentValue, 0);
  const totalPurchase = garageCars.reduce((s, c) => s + c.purchasePrice, 0);
  const totalChange = ((totalValue - totalPurchase) / totalPurchase) * 100;
  const totalDelta = totalValue - totalPurchase;

  const portfolioData = monthLabels24.map((label, i) => {
    const point: Record<string, string | number> = { label };
    garageCars.forEach((c, ci) => {
      point[`car${ci}`] = c.valueHistory[i] || 0;
    });
    return point;
  });

  const createWatchlist = () => {
    if (!newWlName.trim()) return;
    setWatchlists(prev => [...prev, { id: `wl-${Date.now()}`, name: newWlName.trim(), cars: [] }]);
    setNewWlName("");
    setNewWlOpen(false);
  };

  const deleteWatchlist = (id: string) => setWatchlists(prev => prev.filter(w => w.id !== id));

  const renameWatchlist = () => {
    if (!renameId || !renameName.trim()) return;
    setWatchlists(prev => prev.map(w => w.id === renameId ? { ...w, name: renameName.trim() } : w));
    setRenameId(null);
    setRenameName("");
  };

  const isEmpty = garageCars.length === 0;

  // Suggested cars for empty state
  const suggestedCars = cars.slice(0, 3);

  // Compute watchlist insights
  const getWatchlistInsight = (wl: Watchlist) => {
    if (wl.cars.length === 0) return null;
    const upCount = wl.cars.filter(c => c.changePercent > 0).length;
    const avg = wl.cars.reduce((s, c) => s + c.changePercent, 0) / wl.cars.length;
    return `${upCount} of ${wl.cars.length} cars up this quarter · Portfolio avg: ${avg >= 0 ? '+' : ''}${avg.toFixed(1)}% YoY`;
  };

  return (
    <AppLayout>
      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <h1 className="font-display text-[32px] leading-tight text-foreground">My Garage</h1>
        {!isEmpty && (
          <div className="text-right">
            <SectionLabel className="mb-1">Total Portfolio Value</SectionLabel>
            <p className="text-4xl font-semibold text-up tabular-nums">${totalValue.toLocaleString()}</p>
            <p className="text-sm text-up mt-1">↑ +${totalDelta.toLocaleString()} +{totalChange.toFixed(1)}% since acquired</p>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-border mb-6">
        {(["cars", "watchlists"] as const).map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2.5 text-xs font-medium uppercase tracking-[0.08em] transition-colors border-b-2 -mb-px ${
              activeTab === tab
                ? "border-highlight text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {tab === "cars" ? "My Cars" : "Watchlists"}
          </button>
        ))}
      </div>

      {activeTab === "cars" && (
        <>
          {isEmpty ? (
            /* Empty state */
            <div className="text-center py-12">
              <Car className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
              <p className="text-lg text-foreground mb-2">Your garage is empty</p>
              <p className="text-sm text-muted-foreground mb-8">Here are 3 cars trending in your price range:</p>
              <div className="grid grid-cols-3 gap-4 mb-6">
                {suggestedCars.map(c => (
                  <div
                    key={c.id}
                    onClick={() => navigate(`/car/${c.id}`)}
                    className="rounded-xl border border-border bg-card p-5 cursor-pointer hover:border-border-hover transition-colors"
                  >
                    <p className="text-[15px] font-medium text-foreground mb-1">{c.make} {c.model}</p>
                    <p className="text-lg font-semibold text-foreground tabular-nums">${c.avgPrice.toLocaleString()}</p>
                    <DeltaBadge value={c.change1yr} className="text-xs" />
                  </div>
                ))}
              </div>
              <button
                onClick={() => setAddOpen(true)}
                className="px-6 h-11 rounded-lg bg-highlight text-primary-foreground font-semibold text-sm hover:opacity-90 transition-opacity"
              >
                + Add Your First Car
              </button>
            </div>
          ) : (
            <>
              {/* Portfolio chart */}
              <div className="h-[240px] mb-8">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={portfolioData}>
                    <XAxis dataKey="label" hide />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1A1A1E', border: 'none', borderRadius: 8, fontSize: 12 }}
                      labelStyle={{ color: '#FAFAFA' }}
                      itemStyle={{ color: '#FAFAFA' }}
                    />
                    {garageCars.map((_, i) => (
                      <Area
                        key={i}
                        type="monotone"
                        dataKey={`car${i}`}
                        stackId="1"
                        stroke={chartColors[i]}
                        strokeWidth={1.5}
                        fill={chartColors[i]}
                        fillOpacity={0.1}
                        dot={false}
                      />
                    ))}
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              {/* Car cards */}
              <div className="grid grid-cols-3 gap-4 mb-4">
                {garageCars.map((car) => (
                  <div key={car.id} className="rounded-xl border border-border bg-card transition-colors hover:border-border-hover overflow-hidden">
                    <div className="h-[160px] flex items-center justify-center" style={{ backgroundColor: '#1A1A1E' }}>
                      <Car className="h-12 w-12 text-muted-foreground/30" />
                    </div>
                    <div className="p-5">
                      <p className="text-[15px] font-medium text-foreground mb-1">{car.year} {car.make} {car.model}</p>
                      <SectionLabel className="mb-1">EST. VALUE</SectionLabel>
                      <p className="text-2xl font-semibold text-foreground tabular-nums mb-1">${car.currentValue.toLocaleString()}</p>
                      <DeltaBadge value={car.changePercent} className="text-[13px]" />
                      <p className="text-xs text-muted-foreground mt-2">Acquired: {car.acquiredDate}</p>
                    </div>
                  </div>
                ))}
              </div>

              <button
                onClick={() => setAddOpen(true)}
                className="w-full h-11 rounded-xl border border-dashed border-border-hover flex items-center justify-center gap-2 text-sm text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-colors"
              >
                <Plus className="h-4 w-4" /> Add a Car
              </button>
            </>
          )}

          {/* Add Car Modal */}
          <Dialog open={addOpen} onOpenChange={setAddOpen}>
            <DialogContent className="bg-card border-border sm:max-w-[480px] sm:rounded-2xl">
              <DialogHeader>
                <DialogTitle className="text-xl font-semibold text-foreground">Add to Garage</DialogTitle>
              </DialogHeader>
              <div className="grid grid-cols-3 gap-3 mt-4">
                {["Year", "Make", "Model"].map(f => (
                  <div key={f}>
                    <label className="section-label mb-1 block">{f}</label>
                    <input className="w-full h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-highlight" />
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3 mt-3">
                <div>
                  <label className="section-label mb-1 block">Mileage</label>
                  <input className="w-full h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-highlight" />
                </div>
                <div>
                  <label className="section-label mb-1 block">Condition</label>
                  <select className="w-full h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-highlight">
                    <option>Excellent</option><option>Good</option><option>Fair</option><option>Project</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 mt-3">
                <div>
                  <label className="section-label mb-1 block">Purchase Price</label>
                  <input className="w-full h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-highlight" />
                </div>
                <div>
                  <label className="section-label mb-1 block">Date Acquired</label>
                  <input type="date" className="w-full h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-highlight" />
                </div>
              </div>
              <button className="w-full h-11 rounded-lg bg-highlight text-primary-foreground font-semibold text-sm mt-4 hover:opacity-90 transition-opacity">
                Save to Garage
              </button>
            </DialogContent>
          </Dialog>
        </>
      )}

      {activeTab === "watchlists" && (
        <>
          <div className="flex items-center justify-between mb-6">
            <SectionLabel>YOUR WATCHLISTS</SectionLabel>
            <button
              onClick={() => setNewWlOpen(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-highlight text-primary-foreground text-sm font-semibold hover:opacity-90 transition-opacity"
            >
              <Plus className="h-4 w-4" /> New Watchlist
            </button>
          </div>

          {watchlists.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-sm text-muted-foreground">No watchlists yet — browse the screener and star a car to add.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {watchlists.map(wl => {
                const insight = getWatchlistInsight(wl);
                // Build mini chart data from watchlist cars
                const hasHistory = wl.cars.some(c => c.priceHistory && c.priceHistory.length > 0);

                return (
                  <div key={wl.id} className="rounded-xl border border-border bg-card p-5">
                    <div className="flex items-center justify-between mb-2">
                      <div>
                        <p className="text-[15px] font-medium text-foreground">{wl.name}</p>
                        <p className="text-xs text-muted-foreground">{wl.cars.length} car{wl.cars.length !== 1 ? 's' : ''}</p>
                      </div>
                      <Popover>
                        <PopoverTrigger asChild>
                          <button className="h-8 w-8 flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground transition-colors">
                            <MoreHorizontal className="h-4 w-4" />
                          </button>
                        </PopoverTrigger>
                        <PopoverContent className="w-36 p-1 bg-card border-border" align="end">
                          <button
                            onClick={() => { setRenameId(wl.id); setRenameName(wl.name); }}
                            className="w-full text-left px-3 py-2 text-sm text-foreground hover:bg-surface-hover rounded-md transition-colors"
                          >Rename</button>
                          <button
                            onClick={() => deleteWatchlist(wl.id)}
                            className="w-full text-left px-3 py-2 text-sm text-down hover:bg-surface-hover rounded-md transition-colors"
                          >Delete</button>
                        </PopoverContent>
                      </Popover>
                    </div>

                    {/* Mini combined sparkline for watchlist */}
                    {hasHistory && wl.cars.length > 0 && (
                      <div className="h-[60px] mb-3">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={
                            Array.from({ length: 12 }, (_, i) => {
                              const point: Record<string, number> = { i };
                              wl.cars.forEach((c, ci) => {
                                point[`c${ci}`] = c.priceHistory?.[i] || 0;
                              });
                              return point;
                            })
                          }>
                            {wl.cars.map((_, ci) => (
                              <Area
                                key={ci}
                                type="monotone"
                                dataKey={`c${ci}`}
                                stroke={ci === 0 ? "hsl(38, 92%, 50%)" : ci === 1 ? "hsl(142, 71%, 45%)" : "hsl(0, 84%, 60%)"}
                                strokeWidth={1.5}
                                fill="none"
                                dot={false}
                                isAnimationActive={false}
                              />
                            ))}
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    )}

                    {insight && (
                      <p className="text-[11px] text-muted-foreground mb-3">{insight}</p>
                    )}

                    {wl.cars.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No cars yet — browse the screener and star a car to add.</p>
                    ) : (
                      <div className="space-y-2">
                        {wl.cars.map(car => (
                          <div
                            key={car.id}
                            onClick={() => navigate(`/car/${car.id}`)}
                            className="flex items-center justify-between py-2 border-t border-border cursor-pointer hover:bg-surface-hover -mx-5 px-5 transition-colors"
                          >
                            <span className="text-sm text-foreground">{car.make} {car.model}</span>
                            <div className="flex items-center gap-3">
                              <span className="text-sm text-foreground tabular-nums">${car.avgPrice.toLocaleString()}</span>
                              <DeltaBadge value={car.changePercent} className="text-xs" />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <Dialog open={newWlOpen} onOpenChange={setNewWlOpen}>
            <DialogContent className="bg-card border-border sm:max-w-[400px] sm:rounded-2xl">
              <DialogHeader>
                <DialogTitle className="text-xl font-semibold text-foreground">New Watchlist</DialogTitle>
              </DialogHeader>
              <div className="mt-4">
                <label className="section-label mb-1 block">Name</label>
                <input
                  value={newWlName}
                  onChange={e => setNewWlName(e.target.value)}
                  placeholder="e.g. European Classics"
                  className="w-full h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-highlight"
                />
              </div>
              <button onClick={createWatchlist} className="w-full h-11 rounded-lg bg-highlight text-primary-foreground font-semibold text-sm mt-4 hover:opacity-90 transition-opacity">
                Create
              </button>
            </DialogContent>
          </Dialog>

          <Dialog open={!!renameId} onOpenChange={() => setRenameId(null)}>
            <DialogContent className="bg-card border-border sm:max-w-[400px] sm:rounded-2xl">
              <DialogHeader>
                <DialogTitle className="text-xl font-semibold text-foreground">Rename Watchlist</DialogTitle>
              </DialogHeader>
              <div className="mt-4">
                <label className="section-label mb-1 block">Name</label>
                <input
                  value={renameName}
                  onChange={e => setRenameName(e.target.value)}
                  className="w-full h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-highlight"
                />
              </div>
              <button onClick={renameWatchlist} className="w-full h-11 rounded-lg bg-highlight text-primary-foreground font-semibold text-sm mt-4 hover:opacity-90 transition-opacity">
                Save
              </button>
            </DialogContent>
          </Dialog>
        </>
      )}
    </AppLayout>
  );
};

export default Garage;
