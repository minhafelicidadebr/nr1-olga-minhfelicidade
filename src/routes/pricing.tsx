import { createFileRoute, redirect } from "@tanstack/react-router";
import { campaignQueryString, parseCampaignQuery } from "@/lib/campaign-attribution";

export const Route = createFileRoute("/pricing")({
  validateSearch: (search) => parseCampaignQuery(search),
  beforeLoad: ({ search }) => {
    const campaign = parseCampaignQuery(search);
    const query = campaignQueryString(campaign);
    throw redirect({
      href: `/services${query ? `?${query}` : ""}#investimento`,
      replace: true,
      statusCode: 308,
    });
  },
  component: () => null,
});
