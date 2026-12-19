"use server";
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { requireMutationUser } from "@/modules/auth/session";
import { changeBenchmark } from "@/modules/portfolio/application/benchmark-preference";
export async function saveBenchmarkAction(input: unknown) {
  await requireMutationUser();
  try { await changeBenchmark(input); revalidatePath("/", "layout"); return { ok: true, message: "Benchmark saved." }; }
  catch (error) { unstable_rethrow(error); return { ok: false, message: error instanceof Error && ["Enable BRL before selecting CDI as the benchmark.", "Choose S&P 500, CDI or US Dollar."].includes(error.message) ? error.message : "Could not save the benchmark. Please try again." }; }
}
