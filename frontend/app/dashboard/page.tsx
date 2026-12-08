import { redirect } from "next/navigation";
import { pageUser } from "@/server/auth";
import { roleHome } from "@/lib/domain";
export default async function DashboardHome() {
  redirect(roleHome((await pageUser()).role));
}
