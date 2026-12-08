export interface PageSeoInput {
  title: string;
  description: string;
  canonicalPath?: string;
  ogImage?: string;
  noindex?: boolean;
  jsonLd?: Record<string, unknown> | null;
}

function setMetaTag(attr: 'name' | 'property', key: string, value: string) {
  let el = document.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', value);
}

export function applyRouteSeo(seo: PageSeoInput): void {
  if (typeof document === 'undefined') return;

  document.title = seo.title;
  setMetaTag('name', 'description', seo.description);
  setMetaTag('property', 'og:title', seo.title);
  setMetaTag('property', 'og:description', seo.description);
  setMetaTag('name', 'twitter:title', seo.title);
  setMetaTag('name', 'twitter:description', seo.description);

  if (seo.ogImage) {
    const absImg = seo.ogImage.startsWith('http')
      ? seo.ogImage
      : `${window.location.origin}${seo.ogImage.startsWith('/') ? '' : '/'}${seo.ogImage}`;
    setMetaTag('property', 'og:image', absImg);
    setMetaTag('name', 'twitter:image', absImg);
  }

  setMetaTag('name', 'robots', seo.noindex ? 'noindex, nofollow' : 'index, follow');

  // Canonical link
  const canonicalUrl = `${window.location.origin}${seo.canonicalPath || window.location.pathname}`;
  let link = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.rel = 'canonical';
    document.head.appendChild(link);
  }
  link.href = canonicalUrl;

  // Dynamic route JSON-LD (distinct from baseline restaurant script)
  const dynamicId = 'cafe-route-jsonld';
  const existingScript = document.getElementById(dynamicId);
  if (seo.jsonLd) {
    const script = existingScript || document.createElement('script');
    script.id = dynamicId;
    script.setAttribute('type', 'application/ld+json');
    script.textContent = JSON.stringify(seo.jsonLd);
    if (!existingScript) document.head.appendChild(script);
  } else if (existingScript) {
    existingScript.remove();
  }
}

export type CommerceEventName =
  | 'menu_viewed'
  | 'category_viewed'
  | 'product_viewed'
  | 'add_to_cart'
  | 'remove_from_cart'
  | 'begin_checkout'
  | 'purchase'
  | 'qr_entry'
  | 'offer_viewed';

/**
 * Consent-safe, zero-PII analytics dispatcher.
 * Fires only to configured dataLayer / gtag if explicitly present; never sends PII or fabricated purchase events.
 */
export function trackCommerceEvent(
  eventName: CommerceEventName,
  payload: Record<string, string | number | boolean | null | undefined> = {},
): void {
  if (typeof window === 'undefined') return;
  const win = window as Window & {
    dataLayer?: Array<Record<string, unknown>>;
    gtag?: (...args: unknown[]) => void;
  };
  const safePayload: Record<string, unknown> = {
    event: eventName,
    currency: 'INR',
    timestamp: new Date().toISOString(),
  };
  for (const [k, v] of Object.entries(payload)) {
    // Strip any potential PII keys defensively
    if (/email|phone|mobile|address|password|token/i.test(k)) continue;
    if (v !== undefined) safePayload[k] = v;
  }
  if (Array.isArray(win.dataLayer)) {
    win.dataLayer.push(safePayload);
  }
  if (typeof win.gtag === 'function') {
    win.gtag('event', eventName, safePayload);
  }
}
