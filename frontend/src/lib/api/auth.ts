import { apiClient } from "../api";
import type { User } from "@/types/auth";

export interface AuthResponse {
  success: boolean;
  message?: string;
  user?: User;
  accessToken?: string;
  data?: {
    user: User;
    accessToken?: string;
  };
}

export function extractAuthUser(res: AuthResponse): User | null {
  return res.user ?? res.data?.user ?? null;
}

export async function loginUser(email: string, password: string): Promise<AuthResponse> {
  return apiClient<AuthResponse>("/v1/auth/login", {
    method: "POST",
    credentials: "include",
    body: JSON.stringify({ email, password }),
  });
}

export async function registerUser(payload: {
  email: string;
  password: string;
  fullName: string;
  role?: "student" | "instructor";
}): Promise<AuthResponse> {
  return apiClient<AuthResponse>("/v1/auth/register", {
    method: "POST",
    credentials: "include",
    body: JSON.stringify(payload),
  });
}

export async function getCurrentUser(): Promise<AuthResponse> {
  return apiClient<AuthResponse>("/v1/auth/me", {
    method: "GET",
    credentials: "include",
  });
}

export async function logoutUser(): Promise<{ success: boolean; message: string }> {
  return apiClient<{ success: boolean; message: string }>("/v1/auth/logout", {
    method: "POST",
    credentials: "include",
  });
}

export interface ForgotPasswordResponse {
  success: boolean;
  message: string;
  expiresInMinutes: number;
  devResetToken?: string;
}

export async function forgotPassword(email: string): Promise<ForgotPasswordResponse> {
  return apiClient<ForgotPasswordResponse>("/v1/auth/forgot-password", {
    method: "POST",
    credentials: "include",
    body: JSON.stringify({ email }),
  });
}

export async function resetPassword(payload: {
  token: string;
  newPassword: string;
}): Promise<{ success: boolean; message: string }> {
  return apiClient<{ success: boolean; message: string }>("/v1/auth/reset-password", {
    method: "POST",
    credentials: "include",
    body: JSON.stringify(payload),
  });
}
