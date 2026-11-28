import type { Metadata } from "next";
import { YearView } from "@/components/year-view";

export const metadata: Metadata = { title: "Year" };

export default function YearPage() {
  return <YearView />;
}
