import { describe, expect, it } from "vitest";
import { toModelPhoto, toModelPhotoMap, wikimediaThumb, type ModelPhotoRow } from "./modelPhotos";

const row: ModelPhotoRow = {
  slug: "porsche/993",
  image_url:
    "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0a/Porsche_911_%28993%29.jpg/960px-Porsche_911_%28993%29.jpg",
  file_page_url: "https://commons.wikimedia.org/wiki/File:Porsche_911_(993).jpg",
  author: "Jane Doe",
  licence: "CC BY-SA 4.0",
  licence_url: "https://creativecommons.org/licenses/by-sa/4.0",
  depicts: "1997 Porsche 911 Carrera (993)",
};

describe("toModelPhoto", () => {
  it("maps a curated row", () => {
    expect(toModelPhoto(row)).toMatchObject({
      slug: "porsche/993",
      filePageUrl: row.file_page_url,
      licenceUrl: row.licence_url,
      depicts: row.depicts,
    });
  });

  it("returns null when there is no row", () => {
    expect(toModelPhoto(null)).toBeNull();
  });

  it("refuses any host but Wikimedia's thumbnail server", () => {
    // A listing photo must never reach an <img>, even if one is pasted into the table.
    expect(toModelPhoto({ ...row, image_url: "https://bringatrailer.com/wp-content/uploads/a.jpg" })).toBeNull();
    expect(toModelPhoto({ ...row, image_url: "https://upload.wikimedia.org/wikipedia/commons/0/0a/a.jpg" })).toBeNull();
  });
});

describe("wikimediaThumb", () => {
  it("swaps the width segment only", () => {
    expect(wikimediaThumb(row.image_url, 500)).toBe(
      "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0a/Porsche_911_%28993%29.jpg/500px-Porsche_911_%28993%29.jpg",
    );
  });
});

describe("toModelPhotoMap", () => {
  it("keys valid photos by slug and drops any off Wikimedia", () => {
    const map = toModelPhotoMap([
      row,
      { ...row, slug: "porsche/964", image_url: "https://bringatrailer.com/wp-content/uploads/x.jpg" },
    ]);
    expect([...map.keys()]).toEqual(["porsche/993"]);
    expect(map.get("porsche/993")?.depicts).toBe(row.depicts);
  });
});
