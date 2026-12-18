"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { requireMutationUser } from "@/modules/auth/session";
import { revokeMcpConnection } from "@/modules/mcp/account";
export async function revokeMcpConnectionAction(value: unknown) {
  await requireMutationUser(); const parsed = z.string().uuid().safeParse(value);
  if (!parsed.success) return { ok: false, message: "Choose a valid connection." };
  try { await revokeMcpConnection(parsed.data); revalidatePath("/configuracao"); return { ok: true, message: "Connection revoked." }; }
  catch (error) { unstable_rethrow(error); return { ok: false, message: "Could not revoke this connection. Refresh and try again." }; }
}
