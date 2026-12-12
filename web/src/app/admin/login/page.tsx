import { LogoMark } from "@/components/brand";
import { adminEnabled } from "@/lib/admin/auth";
import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <main className="grid min-h-screen place-items-center px-5">
      <div className="w-full max-w-[360px]">
        <div className="flex flex-col items-center text-center">
          <LogoMark size={40} />
          <h1 className="mt-5 text-[22px] font-medium tracking-[-0.025em]">Sign in to write</h1>
          <p className="mt-1.5 text-[14px] text-muted">Basefit blog admin</p>
        </div>
        <div className="mt-8 rounded-xl border border-line bg-surface p-5">
          {adminEnabled() ? (
            <LoginForm />
          ) : (
            <p className="text-[14px] leading-relaxed text-muted">
              Admin is turned off. Set <code className="rounded bg-paper-2 px-1 font-mono text-[12.5px] text-ink">ADMIN_PASSWORD</code> in <code className="rounded bg-paper-2 px-1 font-mono text-[12.5px] text-ink">web/.env.local</code> and restart the server.
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
