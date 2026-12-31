import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth/guard";

/** Guard khusus area dashboard — halaman /login dan API tidak ikut terjaga. */
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser().catch(() => null);
  if (!user) redirect("/login");
  return <>{children}</>;
}
