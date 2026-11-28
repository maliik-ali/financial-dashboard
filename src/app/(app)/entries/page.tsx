import type { Metadata } from "next";
import { EntriesView } from "@/components/entries-view";

export const metadata: Metadata = { title: "Entries" };

export default function EntriesPage() {
  return <EntriesView />;
}
