/**
 * One licensed photo per model, from the curated `model_photos` table.
 *
 * Every photo is a Wikimedia Commons file under a free licence (CC BY, CC BY-SA,
 * CC0 or public domain), reviewed by hand against the model's generation, and
 * served from Wikimedia's own thumbnail URLs with the author and licence shown.
 * Auction listing photos (`auctions.photo_url`) are stored but never rendered:
 * Bring a Trailer's terms forbid showing them through in-line links. See
 * `docs/adr/0010-licensed-model-photos.md`.
 */

export interface ModelPhotoRow {
  slug: string;
  image_url: string;
  file_page_url: string;
  author: string;
  licence: string;
  licence_url: string | null;
  depicts: string;
}

export interface ModelPhoto {
  slug: string;
  /** A Wikimedia thumbnail URL at 960px; see `wikimediaThumb` for other widths. */
  imageUrl: string;
  /** The Commons file page: author, licence and full-size original. */
  filePageUrl: string;
  author: string;
  licence: string;
  licenceUrl: string | null;
  /** What the photo shows, e.g. "1997 Porsche 911 Carrera (993)". Also the alt text. */
  depicts: string;
}

const WIKIMEDIA_THUMB = /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/thumb\/.+\/(\d+)px-[^/]+$/;

export const toModelPhoto = (r: ModelPhotoRow | null): ModelPhoto | null =>
  r && WIKIMEDIA_THUMB.test(r.image_url)
    ? {
        slug: r.slug,
        imageUrl: r.image_url,
        filePageUrl: r.file_page_url,
        author: r.author,
        licence: r.licence,
        licenceUrl: r.licence_url,
        depicts: r.depicts,
      }
    : null;

/** Every valid photo keyed by model slug, for lists that show many models at once. */
export const toModelPhotoMap = (rows: ModelPhotoRow[]): Map<string, ModelPhoto> => {
  const map = new Map<string, ModelPhoto>();
  for (const r of rows) {
    const p = toModelPhoto(r);
    if (p) map.set(p.slug, p);
  }
  return map;
};

/**
 * The same Commons thumbnail at another width. Wikimedia renders thumbnails on
 * request from the `NNNpx-` path segment; it serves a fixed set of steps from
 * cache, so callers should stick to common widths (500, 960, 1280).
 */
export const wikimediaThumb = (url: string, width: number): string =>
  url.replace(/\/\d+px-([^/]+)$/, `/${width}px-$1`);
