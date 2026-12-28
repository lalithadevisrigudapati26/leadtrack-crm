import { NextResponse } from "next/server";
import { ZodError } from "zod";

export class AppError extends Error {
  constructor(
    message: string,
    public readonly status: number = 400,
    public readonly code?: string
  ) {
    super(message);
    this.name = "AppError";
  }
}

export function toErrorResponse(err: unknown) {
  if (err instanceof AppError) {
    return NextResponse.json(
      { error: err.message, code: err.code ?? "APP_ERROR" },
      { status: err.status }
    );
  }
  if (err instanceof ZodError) {
    const first = err.issues[0];
    return NextResponse.json(
      {
        error: first ? `${first.path.join(".") || "input"}: ${first.message}` : "Validation failed",
        issues: err.issues,
      },
      { status: 400 }
    );
  }
  if (err instanceof Error) {
    const msg = err.message;
    if (/forbidden|row-level security|permission denied/i.test(msg)) {
      return NextResponse.json({ error: msg, code: "FORBIDDEN" }, { status: 403 });
    }
    if (/not found/i.test(msg)) {
      return NextResponse.json({ error: msg, code: "NOT_FOUND" }, { status: 404 });
    }
    return NextResponse.json({ error: msg, code: "INTERNAL_ERROR" }, { status: 500 });
  }
  return NextResponse.json({ error: "Unexpected server error" }, { status: 500 });
}
