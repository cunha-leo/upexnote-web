import { describe, expect, it } from "vitest";
import { isConflict, ApiError } from "./api";
import { THEMES } from "./appearance";

describe("UpexNote Web source contracts", () => {
  it("keeps exactly the 12 themes from Desktop v0.45", () => {
    expect(THEMES.map(x=>x[0])).toEqual([
      "light","github-light","dark","github-dark","one-dark","tokyo-night",
      "catppuccin","rose-pine","monokai-pro","nord","grafite","oled"
    ]);
  });
  it("surfaces concurrent revisions as conflicts", () => {
    expect(isConflict(new ApiError(409, { detail: "revision conflict" }))).toBe(true);
    expect(isConflict(new ApiError(401, { detail: "unauthorized" }))).toBe(false);
  });
});
