import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { planFeatures } from "@/data/mockData";

interface PlansModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const PlansModal = ({ open, onOpenChange }: PlansModalProps) => {
  const [enabled, setEnabled] = useState<Record<string, boolean>>({});

  const total = planFeatures.reduce((sum, f) => sum + (enabled[f.id] ? f.price : 0), 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-card border-border sm:max-w-[560px] sm:rounded-3xl p-8">
        <DialogHeader>
          <DialogTitle className="text-2xl font-semibold text-foreground">Build your plan</DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            Only pay for what you actually use. Add or remove anytime.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 space-y-1">
          {planFeatures.map((f) => (
            <div key={f.id} className="flex items-center justify-between py-3 border-b border-border">
              <div className="flex items-center gap-3">
                <Switch
                  checked={!!enabled[f.id]}
                  onCheckedChange={(v) => setEnabled({ ...enabled, [f.id]: v })}
                  className="data-[state=checked]:bg-highlight data-[state=unchecked]:bg-muted"
                />
                <span className="text-sm text-foreground">{f.name}</span>
              </div>
              <span className="text-[13px] text-muted-foreground">+${f.price}/mo</span>
            </div>
          ))}
        </div>

        <div className="mt-6 pt-4 border-t border-border">
          <div className="flex items-center justify-between mb-4">
            <span className="text-muted-foreground text-sm">Your plan:</span>
            <span className="text-xl font-semibold text-foreground tabular-nums">${total}/mo</span>
          </div>
          <button className="w-full h-12 rounded-lg bg-highlight text-primary-foreground font-semibold text-sm hover:opacity-90 transition-opacity">
            Start free trial →
          </button>
          <p className="text-center text-xs text-muted-foreground mt-3">No contracts. Cancel anytime.</p>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default PlansModal;
