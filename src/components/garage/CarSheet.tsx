import { useState, type FormEvent } from "react";
import MakeMark from "@/components/shared/MakeMark";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { describe } from "@/lib/carContext";
import { parseMoney } from "@/lib/garageMath";
import type { MarketModel } from "@/lib/marketModel";
import { newId, type GarageCar, type SaveGarageInput } from "@/lib/preferences";
import ModelPicker from "./ModelPicker";
import { reportError } from "@/lib/reportError";

interface CarSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  models: MarketModel[];
  /** The car being edited; null adds a new one. */
  car: GarageCar | null;
  /** Model to preselect when adding, e.g. from a car page's "Add to My Garage". */
  initialSlug?: string | null;
  onSave: (input: SaveGarageInput) => Promise<void> | void;
}

const labelCls = "block font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground";
const inputCls =
  "mt-2 h-11 w-full border border-border bg-transparent px-3.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-foreground focus:outline-none";

const thisYear = new Date().getFullYear();

/** Add or edit one owned car. */
const CarSheet = ({ open, onOpenChange, models, car, initialSlug = null, onSave }: CarSheetProps) => {
  const [slug, setSlug] = useState<string | null>(() => car?.modelSlug ?? initialSlug);
  const [year, setYear] = useState(() => (car?.year ? String(car.year) : ""));
  const [price, setPrice] = useState(() => (car?.purchasePrice ? String(car.purchasePrice) : ""));
  const [date, setDate] = useState(() => car?.purchaseDate ?? "");
  const [notes, setNotes] = useState(() => car?.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [prev, setPrev] = useState({ open, car, initialSlug });

  if (open && (!prev.open || prev.car !== car || prev.initialSlug !== initialSlug)) {
    setPrev({ open, car, initialSlug });
    setSlug(car?.modelSlug ?? initialSlug);
    setYear(car?.year ? String(car.year) : "");
    setPrice(car?.purchasePrice ? String(car.purchasePrice) : "");
    setDate(car?.purchaseDate ?? "");
    setNotes(car?.notes ?? "");
    setError(null);
    setBusy(false);
  } else if (!open && prev.open) {
    setPrev({ open, car, initialSlug });
  }

  const model = models.find((m) => m.id === slug);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!slug) return setError("Choose a model first.");
    const yearNum = year.trim() ? Number(year) : null;
    if (yearNum != null && (!Number.isInteger(yearNum) || yearNum < 1885 || yearNum > thisYear + 1)) {
      return setError("Enter a four-digit model year, or leave it blank.");
    }
    const priceNum = parseMoney(price);
    if (price.trim() && priceNum == null) return setError("Enter the purchase price as a number, like 110000 or 110k.");
    setBusy(true);
    try {
      await onSave({
        id: car?.id ?? newId(),
        modelSlug: slug,
        year: yearNum,
        purchasePrice: priceNum,
        purchaseDate: date || null,
        notes: notes.trim() || null,
      });
      onOpenChange(false);
    } catch (error) {
      reportError("garage.save", error);
      setError("We could not save that. Try again.");
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto border-border bg-background sm:max-w-md">
        <SheetHeader>
          <SheetTitle className="font-display text-2xl font-normal">{car ? "Edit car" : "Add a car"}</SheetTitle>
          <SheetDescription>
            Purchase price and date are optional. Without them we still track the model's market value.
          </SheetDescription>
        </SheetHeader>

        <form onSubmit={submit} className="mt-6 space-y-5">
          <div>
            <span className={labelCls}>Model</span>
            {model ? (
              <div className="mt-2 flex items-center gap-3 border border-border px-3.5 py-2.5">
                <MakeMark make={model.make} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-foreground">
                    {model.make} {model.model}
                  </span>
                  <span className="block truncate font-mono text-[11px] text-muted-foreground">{describe(model)}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setSlug(null)}
                  className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  Change
                </button>
              </div>
            ) : slug ? (
              <p className="mt-2 text-sm text-muted-foreground">
                {slug} has no market data right now.{" "}
                <button type="button" onClick={() => setSlug(null)} className="text-foreground underline underline-offset-4">
                  Choose another
                </button>
              </p>
            ) : (
              <ModelPicker
                className="mt-2"
                models={models}
                label="Search for your car's model"
                placeholder="Search make or model, e.g. 911 or S2000"
                autoFocus
                onPick={(m) => {
                  setSlug(m.id);
                  setYear((y) => y || (m.yearStart ? String(m.yearStart) : ""));
                }}
              />
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <label className={labelCls}>
              Year
              <input inputMode="numeric" maxLength={4} value={year} onChange={(e) => setYear(e.target.value.replace(/\D/g, ""))} className={`${inputCls} font-mono tabular-nums`} />
            </label>
            <label className={labelCls}>
              Purchase price
              <input
                inputMode="decimal"
                placeholder="$"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </label>
          </div>

          <label className={labelCls}>
            Purchase date
            <input type="date" value={date} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setDate(e.target.value)} className={`${inputCls} font-mono`} />
          </label>

          <label className={labelCls}>
            Notes
            <textarea
              rows={3}
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={`${inputCls} h-auto resize-none py-2.5`}
            />
          </label>

          {error && (
            <p role="alert" className="text-sm text-foreground">
              {error}
            </p>
          )}

          <div className="flex gap-3 pt-2">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex h-11 items-center justify-center bg-foreground px-6 font-mono text-[11px] uppercase tracking-[0.1em] text-background transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {busy ? "Saving…" : car ? "Save changes" : "Add to garage"}
            </button>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="inline-flex h-11 items-center justify-center border border-border px-5 font-mono text-[11px] uppercase tracking-[0.1em] text-foreground hover:border-border-hover"
            >
              Cancel
            </button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
};

export default CarSheet;
