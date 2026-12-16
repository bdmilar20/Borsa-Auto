import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QUESTION_TITLES } from "@/components/onboarding/answers";
import Onboarding from "./Onboarding";

const save = vi.fn();

vi.mock("@/lib/preferences", () => ({
  usePreferences: () => ({ preferences: {}, isSuccess: false }),
  useUpdatePreferences: () => ({ mutateAsync: save }),
  useGarage: () => ({ garage: [] }),
  useSaveGarageCar: () => ({}),
}));
vi.mock("@/lib/auctionsQueries", () => ({ useMarketModels: () => ({ data: [] }) }));
vi.mock("@/lib/watchlist", () => ({ useWatchlist: () => [] }));

describe("Onboarding", () => {
  const container = document.createElement("div");
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    save.mockReset();
    root = createRoot(container);
    act(() => root.render(
      <MemoryRouter initialEntries={["/onboarding"]}>
        <Routes>
          <Route path="/onboarding" element={<Onboarding />} />
          <Route path="/dashboard" element="Dashboard" />
        </Routes>
      </MemoryRouter>,
    ));
  });

  afterEach(() => {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  });

  function click(label: string) {
    const button = Array.from(container.querySelectorAll("button")).find((b) => b.textContent === label);
    if (!button) throw new Error(`Missing button: ${label}`);
    act(() => button.click());
  }

  it("clears only the skipped question, then saves remaining answers and exits on Skip for now", async () => {
    click("Buying");
    click("Continue");
    click("1980s");
    click("Skip");
    expect(container.querySelector("h1")?.textContent).toBe(QUESTION_TITLES.owns);
    expect(save).not.toHaveBeenCalled();

    await act(async () => { click("Skip for now"); });
    expect(save).toHaveBeenCalledWith(expect.objectContaining({
      uses: ["buying"],
      interestsEras: [],
      onboardedAt: expect.any(String),
    }));
    expect(container.textContent).toBe("Dashboard");
  });

  it("marks onboarding complete when every question is skipped and the user finishes", async () => {
    for (let i = 0; i < 4; i++) click("Skip");
    expect(save).not.toHaveBeenCalled();
    await act(async () => { click("Open my dashboard"); });
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ onboardedAt: expect.any(String) }));
    expect(container.textContent).toBe("Dashboard");
  });

  it("lets Enter advance an answered question except on buttons, inputs and links", () => {
    const heading = container.querySelector("h1");
    const main = container.querySelector("main");
    if (!heading || !main) throw new Error("Missing onboarding question");
    function enter(target: Element) {
      act(() => { target.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
    }

    enter(heading);
    expect(heading.textContent).toBe(QUESTION_TITLES.uses);
    click("Buying");
    for (const tag of ["button", "input", "a"]) {
      const control = document.createElement(tag);
      main.append(control);
      enter(control);
      control.remove();
      expect(heading.textContent).toBe(QUESTION_TITLES.uses);
    }
    enter(heading);
    expect(heading.textContent).toBe(QUESTION_TITLES.interests);
  });
});
