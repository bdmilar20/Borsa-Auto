import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { defined } from "@/test/defined";
import Sparkline from "./Sparkline";

vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: { children: ReactNode }) => children,
  AreaChart: ({ children }: { children: ReactNode }) => <svg>{children}</svg>,
  YAxis: () => null,
  Area: ({ fill }: { fill: string }) => <path fill={fill} />,
}));

it("binds each sparkline fill to its own gradient", () => {
  const container = document.createElement("div");
  container.innerHTML = renderToStaticMarkup(
    <>
      <Sparkline data={[1, 2]} positive />
      <Sparkline data={[1, 2]} positive />
    </>,
  );
  const ids = Array.from(container.querySelectorAll("svg"), svg => {
    const id = defined(svg.querySelector("linearGradient")).id;
    expect(id).toBeTruthy();
    expect(svg.querySelector("path")).toHaveAttribute("fill", `url(#${id})`);
    return id;
  });
  expect(new Set(ids).size).toBe(2);
});
