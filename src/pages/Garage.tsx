import { useState } from "react";
import { AreaChart, Area, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import AppLayout from "@/components/layout/AppLayout";
import SectionLabel from "@/components/shared/SectionLabel";
import DeltaBadge from "@/components/shared/DeltaBadge";
import { garageCars, monthLabels24 } from "@/data/mockData";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Plus, Car } from "lucide-react";

const chartColors = ["hsl(38, 92%, 50%)", "hsl(142, 71%, 45%)", "hsl(0, 84%, 60%)"];

const Garage = () => {
  const [addOpen, setAddOpen] = useState(false);
  const totalValue = garageCars.reduce((s, c) => s + c.currentValue, 0);
  const totalPurchase = garageCars.reduce((s, c) => s + c.purchasePrice, 0);
  const totalChange = ((totalValue - totalPurchase) / totalPurchase) * 100;
  const totalDelta = totalValue - totalPurchase;

  const portfolioData = monthLabels24.map((label, i) => {
    const point: any = { label };
    garageCars.forEach((c, ci) => {
      point[`car${ci}`] = c.valueHistory[i] || 0;
    });
    return point;
  });

  return (
    <AppLayout>
      {/* Header */}
      <div className="flex items-start justify-between mb-8">
        <h1 className="text-[28px] font-semibold text-foreground">My Garage</h1>
        <div className="text-right">
          <SectionLabel className="mb-1">Total Portfolio Value</SectionLabel>
          <p className="text-4xl font-semibold text-up tabular-nums">${totalValue.toLocaleString()}</p>
          <p className="text-sm text-up mt-1">↑ +${totalDelta.toLocaleString()} +{totalChange.toFixed(1)}% since acquired</p>
        </div>
      </div>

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

      {/* Add car button */}
      <button
        onClick={() => setAddOpen(true)}
        className="w-full h-11 rounded-xl border border-dashed border-border-hover flex items-center justify-center gap-2 text-sm text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-colors"
      >
        <Plus className="h-4 w-4" /> Add a Car
      </button>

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
                <input className="w-full h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-amber" />
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3 mt-3">
            <div>
              <label className="section-label mb-1 block">Mileage</label>
              <input className="w-full h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-amber" />
            </div>
            <div>
              <label className="section-label mb-1 block">Condition</label>
              <select className="w-full h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-amber">
                <option>Excellent</option>
                <option>Good</option>
                <option>Fair</option>
                <option>Project</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 mt-3">
            <div>
              <label className="section-label mb-1 block">Purchase Price</label>
              <input className="w-full h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-amber" />
            </div>
            <div>
              <label className="section-label mb-1 block">Date Acquired</label>
              <input type="date" className="w-full h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-amber" />
            </div>
          </div>
          <button className="w-full h-11 rounded-lg bg-amber text-primary-foreground font-semibold text-sm mt-4 hover:opacity-90 transition-opacity">
            Save to Garage
          </button>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
};

export default Garage;
