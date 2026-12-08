import Link from "next/link";
import { MessageCircle, UserRound, ArrowUpRight } from "lucide-react";
import type { User } from "@/lib/domain";
export function Header({
  brand = "ExpertConnect",
  user = null,
}: {
  brand?: string;
  user?: User | null;
}) {
  return (
    <header className="site-header">
      <div className="shell header-inner">
        <Link href="/" className="wordmark">
          <MessageCircle className="brand-mark" size={29} />
          <span>{brand}</span>
        </Link>
        <nav className="desktop-nav" aria-label="Main navigation">
          <Link href="/#experts">Find an expert</Link>
          <Link href="/#workshops">Workshops</Link>
        </nav>
        <div className="header-actions">
          {user?.role === "HOST" ? (
            <Link className="text-button become-link" href="/dashboard/host">
              Host Panel
            </Link>
          ) : user?.role !== "ADMIN" && (
            <Link
              className="text-button become-link"
              href={user?.role === "EXPERT" ? "/dashboard/expert" : "/register?role=expert"}
            >
              Become an expert <ArrowUpRight size={14} style={{ display: "inline" }} />
            </Link>
          )}
          <Link className="account-link" href={user ? "/dashboard" : "/login"}>
            <UserRound size={17} />
            <span>{user ? user.name.split(" ")[0] : "Log in"}</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
