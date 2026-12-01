import createNextIntlPlugin from "next-intl/plugin";
import type { NextConfig } from "next";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");
const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: "standalone",
  // Reset links carry a secret token in the URL: keep it out of the dev request log...
  logging: { incomingRequests: { ignore: [/\/reset-password/] } },
  // ...and out of the Referer header of everything the page loads.
  headers: async () =>
    ["/reset-password", "/:locale/reset-password"].map((source) => ({
      source,
      headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
    })),
};

export default withNextIntl(nextConfig);