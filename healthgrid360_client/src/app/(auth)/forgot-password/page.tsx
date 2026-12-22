"use client";

import { useState, type FormEvent } from "react";
import { Mail } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email.trim()) {
      toast.error("Enter your account email.");
      return;
    }
    setSubmitted(true);
    toast.success("Password recovery request recorded.");
  }

  return (
    <main className="mx-auto flex min-h-[70vh] max-w-md items-center px-4 py-16">
      <form onSubmit={handleSubmit} className="w-full rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <Mail className="size-9 text-teal-600 dark:text-teal-300" aria-hidden="true" />
        <h1 className="mt-4 text-2xl font-bold text-slate-950 dark:text-white">Reset your password</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Enter the email used for your HealthGrid 360 account.
        </p>
        <label className="mt-5 block text-sm font-medium text-slate-700 dark:text-slate-300" htmlFor="recovery-email">
          Email address
        </label>
        <Input
          id="recovery-email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="mt-2"
          placeholder="you@healthgrid360.com"
        />
        <Button type="submit" className="mt-4 w-full" disabled={submitted}>
          {submitted ? "Request submitted" : "Request password reset"}
        </Button>
      </form>
    </main>
  );
}
