import contentDefault from "@/content/privacy.json";
import { inline } from "@/components/Layout";
import { siteConfig as configDefault } from "@/lib/site-config";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { SectionExtra } from "@/components/native/SectionBody";

export default function PrivacyPage(props: {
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
      <SiteHeader config={config} path="/privacy/" />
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

        <div className="pt-doc-layout">
          <nav className="pt-doc-toc" aria-label="Privacy policy sections">
            <p className="pt-toc-heading">On this page</p>
            <ol>
              {sections.map((s, i) => (
                <li key={s.id}>
                  <a href={`#${s.id}`}><span className="pt-toc-num">{i + 1}.</span> {s.title}</a>
                </li>
              ))}
            </ol>
          </nav>
          <div className="pt-doc-body">
            {sections.map((s, i) => (
              <section
                key={s.id}
                id={s.id}
                className={`pt-policy-block${s.id === "your-files" ? " pt-policy-highlight" : ""}`}
                aria-labelledby={`p-${s.id}`}
              >
                <div className="pt-policy-heading">
                  <span className="pt-policy-num" aria-hidden="true">{i + 1}</span>
                  <h2 id={`p-${s.id}`}>{s.title}</h2>
                </div>
                {s.id === "your-files" ? (
                  <div className="pt-local-diagram" role="img" aria-label="Files are processed inside your browser and are not sent to a server">
                    <svg viewBox="0 0 560 86" width="100%" height="86" aria-hidden="true">
                      <rect x="2" y="8" width="300" height="70" rx="8" fill="#e3edfb" stroke="#143b66" strokeWidth="2" />
                      <text x="20" y="36" fill="#10243e" fontSize="15" fontWeight="700" fontFamily="Arial, sans-serif">Your browser tab</text>
                      <text x="20" y="60" fill="#29466e" fontSize="13" fontFamily="Arial, sans-serif">Tasks, dates and exports stay here</text>
                      <path d="M 324 43 L 392 43" stroke="#b42318" strokeWidth="2" strokeDasharray="4 4" />
                      <path d="M 348 31 L 368 55 M 368 31 L 348 55" stroke="#b42318" strokeWidth="3" />
                      <rect x="404" y="8" width="154" height="70" rx="8" fill="#e8edf5" />
                      <text x="420" y="36" fill="#435873" fontSize="14" fontWeight="700" fontFamily="Arial, sans-serif">Site server</text>
                      <text x="420" y="60" fill="#435873" fontSize="13" fontFamily="Arial, sans-serif">No task files</text>
                    </svg>
                  </div>
                ) : null}
                <div className="pt-prose">
                  <SectionExtra section={s as never} />
                </div>
              </section>
            ))}
          </div>
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
