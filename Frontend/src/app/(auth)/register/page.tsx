import type { Metadata } from "next";
import { RegisterForm } from "@/components/auth/RegisterForm";

export const metadata: Metadata = {
  title: "Create account · Meridian",
};

export default function RegisterPage() {
  return (
    <div className="flex flex-col gap-8">
      <div className="animate-in flex flex-col gap-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Create your{" "}
          <span className="bg-gradient-to-r from-indigo-600 to-fuchsia-600 bg-clip-text text-transparent">
            account
          </span>
        </h1>
        <p className="text-sm text-slate-500">Takes less than a minute.</p>
      </div>
      <RegisterForm />
    </div>
  );
}
