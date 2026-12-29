import content from "@/content/home.json";
import { siteConfig as configDefault } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { SectionExtra } from "@/components/native/SectionBody";
import { inline } from "@/components/Layout";
import { GanttEditor } from "@/components/native/GanttEditor";

export default function HomePage(props: {
  content?: unknown;
  config?: unknown;
}) {
  const c = (props.content ?? content) as typeof content;
  const cfg = (props.config ?? configDefault) as typeof configDefault;
  const strings = uiStringsFor("en");
  const ctas = (c as { ctas?: Array<{ label: string; href: string; primary?: boolean }> }).ctas ?? [];
  const primaryCta = ctas.find((p) => p.primary) ?? ctas[0] ?? { label: "Open the timeline tool", href: "#gantt-tool" };
  const faq = (c as { faq?: Array<{ question: string; answer: string }> }).faq ?? [];
  const sections = c.sections ?? [];

  return (
    <>
      <SiteHeader config={cfg} path="/" />
      <main id="main">
        <section id="gantt-tool" className="pt-hero" aria-labelledby="page-title">
          <div className="pt-hero-inner">
            <h1 id="page-title" className="pt-h1">{c.h1}</h1>
            <GanttEditor strings={strings} lang="en" />
          </div>
        </section>

        <div className="pt-short-answer-wrap">
          <p className="pt-short-answer">{c.heroText}</p>
        </div>

        {(() => {
          const visible = ["how-it-works", "export-and-privacy", "where-it-stops", "free-tier-terms"];
          const shown = sections.filter((s) => visible.includes((s as { id: string }).id));
          const depth = sections.filter((s) => !visible.includes((s as { id: string }).id));
          const render = (list: typeof sections, inDetails: boolean) =>
            list.map((section, idx) => {
              const s = section as Record<string, unknown> & { id: string; title: string };
              const body = (
                <div className="pt-section-body">
                  <SectionExtra section={section as never} />
                </div>
              );
              if (inDetails) {
                return (
                  <details key={s.id} id={s.id} className="pt-faq-item" data-shipsite-sample={s.id === "worked-example" ? "" : undefined}>
                    <summary id={`h-${s.id}`}>{s.title}</summary>
                    {body}
                  </details>
                );
              }
              return (
                <section key={s.id} id={s.id} className={`pt-section${idx % 2 === 1 ? " pt-section-alt" : ""}`} aria-labelledby={`h-${s.id}`} data-shipsite-sample={s.id === "worked-example" ? "" : undefined}>
                  <div className={`pt-section-inner ${s.id === "date-and-dependency-rules" ? "pt-split" : ""}`}>
                    <div className="pt-section-head">
                      <h2 id={`h-${s.id}`}>{s.title}</h2>
                    </div>
                    {body}
                  </div>
                </section>
              );
            });
          return (
            <>
              {render(shown, false)}
              {depth.length ? (
                <section className="pt-section pt-faq-section" id="faq" aria-labelledby="faq-title">
                  <div className="pt-section-inner pt-faq-block">
                    <div className="pt-section-head">
                      <h2 id="faq-title">Questions about timelines and exports</h2>
                    </div>
                    <div className="pt-faq">
                      {depth.map((section) => {
                        const s = section as Record<string, unknown> & { id: string; title: string };
                        return (
                          <details key={s.id} id={s.id} className="pt-faq-item" data-shipsite-sample={s.id === "worked-example" ? "" : undefined}>
                            <summary id={`h-${s.id}`}>{s.title}</summary>
                            <div className="pt-section-body">
                              <SectionExtra section={section as never} />
                            </div>
                          </details>
                        );
                      })}
                      {faq.map((item) => (
                        <details key={item.question} className="pt-faq-item">
                          <summary>{item.question}</summary>
                          <p>{inline(item.answer)}</p>
                        </details>
                      ))}
                    </div>
                  </div>
                  <div className="pt-section-inner pt-end-cta">
                    <a className="pt-primary pt-cta-link" href="#gantt-tool">{primaryCta.label}</a>
                  </div>
                </section>
              ) : null}
            </>
          );
        })()}
      </main>
      <SiteFooter config={cfg} />
    </>
  );
}
