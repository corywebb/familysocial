import { z } from "zod";

export const EmailInput = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Enter an email address, like name@example.com.")),
  next: z.string().optional(),
});

export const CodeInput = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  code: z
    .string()
    .transform((s) => s.replace(/\s+/g, ""))
    .pipe(
      z.string().regex(/^\d{6}$/, "Enter the 6-digit code from the email."),
    ),
  next: z.string().optional(),
});
