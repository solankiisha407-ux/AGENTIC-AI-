import type { Metadata } from "next";
import { LogsScreen } from "@/components/screens/logs";

export const metadata: Metadata = { title: "Agent Activity Logs" };

export default function Page() {
  return <LogsScreen />;
}
