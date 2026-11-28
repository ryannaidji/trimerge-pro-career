import type { Metadata } from "next";
import EmployerHome from "./EmployerHome";

export const metadata: Metadata = { title: "Home" };

export default function Page() {
  return <EmployerHome />;
}
