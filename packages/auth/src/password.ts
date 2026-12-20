import bcrypt from "bcryptjs";

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/**
 * A real bcrypt hash of a throwaway string. Checked against when the email is
 * unknown, so the response time doesn't reveal which emails exist.
 */
export const DUMMY_HASH = "$2b$12$gqZoRc0dazqu99skMUw56ednO89vQRNn8CUdI8.C2CPzXqjESCD42";
