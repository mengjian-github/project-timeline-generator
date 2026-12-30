// CSP script-src (CSP_SCRIPT_SRC wrangler var):
//   unset / anything else -> no script-src of either kind (the default). The
//                            enforced header still carries base-uri,
//                            object-src, frame-src, frame-ancestors and
//                            form-action on every response.
//   "enforce"             -> script-src joins the enforced header, by an
//                            explicit per-site decision.
// The default used to be Content-Security-Policy-Report-Only with no report
// endpoint: it enforced nothing, reported nowhere, and every browser logged a
// console error about it on every page, which the QA tester reported as the
// site's defect (Mashup Creator run_0a7bd2d5-2e9-infra-qa, 2026-11-14).
// Enforcing by default is not safe yet: the sites' ad and analytics tags load
// scripts the allowlist cannot foresee, and a blocked script is a broken tool
// or lost revenue that nothing on the page reports.
// The enforce allowlist comes from dist/__shipsite/csp.json (written by the
// postbuild generate-csp-manifest.mjs): per-route sha256 hashes for inline
// scripts plus the sanctioned external script hosts, with 'wasm-unsafe-eval'
// and blob: for the in-browser tools (WebAssembly decoders, blob-URL workers
// and audio worklets). A missing manifest or an unmapped route fails open: no
// script-src is sent for that response, with a console note so the gap is
// observable.
// Platform sign-in and relay kit (rewritten by the build, read-only): mounted
// at the top of fetch so the bridge owns its routes when the platform binds
// it; when it answers null the site's own fallbacks below serve the paths.
import { handleShipsiteAuth } from "./lib/shipsite-auth.mjs";
import { handleShipsiteRelay } from "./lib/shipsite-relay.mjs";

const cspManifestCache = new WeakMap();

// The site's analytics report through its own Content-Security-Policy. A
// feature that reaches another host (sign-in, payments, a model download)
// adds that host to the header's connect-src or script-src; the measurement
// hosts stay beside it, whatever else the header names. Pitch Changer
// (2026-12-10): the build that turned sign-in on wrote `connect-src 'self'`
// plus Google's sign-in hosts, and every GA4 and Plausible hit was refused
// while the page still carried both tags. withMeasurementHosts runs on the
// final header, so the header can grow anywhere above it. A directive the
// header leaves out allows everything already; with default-src only, the
// directive is spelled out from it. Must stay a superset of what
// shared/measurement-csp.ts reads on the live page.
const MEASUREMENT_SCRIPT_HOSTS = [
  "https://www.googletagmanager.com", "https://*.googletagmanager.com",
  "https://www.google-analytics.com", "https://*.google-analytics.com",
  "https://www.clarity.ms", "https://*.clarity.ms",
  "https://static.cloudflareinsights.com",
  "https://plausible.io",
];
const MEASUREMENT_CONNECT_HOSTS = [
  ...MEASUREMENT_SCRIPT_HOSTS,
  "https://*.analytics.google.com", "https://www.google.com",
  "https://cloudflareinsights.com",
];

/** `policy` with the measurement hosts (plus `extraHosts`: the site's own Plausible and ad hosts from csp.json) in its connect-src and script-src. */
export function withMeasurementHosts(policy, extraHosts = []) {
  const parts = String(policy ?? "").split(";").map((part) => part.trim()).filter(Boolean);
  const named = (name) => parts.findIndex((part) => part.split(/\s+/)[0].toLowerCase() === name);
  const fallback = named("default-src");
  for (const [directive, hosts] of [["connect-src", MEASUREMENT_CONNECT_HOSTS], ["script-src", MEASUREMENT_SCRIPT_HOSTS]]) {
    let at = named(directive);
    if (at < 0) {
      if (fallback < 0) continue;
      parts.push(`${directive} ${parts[fallback].split(/\s+/).slice(1).join(" ")}`.trim());
      at = parts.length - 1;
    }
    const [name, ...sources] = parts[at].split(/\s+/);
    const kept = sources.filter((source) => source.toLowerCase() !== "'none'");
    const have = new Set(kept.map((source) => source.toLowerCase()));
    const added = [...hosts, ...extraHosts.filter((host) => /^https:\/\/[a-z0-9*.-]+$/i.test(String(host)))].filter((host) => !have.has(host.toLowerCase()) && have.add(host.toLowerCase()));
    if (!added.length && kept.length === sources.length) continue;
    parts[at] = [name, ...(kept.length || added.length ? [...kept, ...added] : ["'none'"])].join(" ");
  }
  return parts.join("; ");
}

function loadCspManifest(env, requestUrl) {
  let cached = cspManifestCache.get(env.ASSETS);
  if (!cached) {
    cached = env.ASSETS.fetch(new URL("/__shipsite/csp.json", requestUrl))
      .then(async (response) => {
        if (!response.ok) throw new Error(`status_${response.status}`);
        const manifest = await response.json();
        if (!manifest || typeof manifest !== "object" || typeof manifest.routes !== "object" || manifest.routes === null) {
          throw new Error("malformed_manifest");
        }
        return manifest;
      })
      .catch((error) => {
        console.warn(`csp-manifest-unavailable: withholding script-src (fail-open): ${error?.message ?? error}`);
        return null;
      });
    cspManifestCache.set(env.ASSETS, cached);
  }
  return cached;
}

// Request pathname -> manifest route key. Must stay behavior-identical to
// routeKeyForDistPath in scripts/generate-csp-manifest.mjs.
export function cspRouteKey(pathname) {
  let path = pathname;
  if (path.endsWith("/index.html")) path = path.slice(0, -"/index.html".length);
  else if (path.endsWith(".html")) path = path.slice(0, -".html".length);
  while (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
  return path === "" ? "/" : path;
}

// huggingface.co answers a model download whose Referer is a *.workers.dev
// page with a 404 and no CORS header, while the same request with no Referer,
// or with a custom-domain or pages.dev Referer, gets its CDN redirect and
// Access-Control-Allow-Origin (measured 2026-11-17). Under
// strict-origin-when-cross-origin every preview's on-device model failed to
// load and the tool fell back silently (Mashup Creator HTDemucs). A page on
// workers.dev (previews, dev Workers, a site with no domain yet) therefore
// sends no Referer off its own origin; a site on its own domain keeps the
// default policy, so ad networks, partners' referral reports and API keys
// restricted by referrer still see where the visitor came from. Must stay
// behavior-identical to referrerPolicyFor in worker.backend.mjs.
export function referrerPolicyFor(requestUrl) {
  let host = "";
  try { host = new URL(requestUrl).hostname.toLowerCase(); } catch { /* unparsable: strictest */ return "same-origin"; }
  return host === "workers.dev" || host.endsWith(".workers.dev") ? "same-origin" : "strict-origin-when-cross-origin";
}

// Search hygiene the asset layer leaves out (claude-seo audit of Beat Maker,
// 2026-11-18). Must stay behavior-identical to the same functions in
// worker.backend.mjs.
// - A visitor or crawler on plain http is sent to https once, permanently.
//   HSTS only works after a first https visit, and http answered 200, so
//   every page also existed at a second, insecure URL. Local hosts
//   (wrangler dev, the local stack) keep http.
export function httpsRedirectFor(requestUrl) {
  let url;
  try { url = new URL(requestUrl); } catch { return null; }
  if (url.protocol !== "http:") return null;
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || /^[\d.]+$/.test(host) || host.startsWith("[")) return null;
  url.protocol = "https:";
  return url.toString();
}

// - A page or crawler request is moved with 301. Any other method (a
//   webhook or form POST sent to http) gets 308, because a 301 lets the
//   client resend it as a GET without its body.
export function httpsRedirectStatus(method) {
  return method === "GET" || method === "HEAD" ? 301 : 308;
}

// - The asset layer's trailing-slash redirect (/pricing -> /pricing/) is a
//   307, which says "temporary"; the slash URL is the canonical one for
//   good, so the redirect says so (308 keeps the method like 307 does).
export function permanentRedirectStatus(status) {
  return status === 307 ? 308 : status;
}

// - Next's hashed build output (/_next/static/), and the platform files
//   emit-static-assets.mjs names by their hash (/__shipsite/static/), never
//   change under their name, yet they were served max-age=0, so every page
//   view re-checked every script and stylesheet. Hashed files are cached for
//   a year, on a 304 too, since a revalidation answer replaces the cached
//   headers.
export function cacheControlFor(pathname, status) {
  return (status === 200 || status === 304) && (pathname.startsWith("/_next/static/") || pathname.startsWith("/__shipsite/static/")) ? "public, max-age=31536000, immutable" : null;
}

export function publicHostRedirect(request, env) {
  if (env.SHIPSITE_ENVIRONMENT !== "production" || !["GET", "HEAD"].includes(request.method)) return null;
  const url = new URL(request.url);
  let site;
  try { site = new URL(env.NEXT_PUBLIC_SITE_URL); } catch { return null; }
  if (site.protocol !== "https:" || site.port || site.pathname !== "/" || url.port || url.protocol !== "https:" ||
      !site.hostname.includes(".") || /(?:^|\.)(?:workers\.dev|pages\.dev|localhost)$/.test(site.hostname)) return null;
  const twin = site.hostname.startsWith("www.") ? site.hostname.slice(4) : "www." + site.hostname;
  if (url.hostname !== twin || !/^\/(?:[a-z0-9-]+\/)*[a-z0-9-]*$|^\/(?:robots\.txt|sitemap\.xml)$/i.test(url.pathname) ||
      /\/(?:api|auth|oauth|callback|login|logout|sign-?in|sign-?up|account|billing|checkout|pay|payment|webhook|admin)(?:\/|$)/i.test(url.pathname) ||
      /(?:^|[?&])(?:code|token|state|session_id)=/i.test(url.search)) return null;
  url.hostname = site.hostname;
  return url.href;
}

// Keep only public content-addressed styles at the edge. Never substitute a
// different version for a replay, or cache the HTML of a missing asset.
async function retainedStyle(request, response, env, ctx) {
  const url = new URL(request.url);
  if (env.SHIPSITE_ENVIRONMENT !== "production" || request.method !== "GET" || url.search ||
      request.headers.has("Authorization") || request.headers.has("Range") ||
      !/^\/(?:_next\/static\/(?:chunks|css)|__shipsite\/static)\/(?:recipe\.)?[a-z0-9_-]{8,}\.css$/i.test(url.pathname)) return response;
  try {
    const cache = globalThis.caches?.default;
    if (!cache) return response;
    if (response.status === 404) {
      const old = await cache.match(url.href);
      if (old?.status === 200 && old.headers.get("X-Shipsite-Style") === "1" && /^text\/css\b/i.test(old.headers.get("Content-Type"))) return old;
    }
    if (ctx?.waitUntil && response.status === 200 && /^text\/css\b/i.test(response.headers.get("Content-Type")) &&
        !response.headers.has("Set-Cookie") && !/private|no-store/i.test(response.headers.get("Cache-Control"))) {
      const copy = new Response(response.clone().body, { headers: {
        "Content-Type": "text/css; charset=utf-8", "Cache-Control": "public, max-age=2592000, immutable", "X-Shipsite-Style": "1",
      } });
      ctx.waitUntil(cache.put(url.href, copy).catch(() => {}));
    }
  } catch { /* Cache availability never blocks asset delivery. */ }
  return response;
}

function contactJson(obj, status = 200, headers = {}) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });
}

const contactBuckets = new Map();

function checkContactRate(request) {
  const visit = request.headers.get("x-shipsite-qa-visit");
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  const key = visit ? `v:${visit}` : `ip:${ip}`;
  const now = Date.now();
  const windowMs = 60_000;
  const limit = 6;
  const list = (contactBuckets.get(key) || []).filter((t) => now - t < windowMs);
  if (list.length >= limit) {
    contactBuckets.set(key, list);
    return false;
  }
  list.push(now);
  contactBuckets.set(key, list);
  if (contactBuckets.size > 5000) contactBuckets.clear();
  return true;
}

async function handleContactPost(request, env) {
  if (!env.DB) return contactJson({ ok: false, error: "storage_unavailable" }, 503);
  const raw = await request.text();
  if (raw.length > 32768) return contactJson({ ok: false, error: "payload_too_large" }, 413);
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return contactJson({ ok: false, error: "invalid_json" }, 400);
  }
  if (!body || typeof body !== "object") return contactJson({ ok: false, error: "invalid_body" }, 400);
  const name = String(body.name ?? "").trim().slice(0, 120);
  const email = String(body.email ?? "").trim().slice(0, 254);
  const message = String(body.message ?? "").trim().slice(0, 5000);
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return contactJson({ ok: false, error: "invalid_email" }, 400);
  }
  if (!message) return contactJson({ ok: false, error: "message_required" }, 400);
  if (!checkContactRate(request)) {
    return contactJson({ ok: false, error: "rate_limited" }, 429);
  }
  let pagePath = String(body.path ?? "/contact/").trim();
  if (!pagePath.startsWith("/") || pagePath.length > 200) pagePath = "/contact/";
  const idBytes = new Uint8Array(8);
  crypto.getRandomValues(idBytes);
  const hex = Array.from(idBytes, (b) => b.toString(16).padStart(2, "0")).join("");
  const id = `msg_${hex}`;
  const createdAt = new Date().toISOString();
  const payload = JSON.stringify({ name, email, message });
  try {
    await env.DB.prepare(
      "INSERT INTO shipsite_contact_messages (id, path, payload, created_at) VALUES (?, ?, ?, ?)",
    ).bind(id, pagePath, payload, createdAt).run();
  } catch {
    return contactJson({ ok: false, error: "storage_failed" }, 500);
  }
  return contactJson({ ok: true, id });
}

async function handleEventsPost(request, env) {
  try {
    const raw = await request.text();
    if (!raw || raw.length > 65536) return new Response(null, { status: 204 });
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed?.events) ? parsed.events : [parsed];
    if (env.DB) {
      const now = new Date().toISOString();
      for (const item of list.slice(0, 50)) {
        if (!item || typeof item.name !== "string" || !item.name) continue;
        const bytes = new Uint8Array(8);
        crypto.getRandomValues(bytes);
        const id = `evt_${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
        const path = typeof item.path === "string" ? item.path.slice(0, 200) : null;
        const sid = typeof item.sid === "string" && item.sid ? item.sid.slice(0, 64) : null;
        const props = JSON.stringify(item.props && typeof item.props === "object" ? item.props : {});
        await env.DB.prepare(
          "INSERT INTO shipsite_events (id, name, path, props, sid, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        ).bind(id, item.name.slice(0, 80), path, props, sid, now).run();
      }
    }
  } catch {
    // Analytics never blocks a visitor or fails a page.
  }
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}

// ---- Platform sign-in fallbacks (serve when handleShipsiteAuth returns null)

function apiJson(obj, status = 200, extraHeaders = {}) {
  const headers = new Headers({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extraHeaders });
  for (const [key, values] of Object.entries(extraHeaders)) {
    if (Array.isArray(values)) { headers.delete(key); for (const value of values) headers.append(key, value); }
  }
  return new Response(JSON.stringify(obj), { status, headers });
}

function isBrowserNav(request) {
  const mode = (request.headers.get("sec-fetch-mode") || "").toLowerCase();
  if (mode === "navigate" || mode === "document") return true;
  const accept = request.headers.get("accept") || "";
  return accept.includes("text/html") && !accept.includes("application/json");
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function readCookieValue(request, name) {
  const raw = request.headers.get("cookie") || "";
  for (const piece of raw.split(";")) {
    const eq = piece.indexOf("=");
    if (eq < 0) continue;
    if (piece.slice(0, eq).trim() !== name) continue;
    let value = piece.slice(eq + 1).trim();
    try { value = decodeURIComponent(value); } catch { /* raw */ }
    return value;
  }
  return null;
}

// Same schema the platform auth module writes, so existing sessions stay valid.
async function ensureAuthTable(env) {
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS shipsite_sessions (
      id TEXT PRIMARY KEY,
      token_hash TEXT NOT NULL,
      user_sub TEXT NOT NULL,
      user_email TEXT,
      expires_at TEXT NOT NULL
    )`).run();
}

async function handleAuthMe(request, env) {
  const token = readCookieValue(request, "shipsite_session");
  if (!token || !env.DB) return apiJson({ signedIn: false }, 401);
  try {
    await ensureAuthTable(env);
    const hash = await sha256Hex(token);
    const row = await env.DB.prepare("SELECT user_email, expires_at FROM shipsite_sessions WHERE token_hash=?").bind(hash).first();
    if (!row || !row.expires_at || new Date(row.expires_at).getTime() <= Date.now()) {
      return apiJson({ signedIn: false }, 401);
    }
    const email = String(row.user_email || "");
    const name = email ? email.split("@")[0].replace(/[._-]+/g, " ") : "";
    return apiJson({ signedIn: true, user: { email, name, picture: null }, plan: "free", subscription: false });
  } catch {
    return apiJson({ signedIn: false }, 401);
  }
}

async function handleAuthLogout(request, env) {
  const token = readCookieValue(request, "shipsite_session");
  if (token && env.DB) {
    try {
      await ensureAuthTable(env);
      const hash = await sha256Hex(token);
      await env.DB.prepare("DELETE FROM shipsite_sessions WHERE token_hash=?").bind(hash).run();
    } catch { /* cookie clearing below still applies */ }
  }
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  const clearHeaders = {
    "Set-Cookie": [
      `shipsite_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`,
      `shipsite_session_hint=; Path=/; SameSite=Lax; Max-Age=0${secure}`,
    ],
    "Cache-Control": "no-store",
  };
  if (isBrowserNav(request)) {
    return new Response(null, { status: 303, headers: { ...clearHeaders, Location: "/" } });
  }
  return apiJson({ ok: true }, 200, clearHeaders);
}

// No Google client is configured for this site: never a dead link, and a
// failed broker callback must not create a session.
function signinUnavailable(request) {
  if (isBrowserNav(request)) {
    return new Response(null, { status: 303, headers: { "Cache-Control": "no-store", Location: "/?signin=unavailable" } });
  }
  return apiJson({ available: false, error: "signin_unavailable" }, 409);
}

// ---- Stripe fulfillment shared by /api/pay/webhook and the signed relay

async function ensurePayTables(env) {
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS shipsite_relay_events (
      event_id TEXT PRIMARY KEY,
      event_type TEXT NOT NULL,
      processed_at_ms INTEGER NOT NULL
    )`).run();
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS shipsite_pay_orders (
      order_id TEXT NOT NULL,
      stripe_session_id TEXT NOT NULL UNIQUE,
      stripe_event_id TEXT,
      payment_intent TEXT,
      tier_id TEXT,
      buyer_email TEXT,
      amount INTEGER,
      currency TEXT,
      livemode INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL,
      refund_ids TEXT NOT NULL DEFAULT '[]',
      created_at_ms INTEGER NOT NULL,
      updated_at_ms INTEGER NOT NULL
    )`).run();
}

const CHECKOUT_PAID_TYPES = new Set(["checkout.session.completed", "checkout.session.async_payment_succeeded"]);

// event is ALREADY VERIFIED: no signature or relay-secret check happens here.
// Dedupes by Stripe event id (shared with the relay) and by business effect
// (unique checkout session). Returns {received:true} only after DB writes
// commit; throws so the caller answers 5xx and the provider retries.
export async function fulfillStripeEvent(event, env) {
  if (!env.DB || !event || typeof event !== "object") return false;
  const type = String(event.type || "");
  const object = event.data?.object;
  if (!object || typeof object !== "object") return { received: true };

  const projectId = env.SHIPSITE_PROJECT_ID || "";
  const tagged = object.metadata?.shipsite_project_id;
  if (tagged != null && tagged !== "" && String(tagged) !== projectId) {
    // Another project's event: acknowledge, no side effects.
    return { received: true, ignored: true };
  }

  await ensurePayTables(env);

  // Event-id dedupe across webhook and relay paths.
  const eventInsert = await env.DB.prepare("INSERT OR IGNORE INTO shipsite_relay_events (event_id, event_type, processed_at_ms) VALUES (?,?,?)")
    .bind(String(event.id || ""), type.slice(0, 120), Date.now()).run();
  if (!eventInsert.meta || (eventInsert.meta.changes | 0) === 0) {
    return { received: true, duplicate: true };
  }

  if (CHECKOUT_PAID_TYPES.has(type)) {
    if (object.payment_status !== "paid") {
      // An unpaid session stays pending: no grant until the provider confirms.
      return { received: true, pending: true };
    }
    const metadata = object.metadata || {};
    const sessionId = String(object.id || "");
    const orderId = metadata.order_id || sessionId;
    const inserted = await env.DB.prepare(`INSERT OR IGNORE INTO shipsite_pay_orders
        (order_id, stripe_session_id, stripe_event_id, payment_intent, tier_id, buyer_email, amount, currency, livemode, status, refund_ids, created_at_ms, updated_at_ms)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .bind(String(orderId).slice(0, 200), sessionId, String(event.id || ""), object.payment_intent || null,
        metadata.shipsite_tier_id || null,
        object.customer_details?.email || object.customer_email || null,
        typeof object.amount_total === "number" ? object.amount_total : null,
        object.currency || null, event.livemode === true ? 1 : 0, "paid", "[]", Date.now(), Date.now()).run();
    if (!inserted.meta || (inserted.meta.changes | 0) === 0) {
      // Business-effect dedupe: this checkout session already granted.
      return { received: true, duplicate: true };
    }
    return { received: true };
  }

  if (type === "charge.refunded" || type === "refund.created" || type === "refund.updated") {
    const refundId = object.refunds?.data?.find?.((r) => r.id)?.id || object.refund?.id || object.id || null;
    const refundIds = refundId ? [String(refundId)] : [];
    const matchers = [object.checkout_session, object.payment_intent, object.charge].filter((v) => typeof v === "string" && v);
    for (const value of matchers) {
      const rows = await env.DB.prepare("SELECT order_id, refund_ids FROM shipsite_pay_orders WHERE stripe_session_id=? OR payment_intent=?")
        .bind(value, value).all();
      for (const row of rows.results || []) {
        const seen = JSON.parse(row.refund_ids || "[]");
        const fresh = refundIds.filter((id) => !seen.includes(id));
        if (!fresh.length) continue;
        const next = JSON.stringify([...seen, ...fresh]).slice(0, 4000);
        await env.DB.prepare("UPDATE shipsite_pay_orders SET status='refunded', refund_ids=?, updated_at_ms=? WHERE order_id=?")
          .bind(next, Date.now(), row.order_id).run();
      }
    }
    return { received: true };
  }

  // Unrelated notification: acknowledged without side effects.
  return { received: true };
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function verifyStripeSignature(header, payload, secret) {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(",").map((piece) => {
    const eq = piece.indexOf("=");
    return eq < 0 ? [] : [piece.slice(0, eq).trim(), piece.slice(eq + 1).trim()];
  }));
  const timestamp = parts.t;
  const signatures = (parts.v1 || "").split(" ").filter(Boolean);
  if (!timestamp || !signatures.length) return false;
  const age = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (!Number.isFinite(age) || age > 300) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${payload}`));
  const expected = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return signatures.some((given) => timingSafeEqual(given.toLowerCase(), expected));
}

async function handlePayWebhook(request, env) {
  const secret = env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return apiJson({ received: false, error: "webhook_unconfigured" }, 503);
  const payload = await request.text();
  if (!(await verifyStripeSignature(request.headers.get("stripe-signature"), payload, secret))) {
    return apiJson({ received: false, error: "invalid_signature" }, 400);
  }
  let event;
  try { event = JSON.parse(payload); } catch { return apiJson({ received: false, error: "invalid_json" }, 400); }
  try {
    const outcome = await fulfillStripeEvent(event, env);
    if (outcome === true) return apiJson({ received: true });
    if (outcome && outcome.received === true) return apiJson(outcome);
    return apiJson({ received: false, error: "not_processed" }, 500);
  } catch {
    return apiJson({ received: false, error: "fulfillment_failed" }, 500);
  }
}

export default {
  async fetch(request, env, ctx) {
    const apiUrl = new URL(request.url);
    // Platform mounts first: the bridge owns sign-in and signed relay events
    // when bound; when unbound it answers null and the fallbacks below serve.
    const authResponse = await handleShipsiteAuth(request, env, { projectId: env.SHIPSITE_PROJECT_ID });
    if (authResponse) return authResponse;
    const relayResponse = await handleShipsiteRelay(request, env, { projectId: env.SHIPSITE_PROJECT_ID, fulfill: (event, e) => fulfillStripeEvent(event, e) });
    if (relayResponse) return relayResponse;
    if (apiUrl.pathname === "/api/auth/me") {
      return handleAuthMe(request, env);
    }
    if (apiUrl.pathname === "/api/auth/logout") {
      return handleAuthLogout(request, env);
    }
    if (apiUrl.pathname === "/api/auth/config" || apiUrl.pathname === "/api/auth/google/start" || apiUrl.pathname === "/api/auth/google/callback") {
      return signinUnavailable(request);
    }
    if (apiUrl.pathname === "/api/pay/webhook") {
      return handlePayWebhook(request, env);
    }
    if (apiUrl.pathname === "/api/pay/plan") {
      return apiJson({ salesOpen: false, plans: [] }, 200, { "Cache-Control": "no-store" });
    }
    if (apiUrl.pathname === "/api/_site/contact") {
      if (request.method === "POST") return handleContactPost(request, env);
      if (request.method === "GET" || request.method === "HEAD") {
        return Response.redirect(new URL("/contact/", request.url).toString(), 302);
      }
      return contactJson({ ok: false, error: "method_not_allowed" }, 405);
    }
    if (apiUrl.pathname === "/api/_site/events") {
      if (request.method === "POST") return handleEventsPost(request, env);
      return contactJson({ ok: false, error: "method_not_allowed" }, 405);
    }
    const secureUrl = httpsRedirectFor(request.url);
    if (secureUrl) return new Response(null, { status: httpsRedirectStatus(request.method), headers: { Location: secureUrl, "Cache-Control": "public, max-age=3600" } });
    const canonical = publicHostRedirect(request, env);
    if (canonical) return Response.redirect(canonical, 308);
    const response = await retainedStyle(request, await env.ASSETS.fetch(request), env, ctx);
    const headers = new Headers(response.headers);
    const cacheControl = cacheControlFor(new URL(request.url).pathname, response.status);
    if (cacheControl) headers.set("Cache-Control", cacheControl);
    // The assets layer answers a miss (404) with no Content-Type header at
    // all. Paired with the nosniff header this worker always sets, firefox
    // reports any such script/style miss as `blocked due to MIME type ("")
    // mismatch` — which reads like a serving bug and buried a propagation
    // 404 behind a MIME mystery (run_2873ca24-9c0-infra, 2026-08-12). A body
    // without a declared type is served as plain text, so the block message
    // names an honest type and the 404 stays diagnosable as a 404.
    if (!headers.has("Content-Type")) headers.set("Content-Type", "text/plain; charset=utf-8");
    const preview = env.SHIPSITE_ENVIRONMENT === "preview";
    headers.set("Content-Security-Policy", `base-uri 'self'; object-src 'none'; frame-src 'self' https://www.youtube-nocookie.com; frame-ancestors ${preview ? "https://shipsite.ai https://www.shipsite.ai" : "'none'"}; form-action 'self' https://accounts.google.com https://connect.stripe.com`);
    headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
    headers.set("X-Content-Type-Options", "nosniff");
    if (!preview) headers.set("X-Frame-Options", "DENY");
    else headers.delete("X-Frame-Options");
    headers.set("Referrer-Policy", referrerPolicyFor(request.url));
    headers.set("Permissions-Policy", "camera=(), microphone=(self), geolocation=()");
    if (env.CF_VERSION_METADATA?.id) headers.set("X-Shipsite-Worker-Version", env.CF_VERSION_METADATA.id);
    const enforceScriptSrc = String(env.CSP_SCRIPT_SRC ?? "").toLowerCase() === "enforce";
    if (enforceScriptSrc && (headers.get("Content-Type") ?? "").toLowerCase().includes("text/html")) {
      const manifest = await loadCspManifest(env, request.url);
      // Unknown paths serve the exported 404 page, so its hashes are the
      // right ones for every 404 response regardless of the requested path.
      const routeKey = response.status === 404 ? "/404" : cspRouteKey(new URL(request.url).pathname);
      const hashes = manifest?.routes?.[routeKey];
      if (Array.isArray(hashes)) {
        const hosts = Array.isArray(manifest.hosts) ? manifest.hosts : [];
        const scriptSrc = ["script-src 'self' 'wasm-unsafe-eval' blob:", ...hosts, ...hashes.map((hash) => `'${hash}'`)].join(" ");
        headers.set("Content-Security-Policy", `${headers.get("Content-Security-Policy")}; ${scriptSrc}; worker-src 'self' blob:`);
      } else if (manifest) {
        console.warn(`csp-route-unmapped:${routeKey} — withholding script-src (fail-open)`);
      }
    }
    const policy = headers.get("Content-Security-Policy") ?? "";
    if (/(^|;)\s*(connect-src|script-src|default-src)\s/i.test(policy) && (headers.get("Content-Type") ?? "").toLowerCase().includes("text/html")) {
      const manifest = await loadCspManifest(env, request.url);
      headers.set("Content-Security-Policy", withMeasurementHosts(policy, Array.isArray(manifest?.hosts) ? manifest.hosts : []));
    }
    const status = permanentRedirectStatus(response.status);
    return new Response(response.body, { status, statusText: status === response.status ? response.statusText : "Permanent Redirect", headers });
  },
};
