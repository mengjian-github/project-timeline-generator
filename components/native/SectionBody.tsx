import type { ReactNode } from "react";
import { inline } from "@/components/Layout";

export type ContentSection = {
  id?: string;
  title?: string;
  body?: string;
  items?: Array<string | { title?: string; body?: string; label?: string; text?: string }>;
  steps?: Array<string | { title?: string; body?: string; text?: string }>;
  table?: {
    head?: string[];
    columns?: string[];
    rows?: (string[] | { cells?: string[] })[];
    caption?: string;
  };
  faq?: Array<{ question: string; answer: string }>;
  note?: string;
  [key: string]: unknown;
};

/** Paragraph blocks from an approved copy string ("\n\n" separates paragraphs). */
export function prose(text: string | undefined): ReactNode {
  if (!text) return null;
  return String(text)
    .split(/\n{2,}/)
    .filter((p) => p.trim())
    .map((p, i) => <p key={i}>{inline(p)}</p>);
}

export function itemText(item: string | { title?: string; body?: string; label?: string; text?: string }): ReactNode {
  if (typeof item === "string") return inline(item);
  const head = item.title ?? item.label ?? "";
  const body = item.body ?? item.text ?? "";
  if (head && body) {
    return (
      <>
        <strong>{inline(head)}</strong> {inline(body)}
      </>
    );
  }
  return inline(head || body);
}

export function SectionExtra({ section }: { section: ContentSection }) {
  const table = section.table;
  const head = table?.head ?? table?.columns;
  return (
    <>
      {prose(section.body)}
      {Array.isArray(section.items) && section.items.length ? (
        <ul>
          {section.items.map((item, i) => (
            <li key={i}>{itemText(item)}</li>
          ))}
        </ul>
      ) : null}
      {Array.isArray(section.steps) && section.steps.length ? (
        <ol>
          {section.steps.map((step, i) => (
            <li key={i}>{itemText(step)}</li>
          ))}
        </ol>
      ) : null}
      {table && Array.isArray(table.rows) && table.rows.length ? (
        <div className="ss-scroll">
          <table>
            {head ? (
              <thead>
                <tr>
                  {head.map((h, i) => (
                    <th key={i} scope="col">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
            ) : null}
            <tbody>
              {table.rows.map((row, i) => {
                const cells = Array.isArray(row)
                  ? row
                  : Array.isArray((row as { cells?: string[] })?.cells)
                    ? ((row as { cells?: string[] }).cells as string[])
                    : [];
                return (
                  <tr key={i}>
                    {cells.map((cell, j) => (
                      <td key={j}>{inline(cell)}</td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}
      {section.note ? <p className="pt-note">{inline(section.note)}</p> : null}
    </>
  );
}
