import { useEffect } from 'react';
import { buildStructuredDataGraph } from '../data/seoMetadata';
import { useSiteContent } from '../context/SiteContentContext';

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
  const { routeSeo, settings } = useSiteContent();

  useEffect(() => {
    if (pathname.startsWith('/admin')) {
      document.title = `Admin Console | ${settings.name}`;
      upsertMeta('name', 'robots', 'noindex, nofollow');
      upsertMeta(
        'name',
        'description',
        `Management portal for ${settings.name} website CMS, PMS, media library, and guest enquiries.`
      );
      return;
    }

    const page = routeSeo[pathname] || routeSeo['/'];
    upsertMeta('name', 'robots', page.noIndex ? 'noindex, nofollow' : 'index, follow');
    const origin = window.location.origin;
    const defaultCanonical = `${origin}${page.path === '/' ? '' : page.path}`;
    const canonicalUrl = page.canonicalUrl?.trim() || defaultCanonical;
    const ogTitle = page.ogTitle?.trim() || page.title;
    const ogDescription = page.ogDescription?.trim() || page.description;
    const fullOgImage = page.ogImage.startsWith('http') || page.ogImage.startsWith('data:')
      ? page.ogImage
      : `${origin}${page.ogImage}`;

    document.title = page.title;
    upsertMeta('name', 'description', page.description);
    upsertCanonical(canonicalUrl);

    upsertMeta('property', 'og:type', 'website');
    upsertMeta('property', 'og:title', ogTitle);
    upsertMeta('property', 'og:description', ogDescription);
    upsertMeta('property', 'og:url', canonicalUrl);
    upsertMeta('property', 'og:image', fullOgImage);
    upsertMeta('property', 'og:image:alt', page.ogImageAlt);

    upsertMeta('name', 'twitter:card', 'summary_large_image');
    upsertMeta('name', 'twitter:title', ogTitle);
    upsertMeta('name', 'twitter:description', ogDescription);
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
  }, [pathname, routeSeo, settings.name]);
}
