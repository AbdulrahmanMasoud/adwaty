/** Year shown in the footer. Cached, so it's fixed at prerender time. */
export async function currentYear() {
  "use cache";
  return new Date().getFullYear();
}
