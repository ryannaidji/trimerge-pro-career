import type { Metadata } from "next";
import { GuestOnly } from "@/app/components/ui/RouteGuards";

export const metadata: Metadata = {
  title: "Accept your invitation",
  description: "Create your TriMerge recruiter account.",
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <GuestOnly>{children}</GuestOnly>;
}
