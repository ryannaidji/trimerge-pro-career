import type { Metadata } from "next";
import TagsClient from "./TagsClient";

export const metadata: Metadata = { title: "Job tags" };

export default function Page() {
  return <TagsClient />;
}
