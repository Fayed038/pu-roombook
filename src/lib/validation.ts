import { z } from "zod";
import { ACCOUNT_TYPES, FACILITIES, ROOM_TYPES } from "./constants";

// Every request body is validated against one of these schemas before it
// touches business logic or the database. Unknown fields are stripped.

const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(120, "Email is too long")
  .email("Enter a valid email address");

export const passwordRule = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(72, "Password must be at most 72 characters")
  .regex(/[a-z]/, "Add at least one lowercase letter")
  .regex(/[A-Z]/, "Add at least one uppercase letter")
  .regex(/\d/, "Add at least one number");

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : undefined));

export const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Name is too short")
      .max(80, "Name is too long")
      .regex(/^[\p{L} .'-]+$/u, "Name can only contain letters, spaces, . ' -"),
    email,
    password: passwordRule,
    accountType: z.enum(ACCOUNT_TYPES),
    studentId: z
      .string()
      .trim()
      .max(20)
      .regex(/^[A-Za-z0-9-]*$/, "Student ID can only contain letters, numbers and -")
      .optional()
      .transform((v) => (v ? v : undefined)),
    department: optionalText(80),
    clubName: optionalText(80),
  })
  .refine((d) => d.accountType !== "club" || !!d.clubName, {
    message: "Club name is required for club accounts",
    path: ["clubName"],
  })
  .refine((d) => !d.password.toLowerCase().includes(d.email.split("@")[0]), {
    message: "Password must not contain your email name",
    path: ["password"],
  });

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password").max(72),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(72),
    newPassword: passwordRule,
  })
  .refine((d) => d.currentPassword !== d.newPassword, {
    message: "New password must be different",
    path: ["newPassword"],
  });

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Invalid time");

export const bookingSchema = z.object({
  roomId: z.string().uuid("Invalid room"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date"),
  start: hhmm,
  end: hhmm,
  title: z.string().trim().min(3, "Title is too short").max(100, "Title is too long"),
  attendees: z.coerce.number().int("Attendees must be a whole number").min(1).max(2000),
  purpose: optionalText(500),
});

export const decisionSchema = z
  .object({
    action: z.enum(["approve", "reject"]),
    note: optionalText(300),
  })
  .refine((d) => d.action === "approve" || (d.note && d.note.length >= 3), {
    message: "Please give a short reason when rejecting",
    path: ["note"],
  });

export const roomSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(2)
    .max(20)
    .regex(/^[A-Z0-9-]+$/, "Code can only contain letters, numbers and -"),
  name: z.string().trim().min(2).max(80),
  building: z.string().trim().min(1).max(60),
  floor: z.coerce.number().int().min(-2).max(50),
  type: z.enum(ROOM_TYPES),
  capacity: z.coerce.number().int().min(1).max(2000),
  facilities: z.array(z.enum(FACILITIES)).max(FACILITIES.length).default([]),
  description: optionalText(500),
  isActive: z.boolean().default(true),
});

export const uuidSchema = z.string().uuid();

/** First human-readable error message from a failed parse */
export function firstError(err: z.ZodError): string {
  return err.issues[0]?.message ?? "Invalid input";
}
export function fieldErrors(err: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = String(issue.path[0] ?? "_");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
