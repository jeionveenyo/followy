import { randomBytes } from "node:crypto";

/** A short, URL-safe, sortable-enough id for rows we create before insert. */
export function createId(): string {
  return `c${Date.now().toString(36)}${randomBytes(8).toString("hex")}`;
}
