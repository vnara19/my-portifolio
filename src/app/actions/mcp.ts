"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { requireMutationUser } from "@/modules/auth/session";
import { setMcpEnabled, revokeMcpConnection } from "@/modules/mcp/account";
export async function setMcpEnabledAction(value: unknown) {
  await requireMutationUser(); const parsed = z.boolean().safeParse(value);
  if (!parsed.success) return { ok: false, message: "Choose a valid connection setting." };
  try { await setMcpEnabled(parsed.data); revalidatePath("/configuracao"); return { ok: true, message: parsed.data ? "Read-only MCP access enabled." : "MCP disabled. All connections were revoked." }; }
  catch (error) { unstable_rethrow(error); return { ok: false, message: "Could not change MCP access." }; }
}
export async function revokeMcpConnectionAction(value: unknown) {
  await requireMutationUser(); const parsed = z.string().uuid().safeParse(value);
  if (!parsed.success) return { ok: false, message: "Choose a valid connection." };
  try { await revokeMcpConnection(parsed.data); revalidatePath("/configuracao"); return { ok: true, message: "Connection revoked." }; }
  catch (error) { unstable_rethrow(error); return { ok: false, message: "Could not revoke this connection. Refresh and try again." }; }
}
