import type { Metadata } from "next";
import { MarketplaceScreen } from "@/components/screens/marketplace";

export const metadata: Metadata = { title: "Agent Marketplace" };

export default function Page() {
  return <MarketplaceScreen />;
}
