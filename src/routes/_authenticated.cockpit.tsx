import { createFileRoute } from "@tanstack/react-router";
import { OperationalOverview } from "@/components/OperationalOverview";

export const Route = createFileRoute("/_authenticated/cockpit")({
  component: CockpitPage,
});

function CockpitPage() {
  return <OperationalOverview mode="cockpit" />;
}
