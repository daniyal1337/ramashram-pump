import { z } from "zod";

export const userRoleSchema = z.enum(["OWNER", "MANAGER", "CASHIER", "CA"]);

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  password: z.string().min(6, "Password must be at least 6 characters.").max(128),
});

export const registerUserSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  password: z.string().min(8, "Password must be at least 8 characters.").max(128),
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(32).optional(),
  role: userRoleSchema,
  employeeId: z.string().trim().min(1).max(64).optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterUserInput = z.infer<typeof registerUserSchema>;

