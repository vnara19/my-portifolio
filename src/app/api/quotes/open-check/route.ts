import { rejectForeignRequest } from "@/lib/same-origin-request";
import { rejectWithoutSession } from "@/modules/auth/session";
import { runOpenChecks } from "@/modules/portfolio/application/open-checks";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;


export async function POST(request: Request) {
  const rejection = rejectForeignRequest(request);

  if (rejection) {
    console.warn("Opening quote check rejected", { status: rejection.status, stage: "origin" });
    return rejection;
  }

  const unauthorized = await rejectWithoutSession({bucket:"valuation-refresh",max:20});

  if (unauthorized) {
    console.warn("Opening quote check rejected", { status: unauthorized.status, stage: "access" });
    return unauthorized;
  }

  return Response.json(await runOpenChecks());
}
