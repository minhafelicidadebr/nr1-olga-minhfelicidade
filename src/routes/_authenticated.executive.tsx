import { createFileRoute } from "@tanstack/react-router";
import { OperationalOverview } from "@/components/OperationalOverview";

export const Route = createFileRoute("/_authenticated/executive")({
  component: ExecutivePage,
});

function ExecutivePage() {
  return <OperationalOverview mode="executive" />;
}
