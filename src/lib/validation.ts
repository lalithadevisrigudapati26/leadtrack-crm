import { z } from "zod";
import { LEAD_STAGES } from "./types";
import { normalizePhoneNumber } from "./utils";

const PHONE_ALLOWED_CHARS_RE = /^[+\d\s\-()]+$/;
const INDIAN_MOBILE_RE = /^[6-9]\d{9}$/;

export const indianMobileSchema = z
  .string()
  .trim()
  .min(1, "Mobile number is required")
  .max(25, "Enter a valid 10-digit Indian mobile number")
  .refine(
    (val) => PHONE_ALLOWED_CHARS_RE.test(val),
    "Enter a valid 10-digit Indian mobile number (digits only, optional +91 or 0 prefix)"
  )
  .transform((val) => normalizePhoneNumber(val))
  .refine(
    (digits) => INDIAN_MOBILE_RE.test(digits),
    "Enter a valid 10-digit Indian mobile number starting with 6-9"
  );

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export const createLeadSchema = z.object({
  full_name: z.string().trim().min(2, "Full name is required").max(120),
  email: z.string().trim().email("Invalid email").optional().or(z.literal("")),
  phone: indianMobileSchema,
  company: z.string().trim().max(120).optional().or(z.literal("")),
  area: z.string().trim().max(100).optional().or(z.literal("")),
  policy_type: z.string().trim().min(2, "Policy type is required").max(80),
  estimated_premium: z.coerce.number().min(0, "Must be 0 or greater").max(100_000_000),
  issued_premium: z.coerce.number().min(0, "Must be 0 or greater").max(100_000_000).optional(),
  policy_number: z.string().trim().max(60).optional().or(z.literal("")),
  stage: z.enum(LEAD_STAGES).default("New"),
  source: z.string().trim().min(2).max(60).default("Referral"),
  notes: z.string().trim().max(2000).optional().or(z.literal("")),
  next_follow_up: z.string().trim().optional().or(z.literal("")),
  assigned_agent_id: z.string().trim().min(1).optional(),
  team_id: z.string().trim().min(1).optional(),
});

export const updateLeadSchema = createLeadSchema.partial().extend({
  stage_note: z.string().trim().max(500).optional().or(z.literal("")),
});

export const createMeetingSchema = z.object({
  lead_id: z.string().trim().min(1, "Lead is required"),
  requested_for: z.string().trim().min(1, "Meeting date & time is required"),
  location: z.string().trim().max(200).optional().or(z.literal("")),
  agenda: z.string().trim().min(5, "Please describe the meeting agenda").max(1000),
});

export const updateMeetingStatusSchema = z
  .object({
    status: z.enum(["pending", "approved", "rescheduled", "rejected", "completed"]),
    do_notes: z.string().trim().max(1000).optional().or(z.literal("")),
    requested_for: z.string().trim().optional().or(z.literal("")),
  })
  .superRefine((data, ctx) => {
    if (data.status === "rescheduled") {
      if (!data.requested_for) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["requested_for"],
          message: "New date & time is required when rescheduling a meeting",
        });
        return;
      }
      const parsed = new Date(data.requested_for);
      if (Number.isNaN(parsed.getTime())) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["requested_for"],
          message: "Enter a valid date & time",
        });
      }
    }
  });

export const upsertTargetSchema = z.object({
  team_id: z.string().trim().min(1, "Team is required"),
  agent_id: z.string().trim().nullable().optional(),
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Month must be YYYY-MM"),
  target_premium: z.coerce.number().min(0).max(1_000_000_000),
  target_policies: z.coerce.number().int().min(0).max(10000),
});

export const deactivateAgentSchema = z.object({
  reassign_to_agent_id: z.string().trim().min(1, "Select a replacement agent"),
  include_closed: z.boolean().optional().default(false),
});

export const createAgentSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  phone: z.string().trim().max(25).optional().or(z.literal("")),
  team_id: z.string().trim().min(1, "Team is required"),
  password: z.string().min(8, "Initial password must be at least 8 characters"),
});
