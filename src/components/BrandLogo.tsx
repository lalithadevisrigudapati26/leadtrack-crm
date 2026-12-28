import { cn } from "@/lib/utils";

export function BrandLogo({
  dark = false,
  className,
}: {
  dark?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("inline-flex items-center gap-2.5", className)}>
      <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-emerald-700 shadow-glow">
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5 text-white"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M4 18V8l5 4 5-6 6 4v8" />
          <circle cx="20" cy="10" r="1.5" fill="currentColor" stroke="none" />
        </svg>
      </div>
      <div className="leading-tight">
        <div
          className={cn(
            "text-base font-bold tracking-tight",
            dark ? "text-white" : "text-slate-900"
          )}
        >
          Lead<span className={dark ? "text-emerald-400" : "text-emerald-600"}>Track</span>
        </div>
        <div
          className={cn(
            "text-[10px] font-medium uppercase tracking-widest",
            dark ? "text-emerald-300/75" : "text-slate-500"
          )}
        >
          Insurance CRM
        </div>
      </div>
    </div>
  );
}
