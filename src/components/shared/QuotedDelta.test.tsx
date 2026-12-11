import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import QuotedDelta from "./QuotedDelta";

describe("QuotedDelta", () => {
  it("shows the change when there is one", () => {
    const html = renderToStaticMarkup(<QuotedDelta value={12.3} showArrow={false} />);
    expect(html).toContain("+12.3%");
    expect(html).toContain("text-up");
  });

  it("shows a dash that explains itself when the change is not quoted", () => {
    const html = renderToStaticMarkup(<QuotedDelta value={null} />);
    expect(html).toContain("—");
    expect(html).toContain('title="Fewer than 5 sales at one end of this window"');
    expect(html).not.toMatch(/text-(up|down)/);
  });
});
