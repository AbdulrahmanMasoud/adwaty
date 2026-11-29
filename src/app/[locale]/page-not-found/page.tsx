import type { Metadata } from "next";
import { NotFoundView } from "@/components/layout/not-found-view";

export const metadata: Metadata = { robots: { index: false, follow: true } };

/** Target of the proxy's 404 rewrite for unknown slugs, so the status code is a real 404. */
export default function PageNotFound() {
  return <NotFoundView />;
}
