"use server";
import { redirect } from "next/navigation";
import { addOrMergeCustomer, CustomerInputError } from "@followy/core";
import { vendorContext } from "@/lib/session";

export async function createCustomer(_prev: string | null, form: FormData): Promise<string | null> {
  const { db, key, user } = await vendorContext();
  const text = (name: string) => String(form.get(name) ?? "").trim() || null;
  const name = text("name");
  if (!name) return "Enter the customer's name.";

  let result;
  try {
    result = await addOrMergeCustomer(db, key, user.vendorId, {
      name,
      phone: text("phone"),
      email: text("email"),
      enteredFirst: form.get("enteredFirst") === "EMAIL" ? "EMAIL" : "PHONE",
      address: text("address"),
      division: text("division"),
      district: text("district"),
      priorityLevelId: text("priorityLevelId"),
    });
  } catch (error) {
    if (error instanceof CustomerInputError) return error.message;
    throw error;
  }
  await db.auditLog.create({ data: { vendorId: user.vendorId, userId: user.id, action: result.merged ? "customer_merged" : "customer_created" } });
  redirect(`/customers/${result.customer.id}${result.merged ? "?merged=1" : ""}`);
}
