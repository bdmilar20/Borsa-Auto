import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, onTestFinished, vi } from "vitest";
import { defined } from "@/test/defined";
import { EMPTY_ANSWERS } from "./answers";
import { InterestsQuestion } from "./Questions";

it("keeps a selected make outside the top 24 removable without searching", () => {
  const models = Array.from({ length: 25 }, (_, i) => ({
    id: `make-${i}/coupe`,
    make: `Make ${i}`,
    model: "Coupe",
    yearStart: 1990,
    yearEnd: 1995,
    avgPrice: 20_000,
    auctionVolume: 25 - i,
    totalSales: 25 - i,
    lastSaleDate: null,
    priceHistory: [],
    monthLabels: [],
  }));
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const container = document.createElement("div");
  const root = createRoot(container);
  onTestFinished(() => {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  });
  const onChange = vi.fn();
  const render = (makes: string[]) => act(() => root.render(
    <InterestsQuestion answers={{ ...EMPTY_ANSWERS, makes }} models={models} loading={false} onChange={onChange} />,
  ));
  render([]);
  const group = defined(container.querySelector('[aria-label="Makes you follow"]'));
  expect(group.querySelectorAll("button")).toHaveLength(24);
  expect(group).not.toHaveTextContent("Make 24");

  render(["Make 24"]);
  const selected = defined(group.querySelector<HTMLButtonElement>('button[aria-pressed="true"]'));
  expect(selected).toHaveTextContent("Make 24");
  act(() => selected.click());
  expect(onChange).toHaveBeenCalledWith({ makes: [] });
});

it.each([
  [true, "Loading makes…"],
  [false, "Makes are unavailable right now."],
])("tells a wait for makes (%s) from an answer without any", (loading, text) => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const container = document.createElement("div");
  const root = createRoot(container);
  onTestFinished(() => {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  });
  act(() => root.render(<InterestsQuestion answers={EMPTY_ANSWERS} models={[]} loading={loading} onChange={vi.fn()} />));
  expect(container).toHaveTextContent(text);
});
