"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { changeAccountPassword } from "@/lib/password";
import { turnstileSiteKey } from "@/lib/captcha";
import { deleteAccount, type AccountDeletionResult } from "@/lib/account-deletion";
import { accountDeletionConfirmation } from "@/lib/account-roles";
import { readVerifiedUser } from "@/lib/session-access";
import { playerAccountPath } from "@/lib/player";

export async function signOutPlayer() {
  const db = await createClient();
  const { error } = await db.auth.signOut({ scope: "local" });
  if (error) {
    // Supabase can clear the local session even if its logout request fails.
    const { data: { session } } = await db.auth.getSession();
    if (session) redirect(`${playerAccountPath}?signout=failed`);
  }
  redirect("/login");
}

export async function changePassword(input: unknown) {
  const supabase = await createClient();
  return changeAccountPassword(supabase.auth, input, Boolean(turnstileSiteKey));
}

export async function deleteOwnAccount(confirmation: unknown): Promise<AccountDeletionResult> {
  if (confirmation !== accountDeletionConfirmation) return { error: "Type DELETE to confirm account deletion." };

  try {
    const supabase = await createClient();
    const { data: { user }, error } = await readVerifiedUser(supabase.auth);
    if (error || !user) return { error: "Log in again before deleting your account." };

    const result = await deleteAccount(supabase, user.id, confirmation);
    if (result.ok) await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
    return result;
  } catch {
    return { error: "We couldn’t confirm account deletion. Log in again to check your account." };
  }
}
