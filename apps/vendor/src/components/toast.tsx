"use client";
import { Notice } from "@followy/ui";

export function Toast({ message, onClose }: { message: string; onClose: () => void }) {
  if (!message) return null;
  return (
    <Notice className="flex items-center justify-between gap-3">
      <span>{message}</span>
      <button type="button" onClick={onClose} aria-label="Dismiss" className="min-h-8 min-w-11 cursor-pointer border-0 bg-transparent text-lg text-teal-dark">×</button>
    </Notice>
  );
}
