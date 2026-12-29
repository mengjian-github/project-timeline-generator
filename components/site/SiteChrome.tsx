"use client";

import { usePathname } from "next/navigation";
import type { SiteConfig } from "@/lib/site-config";
import { SiteEvents } from "@/components/SiteEvents";

type ChromeProps = {
  config: SiteConfig;
  language?: string;
  path?: string;
  currentPath?: string;
};

function normPath(p: string): string {
  if (!p) return "/";
  return p.endsWith("/") ? p : p + "/";
}

export function SiteHeader({ config, path, currentPath }: ChromeProps) {
  const pathname = usePathname();
  const current = normPath(pathname || currentPath || path || "/");
  const brandName = config.brandName || "Project Timeline Generator";
  const links = (config.nav ?? []).map((item) => (
    <a
      key={item.href}
      href={item.href}
      aria-current={normPath(item.href) === current ? "page" : undefined}
    >
      {item.label}
    </a>
  ));
  return (
    <>
      <a className="ss-skip" href="#main">Skip to content</a>
      <header className="pt-header">
        <div className="pt-header-inner">
          <a className="pt-brand" href="/" aria-label={brandName}>
            {config.brandLogo ? (
              <img src={config.brandLogo} alt="" width={34} height={34} className="pt-brand-logo" />
            ) : null}
            <span className="pt-brand-name">{brandName}</span>
          </a>
          <nav className="pt-nav pt-nav-desktop" aria-label="Main navigation">
            {links}
          </nav>
          <div className="pt-header-end">
            <a className="pt-header-cta" href="/#gantt-tool">Open timeline</a>
            <details className="pt-menu">
              <summary aria-label="Open navigation menu">Menu</summary>
              <nav className="pt-menu-panel" aria-label="Mobile navigation">
                {links}
              </nav>
            </details>
          </div>
        </div>
      </header>
    </>
  );
}

export function SiteFooter({ config }: ChromeProps) {
  const groups = config.footerGroups ?? [];
  const links = config.nav ?? [];
  return (
    <footer className="pt-footer">
      <div className="pt-footer-inner">
        <div className="pt-footer-brand">
          {config.brandLogo ? (
            <img src={config.brandLogo} alt="" width={30} height={30} className="pt-brand-logo" />
          ) : null}
          <p className="pt-footer-name">{config.brandName || "Project Timeline Generator"}</p>
          <p className="pt-footer-note">{config.footerNote}</p>
        </div>
        <div className="pt-footer-groups">
          {groups.map((group) => (
            <div key={group.title} className="pt-foot-col">
              <h2 className="pt-foot-title">{group.title}</h2>
              <ul>
                {group.links.map((link) => (
                  <li key={link.href}>
                    <a href={link.href}>{link.label}</a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div className="pt-footer-bottom">
        <nav className="pt-footer-quick" aria-label="Footer navigation">
          {links.map((l) => (
            <a key={l.href} href={l.href}>{l.label}</a>
          ))}
        </nav>
        <p>
          <a href="https://shipsite.ai" rel="noopener noreferrer" target="_blank">
            Built with ShipSite
          </a>
        </p>
      </div>
      <SiteEvents />
    </footer>
  );
}
