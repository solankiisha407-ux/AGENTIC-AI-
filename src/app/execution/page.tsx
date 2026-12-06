import type { Metadata } from "next";
import { ExecutionScreen } from "@/components/screens/execution";

export const metadata: Metadata = { title: "Task Execution Center" };

export default function Page() {
  return <ExecutionScreen />;
}
