import { pageUser } from "@/server/auth";
import { getBooking } from "@/server/bookings";
import { platformSettings } from "@/server/catalog";
import { Header } from "@/components/marketplace/header";
import { BookingPage } from "@/components/marketplace/booking-page";
import { notFound } from "next/navigation";
export default async function BookingDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await pageUser(),
    { id } = await params;
  try {
    await getBooking(id, user);
  } catch {
    notFound();
  }
  return (
    <>
      <Header brand={(await platformSettings()).brand} user={user} />
      <BookingPage id={id} user={user} />
    </>
  );
}
