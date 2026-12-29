"use client";

// Analytics loader: the site's own measurement tags, rendered from
// lib/site-config.json analyticsTags on the production build only (the
// preview and dev builds never load analytics, so QA's own visits are not
// counted and CSP report traffic stays clean). Renders nothing; in one
// useEffect it appends each configured tag's script element to <head>.
//
// Every vendor's bootstrap is ordinary code in this effect, never script
// text — an inline script would need a CSP hash, and the manifest generator
// must not have to chase one.
//
// Idempotent: React may re-mount the effect, so a script whose src is
// already in the head is never appended twice.

import { useEffect } from "react";
import siteConfig from "../lib/site-config.json";

type AnalyticsTags = {
  ga4?: string;
  gtm?: string;
  clarity?: string;
  cloudflare?: string;
  plausible?: { src?: string; domain?: string };
};

const tags = (siteConfig as { analyticsTags?: AnalyticsTags }).analyticsTags;

// Only this component may name an external script host, and only these.
function addScript(src: string, attrs: Record<string, string> = {}, async = true) {
  if (!src || typeof document === "undefined") return;
  if (document.querySelector('script[src="' + src.replace(/"/g, '\\"') + '"]')) return;
  const el = document.createElement("script");
  el.src = src;
  el.async = async;
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  document.head.appendChild(el);
}

export default function AnalyticsLoader() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production" || !tags) return;

    // GA4: gtag bootstrap, then the loader script.
    if (tags.ga4) {
      const w = window as unknown as { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void };
      w.dataLayer = w.dataLayer || [];
      w.gtag = function gtag(...args: unknown[]) {
        w.dataLayer!.push(args);
      };
      w.gtag("js", new Date());
      w.gtag("config", tags.ga4);
      addScript("https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(tags.ga4));
    }

    // Google Tag Manager: dataLayer bootstrap with gtm.start, then gtm.js.
    if (tags.gtm) {
      const w = window as unknown as { dataLayer?: unknown[] };
      w.dataLayer = w.dataLayer || [];
      w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      addScript("https://www.googletagmanager.com/gtm.js?id=" + encodeURIComponent(tags.gtm));
    }

    // Microsoft Clarity: queue bootstrap, then the tag script.
    if (tags.clarity) {
      const w = window as unknown as { clarity?: (...args: unknown[]) => void };
      w.clarity =
        w.clarity ||
        function clarity(...args: unknown[]) {
          (w.clarity as unknown as { q: unknown[] }).q = (w.clarity as unknown as { q?: unknown[] }).q || [];
          (w.clarity as unknown as { q: unknown[] }).q.push(args);
        };
      addScript("https://www.clarity.ms/tag/" + encodeURIComponent(tags.clarity));
    }

    // Cloudflare Web Analytics: the beacon with its token attribute.
    if (tags.cloudflare) {
      addScript("https://static.cloudflareinsights.com/beacon.min.js", {
        "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }),
      });
    }

    // Plausible: the configured script address with its data-domain. The
    // address comes from the config, never written here; an invalid URL is
    // skipped, never loaded.
    const plausible = tags.plausible;
    if (plausible?.src) {
      try {
        const url = new URL(plausible.src);
        if (url.protocol === "https:") {
          addScript(plausible.src, plausible.domain ? { "data-domain": plausible.domain } : {});
        }
      } catch {
        // Unparseable config value: skip it.
      }
    }
  }, []);

  return null;
}
