import { Header } from "@/components/marketplace/header";
import { AuthForm } from "@/components/marketplace/auth-form";
import { platformSettings } from "@/server/catalog";
export default async function Register({
  searchParams,
}: {
  searchParams: Promise<{ role?: string }>;
}) {
  return (
    <>
      <Header brand={(await platformSettings()).brand} />
      <AuthForm register expert={(await searchParams).role === "expert"} />
    </>
  );
}
