import { Header } from "@/components/marketplace/header";
import { AuthForm } from "@/components/marketplace/auth-form";
import { platformSettings } from "@/server/catalog";
export default async function Login() {
  return (
    <>
      <Header brand={(await platformSettings()).brand} />
      <AuthForm />
    </>
  );
}
