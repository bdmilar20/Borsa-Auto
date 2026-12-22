import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AreaChart, YAxis } from "recharts";
import { expect, it, vi } from "vitest";
import { defined } from "@/test/defined";
import Sparkline from "./Sparkline";

vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: { children: ReactNode }) => children,
  AreaChart: vi.fn(({ children }: { children: ReactNode }) => <svg>{children}</svg>),
  YAxis: vi.fn(() => null),
  Area: ({ fill }: { fill: string }) => <path fill={fill} />,
}));

it("passes the full series and shared domain to Recharts", () => {
  const data = [8, 3, 5, 9, 2, 6, 4, 7, 1, 5, 8, 4, 6, 9, 7];
  const domain: [number, number] = [-10, 20];
  renderToStaticMarkup(<Sparkline data={data} positive domain={domain} />);

  expect(vi.mocked(AreaChart).mock.lastCall?.[0].data).toEqual(data.map((v, i) => ({ v, i })));
  expect(vi.mocked(YAxis).mock.lastCall?.[0].domain).toEqual(domain);
});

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
