import { createClient } from "@/lib/supabase/server";
import { isStaffEmail } from "@/lib/staff-auth";
import { verifyWrappedToken } from "@/lib/wrapped/token";
import { WRAPPED_YEAR } from "@/lib/wrapped/theme";

export async function sessionEmail(): Promise<string | null> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user?.email?.trim() || null;
}

export async function staffSession(): Promise<boolean> {
  const email = await sessionEmail();
  return Boolean(email && isStaffEmail(email));
}

/** Resolve whose recap to show. Public routes never take a raw email. */
export async function resolveWrappedEmail(input: {
  token?: string | null;
  staffEmail?: string | null;
  year?: number;
}): Promise<{ email: string; staff: boolean } | null> {
  const year = input.year ?? WRAPPED_YEAR;
  if (input.token) {
    const payload = verifyWrappedToken(input.token, undefined, year);
    if (!payload) return null;
    return { email: payload.email, staff: false };
  }
  if (input.staffEmail) {
    if (!(await staffSession())) return null;
    return { email: input.staffEmail, staff: true };
  }
  const email = await sessionEmail();
  if (!email) return null;
  return { email, staff: isStaffEmail(email) };
}
