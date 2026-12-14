import { z } from "zod";

const email = z.string().min(1, "Email is required").email("Enter a valid email address");

// shared by registration and password reset so a future rule change (e.g. a special character)
// only needs to happen once
const strongPassword = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .regex(/[A-Z]/, "Include at least one uppercase letter")
  .regex(/[0-9]/, "Include at least one number");

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Password is required"),
});

export const registerSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email,
  password: strongPassword,
});

export const forgotPasswordSchema = z.object({
  email,
});

export const resetPasswordSchema = z.object({
  password: strongPassword,
});