import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage";
import ContactPage from "./ContactPage";
import CookiesPage from "./CookiesPage";
import PrivacyPage from "./PrivacyPage";
import TermsPage from "./TermsPage";
import FinishToStartGuidePage from "./FinishToStartGuidePage";
import ProductLaunchTimelinePage from "./ProductLaunchTimelinePage";
import ProjectRoadmapExamplePage from "./ProjectRoadmapExamplePage";
import TimelineDateCalculationPage from "./TimelineDateCalculationPage";

// AUTO-COMPOSED by the per-route native authoring pass — entries are
// merged per route from each accepted patch; hand edits are overwritten.
// An unregistered route renders the deterministic composition.

export type NativeRouteProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage,
  "/contact/": ContactPage,
  "/cookies/": CookiesPage,
  "/privacy/": PrivacyPage,
  "/terms/": TermsPage,
  "/finish-to-start-dependencies/": FinishToStartGuidePage,
  "/examples/product-launch-timeline/": ProductLaunchTimelinePage,
  "/examples/project-roadmap/": ProjectRoadmapExamplePage,
  "/new-page/": TimelineDateCalculationPage,
};

