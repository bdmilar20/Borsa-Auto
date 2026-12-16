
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
  imageUrl: string;
  filePageUrl: string;
  author: string;
  licence: string;
  licenceUrl: string | null;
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

export const toModelPhotoMap = (rows: ModelPhotoRow[]): Map<string, ModelPhoto> => {
  const map = new Map<string, ModelPhoto>();
  for (const r of rows) {
    const p = toModelPhoto(r);
    if (p) map.set(p.slug, p);
  }
  return map;
};

export const wikimediaThumb = (url: string, width: number): string =>
  url.replace(/\/\d+px-([^/]+)$/, `/${width}px-$1`);
