import contentDefault from "@/content/cookies.json";
import { inline } from "@/components/Layout";
import { siteConfig as configDefault } from "@/lib/site-config";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { SectionExtra } from "@/components/native/SectionBody";

export default function CookiesPage(props: {
  content?: unknown;
  config?: unknown;
}) {
  const { content = contentDefault, config = configDefault } = props as {
    content?: typeof contentDefault;
    config?: typeof configDefault;
  };

  const sections = content.sections ?? [];
  const ctas = content.ctas ?? [];
  return (
    <>
      <SiteHeader config={config} path="/cookies/" />
      <main id="main" className="pt-cookies-main">
        <div className="pt-cookies-wrap">
          <header className="pt-cookies-head">
            <h1 className="pt-doc-h1">{content.h1}</h1>
            <p className="pt-doc-lead">{inline(content.heroText)}</p>
          </header>

          <aside className="pt-cookie-facts" aria-label="Cookie summary">
            <div className="pt-cookie-fact">
              <span className="pt-cookie-value">0</span>
              <span className="pt-cookie-label">advertising or tracking cookies set</span>
            </div>
            <div className="pt-cookie-fact">
              <span className="pt-cookie-value">0</span>
              <span className="pt-cookie-label">analytics cookies set for visitors</span>
            </div>
            <div className="pt-cookie-fact">
              <span className="pt-cookie-value">None</span>
              <span className="pt-cookie-label">cookie banner needed to block trackers</span>
            </div>
          </aside>

          <div className="pt-cookies-sections">
            {sections.map((s) => (
              <section key={s.id} id={s.id} className="pt-cookie-section" aria-labelledby={`ck-${s.id}`}>
                <h2 id={`ck-${s.id}`}>{s.title}</h2>
                <div className="pt-prose">
                  <SectionExtra section={s as never} />
                </div>
              </section>
            ))}
          </div>

          <div className="pt-cookies-cta">
            {ctas.map((cta) => (
              <a key={cta.href + cta.label} className="pt-primary pt-cta-link" href={cta.href}>{cta.label}</a>
            ))}
          </div>
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
