import { getMembershipPlans, getSession, getVenue } from "@/lib/data";
import { SettingsForm } from "@/components/settings-form";
import { getResortGallery } from "@/lib/resort-gallery-data";
import { redirect } from "next/navigation";
export default async function SettingsPage() {
  const { staff, role } = await getSession();
  if (role === "cashier") redirect("/staff");
  if (!staff) return null;
  const canEditMembership = role === "owner" || role === "manager";
  const [{ venue, courtsReady }, membership, gallery] = await Promise.all([
    getVenue(),
    canEditMembership ? getMembershipPlans() : null,
    canEditMembership ? getResortGallery() : null,
  ]);
  return <SettingsForm initial={venue} courtsReady={courtsReady} membership={membership} gallery={gallery} />;
}
