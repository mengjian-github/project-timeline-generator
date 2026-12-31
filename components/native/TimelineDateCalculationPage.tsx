import { inline } from "@/components/Layout";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { DateCountTool } from "./DateCountTool";
import type { NativeRouteProps } from "./registry";

type ContentTable = { columns: string[]; rows: string[][] };

export default function TimelineDateCalculationPage({ content, config }: NativeRouteProps) {
  const sections = content.sections ?? [];
  const ctas = content.ctas ?? [];
  const faq = content.faq ?? [];
  const hint =
    (content as unknown as { hint?: string }).hint ??
    "Pick any two dates below: both endpoints count, so the result is the inclusive calendar day count.";

  return (
    <>
      <SiteHeader config={config} path="/new-page/" />
      <main id="main" className="pt-doc-main">
        <header className="pt-doc-hero">
          <div className="pt-doc-hero-inner">
            <h1 className="pt-doc-h1 text-display">{content.h1}</h1>
            <p className="pt-doc-hint">{hint}</p>
          </div>
        </header>

        <div className="pt-doc-layout">
          <div className="pt-doc-body">
            <div className="pt-datecount-wrap">
              <DateCountTool />
            </div>

            {content.heroText ? (
              <p className="pt-datecount-lead">{inline(content.heroText)}</p>
            ) : null}

            {ctas.length > 0 ? (
              <div className="pt-doc-ctas pt-datecount-ctas">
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
            ) : null}

            <nav className="pt-doc-toc pt-doc-toc-inline" aria-label="Guide sections">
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

            {sections.map((s) => {
              const table = (s as unknown as { table?: ContentTable }).table;
              return (
                <section key={s.id} id={s.id} className="pt-policy-block" aria-labelledby={`h-${s.id}`}>
                  <h2 id={`h-${s.id}`} className="text-title">
                    {s.title}
                  </h2>
                  <div className="pt-prose">
                    {s.body ? <p>{inline(s.body)}</p> : null}
                    {table?.columns?.length ? (
                      <div className="ss-scroll">
                        <table>
                          <thead>
                            <tr>
                              {table.columns.map((col) => (
                                <th key={col} scope="col">
                                  {col}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {table.rows.map((row, i) => (
                              <tr key={i}>
                                {row.map((cell, j) => (
                                  <td key={j}>{inline(cell)}</td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : null}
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
              );
            })}

            {faq.length > 0 ? (
              <section id="faq" className="pt-policy-block" aria-labelledby="h-faq">
                <h2 id="h-faq" className="text-title">
                  Frequently asked questions
                </h2>
                <div className="pt-prose">
                  {faq.map((item) => (
                    <div key={item.question}>
                      <h3>{item.question}</h3>
                      <p>{inline(item.answer)}</p>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            <div className="pt-end-cta">
              <a className="pt-primary pt-cta-link" href="/#gantt-tool">
                Open the timeline tool
              </a>
            </div>
          </div>
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
