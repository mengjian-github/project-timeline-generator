import { inline } from "@/components/Layout";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import type { NativeRouteProps } from "./registry";

const breakPattern = /\r?\n(?:[ \t]*\r?\n)+/;

function paragraphs(text: string) {
  return text
    .split(breakPattern)
    .filter((part) => part.trim())
    .map((part, index) => <p key={index}>{inline(part)}</p>);
}

export default function ProjectRoadmapExamplePage({ content, config, route }: NativeRouteProps) {
  const sections = content.sections ?? [];
  const ctas = content.ctas ?? [];
  const faq = content.faq ?? [];

  return (
    <>
      <SiteHeader config={config} path={route.path} />
      <main id="main" className="pt-doc-main">
        <header className="pt-doc-hero">
          <div className="pt-doc-hero-inner">
            <h1 className="pt-doc-h1">{content.h1}</h1>
            <div className="pt-doc-ctas">
              {ctas.map((cta) => (
                <a
                  key={cta.href + cta.label}
                  className={cta.primary !== false ? "pt-primary pt-cta-link" : "pt-cta-link"}
                  href={cta.href}
                >
                  {cta.label}
                </a>
              ))}
            </div>
          </div>
        </header>

        <div className="pt-doc-layout">
          <nav className="pt-doc-toc" aria-label="Guide sections">
            <p className="pt-toc-heading">On this page</p>
            <ol>
              {sections.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`}>{s.title}</a>
                </li>
              ))}
              {faq.length > 0 ? (
                <li>
                  <a href="#faq">Frequently asked questions</a>
                </li>
              ) : null}
            </ol>
          </nav>

          <div className="pt-doc-body">
            {content.heroText ? (
              <div className="pt-prose">{paragraphs(content.heroText)}</div>
            ) : null}

            {sections.map((s) => (
              <section key={s.id} id={s.id} className="pt-policy-block" aria-labelledby={`h-${s.id}`}>
                <h2 id={`h-${s.id}`}>{s.title}</h2>
                <div className="pt-prose">
                  {s.body ? paragraphs(s.body) : null}
                  {s.items?.length ? (
                    <ul>
                      {s.items.map((item) => (
                        <li key={item.title}>
                          <strong>{item.title}:</strong> {inline(item.body)}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {s.steps?.length ? (
                    <ol>
                      {s.steps.map((step) => (
                        <li key={step.title}>
                          <strong>{step.title}:</strong> {inline(step.body)}
                        </li>
                      ))}
                    </ol>
                  ) : null}
                </div>
              </section>
            ))}

            {faq.length > 0 ? (
              <section id="faq" className="pt-policy-block" aria-labelledby="h-faq">
                <h2 id="h-faq">Frequently asked questions</h2>
                <div className="pt-prose">
                  {faq.map((item) => (
                    <div key={item.question}>
                      <h3>{item.question}</h3>
                      {paragraphs(item.answer)}
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            <div className="pt-prose">
              <p>
                Ready to draw your plan? <a href="/">Generate your own timeline in the free timeline tool</a> —
                or study the related{" "}
                <a href="/examples/product-launch-timeline/">product launch timeline example and guide</a>.
              </p>
            </div>
          </div>
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
