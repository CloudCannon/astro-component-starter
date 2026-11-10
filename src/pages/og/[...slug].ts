import seoData from "@data/seo.json";
import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { listCards } from "../../utils/og/paths";
import { renderCard } from "../../utils/og/render";

export async function getStaticPaths() {
  const [pages, posts] = await Promise.all([getCollection("pages"), getCollection("blog")]);

  const routedPages = pages.filter((page) => page.id !== "404");

  return listCards(routedPages, posts).map(({ slug, title, description, featuredImage }) => ({
    params: { slug },
    props: { title, description, featuredImage },
  }));
}

export const GET: APIRoute = async ({ params, props }) => {
  const { title, description, featuredImage } = props as {
    title: string;
    description?: string;
    featuredImage?: string | null;
  };
  const theme = seoData.shareImageTheme === "dark" ? "dark" : "light";
  // The extension the URL promised, not what the render happens to produce.
  const format = params.slug?.endsWith(".jpg") ? "jpeg" : "png";

  const png = await renderCard({
    title,
    description,
    siteName: seoData.name,
    siteUrl: new URL(seoData.url).host,
    logoSource: seoData.logoSource,
    logoAlternateSource: seoData.logoAlternateSource,
    theme,
    featuredImage,
    format,
  });

  return new Response(new Uint8Array(png), {
    headers: {
      "Content-Type": format === "jpeg" ? "image/jpeg" : "image/png",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
};
