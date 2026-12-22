# 0010. Show licensed Wikimedia photos per model, never auction listing photos

- Status: Accepted
- Date: 2026-12-10
- Governed code: `src/lib/modelPhotos.ts`, `src/pages/LiveAuctions.tsx`

## Context

Model pages read better with a photo of the car. Every sale in `auctions` already carries
`photo_url`, BaT's listing thumbnail, and BaT's image CDN serves cross-origin with no referer
check, so hotlinking them would work.

BaT's [Terms of Use](https://bringatrailer.com/terms-of-use/) rule that out. "Content"
explicitly includes photographs, and the terms forbid making content available "via frames or
in-line links" (an `<img>` pointing at their CDN is an in-line link), as well as copying or
displaying it without written permission. The photographs belong to sellers and their
photographers, licensed to BaT and not to third parties. A credit line does not change that.

The project must stay free, so licensing photos from a stock or editorial service is out.

## Decision

- **Listing photos are stored, never rendered.** `auctions.photo_url` stays as a reference to
  the source listing and is not selected by the client. Live auction cards link out to BaT and
  show no picture. `toModelPhoto` (`src/lib/modelPhotos.ts`) rejects any image URL that is not
  a Wikimedia Commons thumbnail, so a listing URL cannot reach an `<img>` by mistake.
- **One curated, freely licensed photo per model** lives in `model_photos`. Each row is a
  Wikimedia Commons file under CC BY, CC BY-SA, CC0 or public domain, plus its author, licence,
  licence URL, the years it depicts and a plain caption of what it shows.
- **Every photo is reviewed by eye against the model's generation and body style.** Automatic
  matching picks the wrong car too often (Wikipedia's "BMW M3" lead image is a 2021 G80, and
  "FJ40" returns a 2024 Land Cruiser). A model with no confident match gets a monotone
  placeholder: a wrong photo is worse than none.
- Images are served from `upload.wikimedia.org` thumbnails at standard widths (500 and 960;
  Wikimedia rejects non-standard widths with HTTP 400), with the credit line
  "Photo: Author / Licence" linking the file page and the licence.

## Consequences

**Governed code:** `src/components/shared/ModelThumb.tsx`.

- Coverage is limited to models someone has reviewed: 291 models as of 2026-12-10, chosen by
  sales volume and price. Broad buckets that span several generations (an "X5 2000-2024", an
  "AMG" catch-all, hot rods) get no photo, because any one car would misrepresent most of the
  sales. New rows are added by migration after review.
- No per-sale thumbnails. Sale rows link to the BaT listing, where the photos are.
- Model lists (brand page, search, similar models) show the same photo as a small 500px
  thumbnail, or the make's monogram when there is none. The credit there is the tooltip, and
  the row it sits in leads to the car page, which shows the full linked credit line: attribution
  "in any reasonable manner based on the medium", as the CC licences allow. Dense data grids
  (the dashboard screener, heat map) stay text only.
- The CSP must allow `img-src https://upload.wikimedia.org`.
- A photo can show a sibling of the model (a 996 Carrera 4S on the 996 Carrera page). Its
  caption says exactly what it shows.

## Alternatives considered

- Hotlink BaT thumbnails with attribution: against the terms above, and visible to any reviewer.
- Re-host copies of listing photos: also against the terms, and worse.
- Auto-match Wikipedia lead images for every model: free and scalable, but too often the wrong
  generation.
- Paid stock or press imagery: costs money, and press kits cover new cars, not collector cars.
