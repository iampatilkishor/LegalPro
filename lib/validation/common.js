import { z } from "zod";

/** Optional text: trims, turns "" into null. */
export const optionalText = (max = 200) =>
  z
    .string()
    .trim()
    .max(max, `At most ${max} characters`)
    .transform((v) => v || null);

/** Optional Indian phone: digits only, 10–13 long, "" → null. */
export const optionalPhone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s()-]/g, ""))
  .refine((v) => v === "" || /^\+?\d{10,13}$/.test(v), "Enter a valid phone number")
  .transform((v) => v || null);

/** Optional Google Maps link. */
export const optionalMapsUrl = z
  .string()
  .trim()
  .refine(
    (v) =>
      v === "" ||
      /^https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|(www\.)?google\.[a-z.]+\/maps|maps\.google\.[a-z.]+)/i.test(v),
    "Paste a Google Maps link (Share → Copy link)"
  )
  .transform((v) => v || null);

/** zod error → { field: firstMessage } */
export function fieldErrors(error) {
  const out = {};
  for (const issue of error.issues) out[issue.path[0]] ??= issue.message;
  return out;
}

export const formObject = (fd) => Object.fromEntries(fd.entries());
