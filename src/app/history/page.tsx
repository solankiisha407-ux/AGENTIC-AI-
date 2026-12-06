import type { Metadata } from "next";
import { HistoryScreen } from "@/components/screens/history";

export const metadata: Metadata = { title: "Task History" };

export default function Page() {
  return <HistoryScreen />;
}
