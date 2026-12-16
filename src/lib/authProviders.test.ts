import { describe, expect, it } from "vitest";
import { safeNext } from "./authProviders";

describe("safeNext", () => {
  it("keeps in-app paths", () => {
    expect(safeNext("/car/porsche/911-sc?range=1Y")).toBe("/car/porsche/911-sc?range=1Y");
  });

  it.each([null, "", "https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "/\t/evil.example", "/\n/evil.example", "/\r/evil.example", "/%09/x\u0000", "/x\u001f", "/x\u007f"])(
    "falls back to the dashboard for %j",
    (next) => {
      expect(safeNext(next)).toBe("/dashboard");
    },
  );
});
