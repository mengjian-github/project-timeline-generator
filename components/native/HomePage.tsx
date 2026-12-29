import content from "@/content/home.json";
import { siteConfig as configDefault } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { SectionExtra } from "@/components/native/SectionBody";
import { inline } from "@/components/Layout";
import { GanttEditor } from "@/components/native/GanttEditor";

const GUIDE_SECTIONS = new Set([
  "worked-example",
  "plan-the-work",
  "launch-sample",
  "choosing-a-scale",
  "date-and-dependency-rules",
  "before-you-present",
  "troubleshooting",
  "cycle-example",
]);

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
  const depthSections = sections.filter((s) => GUIDE_SECTIONS.has((s as { id: string }).id));
  const openSections = sections.filter((s) => !GUIDE_SECTIONS.has((s as { id: string }).id));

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

        {openSections.map((section, idx) => {
          const tone = idx % 2 === 1 ? " pt-section-alt" : "";
          const s = section as Record<string, unknown> & { id: string; title: string };
          return (
            <section key={s.id} id={s.id} className={`pt-section${tone}`} aria-labelledby={`h-${s.id}`}>
              <div className="pt-section-inner">
                <div className="pt-section-head">
                  <h2 id={`h-${s.id}`}>{s.title}</h2>
                </div>
                <div className="pt-section-body">
                  <SectionExtra section={section as never} />
                </div>
              </div>
            </section>
          );
        })}
        {depthSections.length ? (
          <details className="pt-section pt-guide-details" id="full-guide">
            <summary>
              <span className="pt-section-inner">
                The full guide: a worked example, planning habits, scale choices, date rules and fixes
              </span>
            </summary>
            <div className="pt-guide-details-body">
              {depthSections.map((section, idx) => {
                const tone = idx % 2 === 1 ? " pt-section-alt" : "";
                const s = section as Record<string, unknown> & { id: string; title: string };
                return (
                  <section key={s.id} id={s.id} className={`pt-section${tone}`} aria-labelledby={`h-${s.id}`}>
                    <div className="pt-section-inner">
                      <div className="pt-section-head">
                        <h2 id={`h-${s.id}`}>{s.title}</h2>
                      </div>
                      <div className="pt-section-body">
                        <SectionExtra section={section as never} />
                      </div>
                    </div>
                  </section>
                );
              })}
              <div className="pt-section-inner pt-end-cta">
                <a className="pt-cta-link" href="/guide/">Read the full project timeline guide</a>
              </div>
            </div>
          </details>
        ) : null}
        {faq.length ? (
          <section className="pt-section pt-faq-section" id="faq" aria-labelledby="faq-title">
            <div className="pt-section-inner pt-faq-block">
              <div className="pt-section-head">
                <h2 id="faq-title">Questions about timelines and exports</h2>
              </div>
              <div className="pt-faq">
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
      </main>
      <SiteFooter config={cfg} />
    </>
  );
}
