import { useEffect } from 'react';
import { buildStructuredDataGraph, ROUTE_SEO } from '../data/seoMetadata';

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string) {
  let link = document.head.querySelector('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

export function usePageSeo(pathname: string) {
  useEffect(() => {
    const page = ROUTE_SEO[pathname] || ROUTE_SEO['/'];
    const origin = window.location.origin;
    const canonicalUrl = `${origin}${page.path === '/' ? '' : page.path}`;
    const fullOgImage = page.ogImage.startsWith('http')
      ? page.ogImage
      : `${origin}${page.ogImage}`;

    document.title = page.title;
    upsertMeta('name', 'description', page.description);
    upsertCanonical(canonicalUrl);

    upsertMeta('property', 'og:type', 'website');
    upsertMeta('property', 'og:title', page.title);
    upsertMeta('property', 'og:description', page.description);
    upsertMeta('property', 'og:url', canonicalUrl);
    upsertMeta('property', 'og:image', fullOgImage);
    upsertMeta('property', 'og:image:alt', page.ogImageAlt);

    upsertMeta('name', 'twitter:card', 'summary_large_image');
    upsertMeta('name', 'twitter:title', page.title);
    upsertMeta('name', 'twitter:description', page.description);
    upsertMeta('name', 'twitter:image', fullOgImage);

    const scriptId = 'sri-structured-data';
    let script = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement('script');
      script.id = scriptId;
      script.type = 'application/ld+json';
      document.head.appendChild(script);
    }
    script.textContent = JSON.stringify(buildStructuredDataGraph(page, origin));
  }, [pathname]);
}
