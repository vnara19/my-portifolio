import { getServerT } from "@/lib/i18n/server";
import { ChartDonutIcon } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { safeSignInTarget } from "@/modules/auth/safe-redirect";
import { getSessionUser } from "@/modules/auth/session";
import { SignInForm } from "@/modules/auth/ui/sign-in-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> { const tr=await getServerT(); return {
  title: tr("Sign in"),
}; }



export default async function SignInPage({ searchParams }: { searchParams: Promise<Record<string,string|string[]|undefined>> }) {
 const tr = await getServerT();

  const query = await searchParams;
  const { para, updated } = query;
  const target = safeSignInTarget(typeof para === "string" ? para : undefined);

  if (await getSessionUser()) {
    if (query.client_id && query.code_challenge && query.sig) redirect(`/api/auth/oauth2/authorize?${new URLSearchParams(Object.entries(query).flatMap(([key,value])=>typeof value === "string" ? [[key,value]] : Array.isArray(value) ? value.map(item=>[key,item]) : []))}`);
    redirect(target);
  }

  return (
    <main className="app-canvas grid min-h-[100dvh] place-items-center bg-background px-4 py-10 text-foreground">
      <div className="w-full max-w-[360px]">
        <div className="mb-8 flex flex-col items-center text-center">
          <span className="brand-mark grid size-11 place-items-center rounded-2xl text-primary-foreground">
            <ChartDonutIcon aria-hidden="true" size={22} weight="bold" />
          </span>
          <h1 className="mt-5 text-xl font-semibold tracking-[-0.03em]">{tr("My Portfolio")}</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">{tr("Sign in to view your portfolio.")}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card/80 p-6 shadow-2xl backdrop-blur">
          {updated === "email" ? <p role="status" className="mb-4 text-sm text-primary">{tr("Email changed. Sign in with your new email address.")}</p> : null}
          <SignInForm redirectTo={target} />
        </div>
      </div>
    </main>
  );
}
