import contentDefault from "@/content/terms.json";
import { inline } from "@/components/Layout";
import { siteConfig as configDefault } from "@/lib/site-config";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { SectionExtra } from "@/components/native/SectionBody";

export default function TermsPage(props: {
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
      <SiteHeader config={config} path="/terms/" />
      <main id="main" className="pt-terms-main">
        <header className="pt-terms-band">
          <div className="pt-terms-inner">
            <h1 className="pt-doc-h1">{content.h1}</h1>
            <p className="pt-doc-lead">{inline(content.heroText)}</p>
            <p className="pt-terms-summary">Free to use · No account · You keep every export</p>
          </div>
        </header>

        <div className="pt-terms-body-wrap">
          <div className="pt-terms-body">
            {sections.map((s, i) => (
              <section key={s.id} id={s.id} className={`pt-terms-clause${s.id === "what-it-does-not-promise" ? " pt-terms-scope" : ""}`}>
                <h2><span className="pt-clause-num">{i + 1}.</span> {s.title}</h2>
                <div className="pt-prose">
                  <SectionExtra section={s as never} />
                </div>
              </section>
            ))}
            <div className="pt-terms-cta">
              {ctas.map((cta) => (
                <a key={cta.href + cta.label} className="pt-primary pt-cta-link" href={cta.href}>{cta.label}</a>
              ))}
            </div>
          </div>
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
