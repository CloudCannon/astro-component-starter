import type { ImageMetadata } from "astro";
import { getImage } from "astro:assets";

const VIDEO_POSTER_MAX_WIDTH = 1920;
const VIDEO_POSTER_MAX_HEIGHT = 1080;
const OG_IMAGE_WIDTH = 1200;
const OG_IMAGE_HEIGHT = 630;
const SEARCH_THUMBNAIL_WIDTH = 224;
const SEARCH_THUMBNAIL_HEIGHT = 160;

type ImageModule = string | ImageMetadata;

const imageFiles = import.meta.glob("/src/assets/images/**/*", {
  import: "default",
  eager: true,
}) as Record<string, ImageModule>;

const ASPECT_RATIO_MAP: Record<string, number> = {
  square: 1,
  landscape: 4 / 3,
  portrait: 3 / 4,
  widescreen: 16 / 9,
  "horizontal-strip": 16 / 5,
};

const POSITION_MAP: Record<string, string> = {
  "top-left": "northwest",
  "top-center": "north",
  "top-right": "northeast",
  "center-left": "west",
  "center-center": "center",
  "center-right": "east",
  "bottom-left": "southwest",
  "bottom-center": "south",
  "bottom-right": "southeast",
};

interface BasePreparedImageData {
  imageWidth: number | undefined;
  imageHeight: number | undefined;
  finalWidth: number | undefined;
  finalHeight: number | undefined;
  filteredWidths: number[];
  useFit: "cover" | undefined;
  usePosition: string | undefined;
}

interface OptimizedPreparedImageData extends BasePreparedImageData {
  imageSrc: ImageMetadata;
  shouldRenderOptimizedPicture: true;
}

interface StandardPreparedImageData extends BasePreparedImageData {
  imageSrc: string | undefined;
  shouldRenderOptimizedPicture: false;
}

export type PreparedImageData = OptimizedPreparedImageData | StandardPreparedImageData;

interface PrepareImageOptions {
  source?: string;
  width?: number;
  height?: number;
  widths?: unknown;
  aspectRatio?: string | null;
  positionVertical?: string;
  positionHorizontal?: string;
}

const getLocalImageAsset = (source: string) => {
  const imageKey = Object.keys(imageFiles).find((key) => key.endsWith(source));

  return imageKey ? imageFiles[imageKey] : null;
};

/** The native width earns its own variant only when this much larger than the biggest step. */
const NATIVE_WIDTH_TOLERANCE = 1.1;

/** The height that keeps the source's native ratio at `width`. */
export const heightForWidth = (
  nativeWidth: number,
  nativeHeight: number,
  requestedWidth: number
): number => {
  if (!Number.isFinite(nativeWidth) || nativeWidth <= 0) {
    return Math.max(1, Math.round(nativeHeight));
  }

  return Math.max(1, Math.round((nativeHeight * requestedWidth) / nativeWidth));
};

export const getResponsiveWidths = (candidates: unknown, maxWidth?: number) => {
  const normalizedWidths = Array.isArray(candidates)
    ? [
        ...new Set(
          candidates
            .map((value) => Number(value))
            .filter((value) => Number.isFinite(value) && value > 0)
            .map((value) => Math.round(value))
        ),
      ].sort((a, b) => a - b)
    : [];

  if (!maxWidth) {
    return normalizedWidths;
  }

  const nativeWidth = Math.max(1, Math.round(maxWidth));
  const filteredWidths = normalizedWidths.filter((candidateWidth) => candidateWidth <= nativeWidth);

  if (filteredWidths.length === 0) {
    return [nativeWidth];
  }

  // Without the native width a 1181px source caps at 640w. Above every step the cap is
  // deliberate: a 6000px upload must not become a 6000px variant.
  const largestCandidate = normalizedWidths[normalizedWidths.length - 1];
  const largestStep = filteredWidths[filteredWidths.length - 1];
  const fillsGapBetweenSteps =
    nativeWidth < largestCandidate && nativeWidth > largestStep * NATIVE_WIDTH_TOLERANCE;

  return fillsGapBetweenSteps ? [...filteredWidths, nativeWidth] : filteredWidths;
};

export function resolveImageSource(source: string) {
  return resolveShareImage(source).src;
}

export type ShareImage = {
  src: string;
  width?: number;
  height?: number;
  /** Set for local raster assets so callers can produce a 1200×630 OG crop. */
  metadata?: ImageMetadata;
  isSvg: boolean;
};

export function resolveShareImage(source: string): ShareImage {
  const isSvg = source.toLowerCase().endsWith(".svg");

  if (!source.startsWith("/src/")) {
    return { src: source, isSvg };
  }

  const resolvedImage = getLocalImageAsset(source);

  if (!resolvedImage) {
    return { src: source, isSvg };
  }

  if (typeof resolvedImage === "string") {
    return { src: resolvedImage, isSvg };
  }

  return {
    src: resolvedImage.src,
    width: resolvedImage.width,
    height: resolvedImage.height,
    metadata: isSvg ? undefined : resolvedImage,
    isSvg,
  };
}

/** Site-relative src plus width/height for Open Graph. Local photos become a 1200×630 cover crop. */
export async function resolveOpenGraphImage(source: string): Promise<{
  src: string;
  width?: number;
  height?: number;
}> {
  const share = resolveShareImage(source);

  if (share.metadata) {
    const { src, attributes } = await getImage({
      src: share.metadata,
      width: OG_IMAGE_WIDTH,
      height: OG_IMAGE_HEIGHT,
      fit: "cover",
    });

    return {
      src,
      width: Number(attributes.width) || OG_IMAGE_WIDTH,
      height: Number(attributes.height) || OG_IMAGE_HEIGHT,
    };
  }

  return { src: share.src, width: share.width, height: share.height };
}

/** Small cover crop for the search result slot; `null` for SVGs, which read as glyphs, not pictures. */
export async function resolveSearchThumbnail(source: string): Promise<string | null> {
  const share = resolveShareImage(source);

  if (share.isSvg) return null;
  if (!share.metadata) return share.src;

  const { src } = await getImage({
    src: share.metadata,
    width: SEARCH_THUMBNAIL_WIDTH,
    height: SEARCH_THUMBNAIL_HEIGHT,
    fit: "cover",
  });

  return src;
}

export async function resolveVideoPosterSource(source: string): Promise<string> {
  const trimmed = source.trim();

  if (!trimmed.startsWith("/src/")) {
    return trimmed;
  }

  const resolvedImage = getLocalImageAsset(trimmed);

  if (!resolvedImage) {
    return trimmed;
  }

  if (typeof resolvedImage === "string") {
    return resolvedImage;
  }

  if (trimmed.toLowerCase().endsWith(".svg")) {
    return resolvedImage.src;
  }

  const w = resolvedImage.width;
  const h = resolvedImage.height;

  if (!w || !h) {
    const { src } = await getImage({
      src: resolvedImage,
      width: VIDEO_POSTER_MAX_WIDTH,
    });

    return src;
  }

  const scale = Math.min(1, VIDEO_POSTER_MAX_WIDTH / w, VIDEO_POSTER_MAX_HEIGHT / h);
  const outW = Math.max(1, Math.round(w * scale));
  const outH = Math.max(1, Math.round(h * scale));

  const { src } = await getImage({
    src: resolvedImage,
    width: outW,
    height: outH,
  });

  return src;
}

export function prepareImageData({
  source,
  width,
  height,
  widths,
  aspectRatio,
  positionVertical = "center",
  positionHorizontal = "center",
}: PrepareImageOptions): PreparedImageData {
  const isLocalSource = typeof source === "string" && source.startsWith("/src/");
  const isSvg = typeof source === "string" && source.toLowerCase().endsWith(".svg");

  let imageSrc: string | ImageMetadata | undefined = source;
  let imageWidth = width;
  let imageHeight = height;
  let shouldRenderOptimizedPicture = false;

  if (isLocalSource && source) {
    const resolvedImage = getLocalImageAsset(source);

    if (resolvedImage) {
      if (typeof resolvedImage === "string") {
        imageSrc = resolvedImage;
      } else if (isSvg) {
        imageSrc = resolvedImage.src;
        imageWidth = imageWidth || resolvedImage.width;
        imageHeight = imageHeight || resolvedImage.height;
      } else {
        imageSrc = resolvedImage;
        imageWidth = imageWidth || resolvedImage.width;
        imageHeight = imageHeight || resolvedImage.height;
        shouldRenderOptimizedPicture = true;

        // Skipped when a named crop is about to replace both edges.
        if (
          (!aspectRatio || aspectRatio === "none") &&
          width &&
          !height &&
          resolvedImage.width &&
          resolvedImage.height
        ) {
          imageHeight = heightForWidth(resolvedImage.width, resolvedImage.height, width);
        }
      }
    } else {
      console.warn(`Local image not found for path: ${source}`);
    }
  } else if (
    typeof source === "string" &&
    source.length > 0 &&
    !/^([a-z][a-z0-9+.-]*:|\/|#)/i.test(source)
  ) {
    console.warn(
      `Image source "${source}" is a bare or relative path that resolves against the page URL and will 404; use /src/assets/... or an absolute URL`
    );
  }

  let finalWidth = imageWidth;
  let finalHeight = imageHeight;
  let useFit: "cover" | undefined;
  let usePosition: string | undefined;

  if (
    aspectRatio &&
    aspectRatio !== "none" &&
    shouldRenderOptimizedPicture &&
    imageSrc &&
    imageWidth
  ) {
    const targetAspect = ASPECT_RATIO_MAP[aspectRatio];

    if (targetAspect) {
      let maxWidth: number;
      let maxHeight: number;

      if (targetAspect === 1 && imageHeight) {
        const dimension = Math.min(imageWidth, imageHeight);

        maxWidth = dimension;
        maxHeight = dimension;
      } else if (imageHeight) {
        const heightFromWidth = imageWidth / targetAspect;

        if (heightFromWidth <= imageHeight) {
          maxWidth = imageWidth;
          maxHeight = Math.round(imageWidth / targetAspect);
        } else {
          maxWidth = Math.round(imageHeight * targetAspect);
          maxHeight = imageHeight;
        }
      } else {
        maxWidth = imageWidth;
        maxHeight = Math.round(imageWidth / targetAspect);
      }

      finalWidth = maxWidth;
      finalHeight = maxHeight;
      useFit = "cover";

      const positionKey = `${positionVertical}-${positionHorizontal}`;

      usePosition = POSITION_MAP[positionKey] || "center";
    }
  }

  const filteredWidths =
    shouldRenderOptimizedPicture && finalWidth
      ? getResponsiveWidths(widths, finalWidth)
      : getResponsiveWidths(widths);

  if (shouldRenderOptimizedPicture && typeof imageSrc === "object") {
    return {
      imageSrc,
      imageWidth,
      imageHeight,
      finalWidth,
      finalHeight,
      filteredWidths,
      shouldRenderOptimizedPicture: true,
      useFit,
      usePosition,
    };
  }

  return {
    imageSrc: typeof imageSrc === "string" ? imageSrc : imageSrc?.src,
    imageWidth,
    imageHeight,
    finalWidth,
    finalHeight,
    filteredWidths,
    shouldRenderOptimizedPicture: false,
    useFit,
    usePosition,
  };
}

export function imageDisplayWidthStyle(displayWidth: unknown): string | undefined {
  const px = typeof displayWidth === "string" ? Number(displayWidth) : displayWidth;

  if (typeof px !== "number" || !Number.isFinite(px) || px <= 0) return undefined;

  return `--image-display-width: ${px}px`;
}
