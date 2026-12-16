import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import ChartUnderlay from "./ChartUnderlay";

it("keeps sale and bid markers out of pointer handling even with a sale link", () => {
  const container = document.createElement("div");
  container.innerHTML = renderToStaticMarkup(
    <ChartUnderlay
      bars={[]}
      dots={[
        { t: "2024-01-01", ms: 1, v: 10, variant: "sold", href: "/sale" },
        { t: "2024-01-02", ms: 2, v: 12, variant: "bid" },
      ]}
      px={x => x}
      py={y => y}
      hoverT={null}
      markerHover={0}
    />,
  );
  expect(container.querySelector("circle")?.closest("svg")).toHaveClass("pointer-events-none");
  expect(container.querySelector("path")?.closest("svg")).toHaveClass("pointer-events-none");
  expect(container.querySelector("a, button, [tabindex]")).toBeNull();
});
