import { oauthProviderClient } from "@better-auth/oauth-provider/client";
import { inferAdditionalFields } from "better-auth/client/plugins";
import type { getAuth } from "./auth";
import { createAuthClient } from "better-auth/react";


export const authClient = createAuthClient({ plugins: [inferAdditionalFields<ReturnType<typeof getAuth>>(), oauthProviderClient()] });
