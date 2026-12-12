"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { login, type LoginState } from "../actions";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {});
  return (
    <form action={action} className="space-y-4">
      <label className="block">
        <span className="mb-1.5 block text-[12.5px] font-medium text-ink-2">Password</span>
        <input
          name="password"
          type="password"
          required
          autoFocus
          autoComplete="current-password"
          aria-invalid={!!state.error}
          aria-describedby={state.error ? "login-error" : undefined}
          className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-[14px] outline-none focus:border-ink"
        />
      </label>
      {state.error && (
        <p id="login-error" role="alert" className="text-[13px] text-[#dc2626]">
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className="btn btn-primary w-full !h-10">
        {pending && <Loader2 size={15} className="animate-spin" aria-hidden />}
        Sign in
      </button>
    </form>
  );
}
