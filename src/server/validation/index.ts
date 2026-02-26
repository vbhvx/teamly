import { z } from "zod";

// Password regex: minimum 8 characters, at least one letter and one digit
const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters long")
  .max(100, "Password must not exceed 100 characters")
  .regex(/[a-zA-Z]/, "Password must contain at least one letter")
  .regex(/[0-9]/, "Password must contain at least one number");

export const registerSchema = z
  .object({
    plan: z.enum(["free", "plus", "pro"]).optional(),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email("Invalid email address")
      .max(255, "Email is too long"),
    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters")
      .max(100, "Name must not exceed 100 characters"),
    password: passwordSchema,
  })
  .strict();

export const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().email("Invalid email address"),
    password: z.string().min(1, "Password is required").max(100),
    reactivate: z.boolean().optional(),
  })
  .strict();

const emailField = z.string().trim().toLowerCase().email("Invalid email address").max(255);

export const forgotPasswordSchema = z.object({ email: emailField }).strict();
export const resetPasswordSchema = z
  .object({ token: z.string().min(16).max(200), password: passwordSchema })
  .strict();
export const verifyEmailSchema = z.object({ token: z.string().min(16).max(200) }).strict();
export const changePasswordSchema = z
  .object({ currentPassword: z.string().min(1).max(100), newPassword: passwordSchema })
  .strict();
export const passwordConfirmSchema = z.object({ password: z.string().min(1).max(100) }).strict();
export const mfaVerifySchema = z
  .object({
    challenge: z.string().min(16).max(200),
    method: z.enum(["totp", "email", "recovery"]),
    code: z.string().trim().min(4).max(32),
  })
  .strict();
export const mfaChallengeSchema = z.object({ challenge: z.string().min(16).max(200) }).strict();
export const codeSchema = z.object({ code: z.string().trim().min(6).max(10) }).strict();
export const apiKeyNameSchema = z.object({ name: z.string().trim().min(1, "Name the key").max(60) }).strict();
export const planSchema = z.object({ plan: z.enum(["free", "plus", "pro"]) }).strict();
export const cardSchema = z
  .object({
    number: z.string().min(12).max(30),
    expMonth: z.number().int().min(1).max(12),
    expYear: z.number().int().min(2000).max(2100),
    cvc: z.string().min(3).max(4),
  })
  .strict();
export const profileSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    organization: z.string().trim().max(120).nullable().optional(),
    jobRole: z.string().trim().max(80).nullable().optional(),
    theme: z.enum(["light", "dark", "system"]).optional(),
    locale: z.string().trim().min(2).max(10).optional(),
    timezone: z.string().trim().min(1).max(60).optional(),
    notificationPrefs: z
      .object({ assigned: z.boolean(), invitations: z.boolean(), digest: z.boolean() })
      .optional(),
  })
  .strict();
export const onboardingStepSchema = z.discriminatedUnion("step", [
  z.object({
    step: z.literal(1),
    name: z.string().trim().min(2).max(100),
    organization: z.string().trim().max(120).optional(),
    jobRole: z.string().trim().max(80).optional(),
  }),
  z.object({
    step: z.literal(2),
    primaryUse: z.enum(["engineering", "product", "marketing", "operations", "other"]),
    theme: z.enum(["light", "dark", "system"]),
    notificationPrefs: z.object({ assigned: z.boolean(), invitations: z.boolean(), digest: z.boolean() }),
  }),
  z.object({
    step: z.literal(3),
    workspaceName: z.string().trim().min(2).max(100),
    template: z.string().max(40).nullable().optional(),
  }),
]);
export const supportThreadSchema = z
  .object({ subject: z.string().trim().min(3).max(160), message: z.string().trim().min(3).max(5000) })
  .strict();
export const supportReplySchema = z.object({ message: z.string().trim().min(1).max(5000) }).strict();

export const createWorkspaceSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Workspace name must be at least 2 characters")
      .max(100, "Workspace name cannot exceed 100 characters"),
    template: z.string().max(40).nullable().optional(),
  })
  .strict();

export const updateWorkspaceSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Workspace name must be at least 2 characters")
      .max(100, "Workspace name cannot exceed 100 characters"),
  })
  .strict();

export const inviteMemberSchema = z
  .object({
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email("Invalid email address")
      .max(255),
    role: z.enum(["admin", "member", "viewer"], {
      errorMap: () => ({ message: "Role must be admin, member, or viewer" }),
    }),
  })
  .strict();

export const acceptInvitationSchema = z
  .object({
    token: z.string().min(16, "Invalid invitation token"),
  })
  .strict();

export const updateMemberRoleSchema = z
  .object({
    role: z.enum(["owner", "admin", "member", "viewer"], {
      errorMap: () => ({ message: "Role must be owner, admin, member, or viewer" }),
    }),
  })
  .strict();

export const taskStatusSchema = z.enum(["todo", "in_progress", "blocked", "done"], {
  errorMap: () => ({ message: "Invalid status. Allowed values: todo, in_progress, blocked, done" }),
});

export const taskPrioritySchema = z.enum(["low", "medium", "high", "urgent"], {
  errorMap: () => ({ message: "Invalid priority. Allowed values: low, medium, high, urgent" }),
});

export const createTaskSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Title is required")
      .max(200, "Title cannot exceed 200 characters"),
    description: z
      .string()
      .max(5000, "Description cannot exceed 5000 characters")
      .nullable()
      .optional(),
    status: taskStatusSchema.default("todo").optional(),
    priority: taskPrioritySchema.default("medium").optional(),
    assigneeId: z.string().nullable().optional(),
    dueAt: z
      .string()
      .datetime({ message: "dueAt must be a valid ISO 8601 datetime string" })
      .nullable()
      .optional(),
  })
  .strict();

export const updateTaskSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Title cannot be empty")
      .max(200, "Title cannot exceed 200 characters")
      .optional(),
    description: z
      .string()
      .max(5000, "Description cannot exceed 5000 characters")
      .nullable()
      .optional(),
    status: taskStatusSchema.optional(),
    priority: taskPrioritySchema.optional(),
    assigneeId: z.string().nullable().optional(),
    dueAt: z
      .string()
      .datetime({ message: "dueAt must be a valid ISO 8601 datetime string" })
      .nullable()
      .optional(),
  })
  .strict();

export const taskQuerySchema = z
  .object({
    status: taskStatusSchema.optional(),
    priority: taskPrioritySchema.optional(),
    assigneeId: z.string().optional(),
    search: z.string().max(100).optional(),
    page: z
      .string()
      .optional()
      .transform((val) => (val ? parseInt(val, 10) : 1))
      .pipe(z.number().int().min(1, "Page must be at least 1")),
    limit: z
      .string()
      .optional()
      .transform((val) => (val ? parseInt(val, 10) : 20))
      .pipe(z.number().int().min(1, "Limit must be at least 1").max(100, "Limit cannot exceed 100")),
    sortBy: z.enum(["createdAt", "dueAt", "priority", "status", "title"]).optional().default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).optional().default("desc"),
  });

