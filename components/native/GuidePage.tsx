import contentDefault from "@/content/guide.json";
import { inline } from "@/components/Layout";
import { siteConfig as configDefault } from "@/lib/site-config";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { SectionExtra } from "@/components/native/SectionBody";

export default function GuidePage(props: {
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
      <SiteHeader config={config} path="/guide/" />
      <main id="main" className="pt-doc-main">
        <header className="pt-doc-hero">
          <div className="pt-doc-hero-inner">
            <h1 className="pt-doc-h1">{content.h1}</h1>
            <p className="pt-doc-lead">{inline(content.heroText)}</p>
            <div className="pt-doc-ctas">
              {ctas.map((cta) => (
                <a key={cta.href + cta.label} className="pt-primary pt-cta-link" href={cta.href}>{cta.label}</a>
              ))}
            </div>
          </div>
        </header>

        {sections.map((section, idx) => {
          const tone = idx % 2 === 1 ? " pt-section-alt" : "";
          const s = section as { id: string; title: string };
          return (
            <section key={s.id} id={s.id} className={`pt-section${tone}`} aria-labelledby={`g-${s.id}`}>
              <div className="pt-section-inner">
                <div className="pt-section-head">
                  <h2 id={`g-${s.id}`}>{s.title}</h2>
                </div>
                <div className="pt-section-body">
                  <SectionExtra section={section as never} />
                </div>
              </div>
            </section>
          );
        })}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
