"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Field, Select } from "@followy/ui";

export function VendorPicker({ brands, value }: { brands: Array<{ id: string; name: string }>; value: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Field label={pending ? "Opening…" : "Brand"} className="max-w-md">
      <Select key={value} defaultValue={value} onChange={(e) => { const id = e.target.value; start(() => router.push(id ? `/couriers?vendor=${id}` : "/couriers")); }}>
        <option value="">Select a brand</option>
        {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
      </Select>
    </Field>
  );
}
