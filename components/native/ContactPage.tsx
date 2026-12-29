import contentDefault from "@/content/contact.json";
import { inline } from "@/components/Layout";
import { siteConfig as configDefault } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { SectionExtra } from "@/components/native/SectionBody";
import { ContactForm } from "@/components/native/ContactForm";

export default function ContactPage(props: {
  content?: unknown;
  config?: unknown;
}) {
  const { content = contentDefault, config = configDefault } = props as {
    content?: typeof contentDefault;
    config?: typeof configDefault;
  };

  const sections = content.sections ?? [];
  return (
    <>
      <SiteHeader config={config} path="/contact/" />
      <main id="main" className="pt-contact-main">
        <div className="pt-contact-layout">
          <div className="pt-contact-info">
            <h1 className="pt-doc-h1">{content.h1}</h1>
            <p className="pt-doc-lead">{inline(content.heroText)}</p>
            <div className="pt-contact-sections">
              {sections.map((s, i) => (
                <section key={s.id} id={s.id} className={`pt-contact-block${i === 0 ? " pt-contact-first" : ""}`} aria-labelledby={`c-${s.id}`}>
                  <h2 id={`c-${s.id}`}>{s.title}</h2>
                  <div className="pt-prose">
                    <SectionExtra section={s as never} />
                  </div>
                </section>
              ))}
            </div>
            <p className="pt-contact-back">
              Want to test a schedule right now? <a href="/">Open the Project Timeline Generator</a>.
            </p>
          </div>
          <div className="pt-contact-panel">
            <h2 className="pt-contact-form-title">Write to the Project Timeline Generator team</h2>
            <p className="pt-contact-form-sub">Stored securely by this site. We use your email only to reply.</p>
            <ContactForm strings={uiStringsFor("en")} />
          </div>
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
