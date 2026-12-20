import { Card, PageHeader } from "@followy/ui";
import { vendorContext } from "@/lib/session";
import { NewCustomerForm } from "@/components/new-customer-form";
import { createCustomer } from "./actions";

export const metadata = { title: "Add customer" };

export default async function NewCustomerPage() {
  const { db } = await vendorContext();
  const levels = await db.priorityLevel.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true, isDefault: true } });
  return (
    <>
      <PageHeader title="Add customer" subtitle="Phone or email is required. The one you type first becomes the customer's ID." />
      <Card><NewCustomerForm action={createCustomer} levels={levels} /></Card>
    </>
  );
}
