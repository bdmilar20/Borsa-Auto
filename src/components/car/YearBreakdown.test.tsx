import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { defined } from "@/test/defined";
import YearBreakdown from "./YearBreakdown";

it("dims years below three sales and suppresses both their median and price band", () => {
  const rows = [
    { year: 1990, count: 2, median: 50_000, p25: 40_000, p75: 60_000 },
    { year: 1991, count: 3, median: 20_000, p25: 15_000, p75: 25_000 },
  ];
  const container = document.createElement("div");
  container.innerHTML = renderToStaticMarkup(<YearBreakdown rows={rows} />);
  const [thin, solid] = container.querySelectorAll("tbody tr");

  expect(thin).toHaveClass("text-muted-foreground");
  expect(Array.from(thin.querySelectorAll("td"), (cell) => cell.textContent)).toEqual(["1990", "2", "—", "too few sales"]);
  expect(thin.querySelector('[role="img"]')).toBeNull();

  expect(solid).not.toHaveClass("text-muted-foreground");
  expect(solid).toHaveTextContent("$20,000");
  expect(defined(solid.querySelector('[role="img"]'))).toHaveAccessibleName("$15,000 to $25,000, median $20,000");
});
