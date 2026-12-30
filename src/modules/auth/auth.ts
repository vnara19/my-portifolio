import {tokenUserProfile} from './token-user-profile';
import {randomUUID} from 'node:crypto';

/** Email/password authentication with PostgreSQL sessions. Public registration creates an empty user account and requires a separate sign-in. */
import {cookies} from "next/headers";
import {resolvePortfolioForUser} from "@/lib/portfolio-context";
import { AsyncLocalStorage } from "node:async_hooks";
import { registrationPreferences } from "./registration-preferences";
import { z } from "zod";

import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { jwt } from "better-auth/plugins";
import { mcp } from "@better-auth/mcp";
import { cimd } from "@better-auth/cimd";
import { fetchClientMetadataResource } from "@better-auth/cimd/node";
import { ALL_PORTFOLIOS_SCOPE, mcpResource, PORTFOLIO_READ_SCOPE, PORTFOLIO_WRITE_SCOPE } from "@/modules/mcp/config";
import { nextCookies } from "better-auth/next-js";

import { consumeRateLimit } from "@/lib/rate-limit";
import { getPrismaClient } from "@/lib/prisma";
import { allowedHosts, originOf } from "@/modules/auth/access";


import { MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH, passwordPolicyError } from "./password-policy";
export { MIN_PASSWORD_LENGTH } from "./password-policy";

const signUpOverride = new AsyncLocalStorage<true>();


export function withSignUpOverride<T>(operation: () => Promise<T>) {
  return signUpOverride.run(true, operation);
}

function createAuth() {
  const prisma = getPrismaClient();

  if (!prisma) {
    throw new Error("DATABASE_URL is not configured.");
  }

  const secret=process.env.BETTER_AUTH_SECRET;
  if(!secret || Buffer.byteLength(secret,"utf8")<32)throw new Error("Configure a strong authentication secret of at least 32 bytes.");
  const hosts = allowedHosts();
  const productionHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;

  return betterAuth({
    appName: "My Portfolio",
    secret,
    database: prismaAdapter(prisma, { provider: "postgresql", transaction: true }),
    baseURL: process.env.BETTER_AUTH_URL ?? {
      allowedHosts: hosts,
      fallback: productionHost ? `https://${productionHost}` : "http://localhost:3000",
      protocol: process.env.VERCEL ? "https" : "http",
    },
    trustedOrigins: hosts.map(originOf),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: MIN_PASSWORD_LENGTH,
      maxPasswordLength: MAX_PASSWORD_LENGTH,
      autoSignIn: false,
      onExistingUserSignUp: async () => {
        throw new APIError("UNPROCESSABLE_ENTITY", {
          message: "An account with this email already exists. Sign in instead.",
          code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL",
        });
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === "/update-user" && ctx.body && ["financialAge","financialEarnings","financialCurrency","financialYear","financialRevision","portfolioName", "benchmark", "locale", "reportingCurrency", "enabledCurrencies", "riskFreeRate"].some(field => field in ctx.body)) throw new APIError("FORBIDDEN", { message: "Change portfolio preferences in Settings." });
        if (["/account-email", "/change-email"].includes(ctx.path) || ctx.path === "/update-user" && ctx.body && "email" in ctx.body) {
          throw new APIError("FORBIDDEN", { message: "The account email cannot be changed." });
        }
        if (ctx.path === "/sign-up/email") {
          const parsedName = z.string().trim().min(1).max(100).safeParse(ctx.body?.name);
          if (!parsedName.success) throw new APIError("BAD_REQUEST", { message: "Enter your name (up to 100 characters).", code: "INVALID_NAME" });
          ctx.body.name = parsedName.data;
          const portfolioName=z.string().trim().min(1).max(80).safeParse(ctx.body?.portfolioName??(signUpOverride.getStore()?"My Portfolio":undefined));
          if(!portfolioName.success)throw new APIError("BAD_REQUEST",{message:"Enter a portfolio name (up to 80 characters)."});
          ctx.body.portfolioName=portfolioName.data;
          const preferences = registrationPreferences.safeParse(signUpOverride.getStore() ? { reportingCurrency: "USD", enabledCurrencies: ["USD"], riskFreeRate: 2, ...ctx.body } : ctx.body);
          if (!preferences.success) throw new APIError("BAD_REQUEST", { message: "Choose your main currency, enabled currencies and Risk-Free Rate.", code: "INVALID_PORTFOLIO_PREFERENCES" });
          Object.assign(ctx.body, preferences.data);
        }
        if (["/sign-up/email", "/sign-in/email"].includes(ctx.path) && typeof ctx.body?.email === "string") {
          ctx.body.email = ctx.body.email.trim().toLowerCase();
          if (!z.email().max(254).safeParse(ctx.body.email).success) {
            throw new APIError("BAD_REQUEST", { message: "Enter a valid email address.", code: "INVALID_EMAIL" });
          }
        }
        if (ctx.path === "/sign-in/email" && typeof ctx.body?.email === "string") {
          const limit=await consumeRateLimit(ctx.body.email.trim().toLowerCase(),"account-login",10,60);
          if(!limit.allowed)throw new APIError("TOO_MANY_REQUESTS",{message:"Too many attempts. Please try again shortly."});
        }
        const password = ctx.path === "/sign-up/email" ? ctx.body?.password : ["/change-password", "/reset-password", "/set-password"].includes(ctx.path) ? ctx.body?.newPassword : undefined;
        if (typeof password === "string") {
          const error = passwordPolicyError(password);
          if (error) throw new APIError("BAD_REQUEST", { message: error, code: "PASSWORD_POLICY" });
        }
        if (ctx.path === "/sign-up/email" && typeof ctx.body?.email === "string") {
          const existing = await prisma.user.findFirst({
            where: { email: { equals: ctx.body.email, mode: "insensitive" } },
            select: { id: true },
          });
          if (existing) {
            throw new APIError("UNPROCESSABLE_ENTITY", {
              message: "An account with this email already exists. Sign in instead.",
              code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL",
            });
          }
        }
      }),
    },
    databaseHooks:{user:{create:{before:async(data)=>({data:{...data,...(data.financialAge!==undefined&&data.financialAge!==null?{financialYear:new Date().getUTCFullYear(),financialRevision:new Date().toISOString()+randomUUID()}:{})}})}}},
    user: { modelName: "user", additionalFields: {
      financialAge:{type:"number",required:false,input:true},
      financialEarnings:{type:"string",required:false,input:true},
      financialCurrency:{type:"string",required:false,input:true},
      financialYear:{type:"number",required:false,input:false},
      financialRevision:{type:"string",required:false,input:false},
      benchmark: {type:"string",required:false,input:true},
      portfolioName: {type:"string",required:false,input:true},
      locale: { type: "string", required: false, input: true },
      reportingCurrency: { type: "string", required: false, input: true },
      enabledCurrencies: { type: "string[]", required: false, input: true },
      riskFreeRate: { type: "number", required: false, input: true, transform: { output: value => Number(value) } },
    } },
    session: {
      modelName: "session",
      expiresIn: 90 * 24 * 60 * 60,
      updateAge: 24 * 60 * 60,


      cookieCache: { enabled: false },
    },
    account: { modelName: "authAccount" },
    verification: { modelName: "verification", storeInDatabase: true },


    rateLimit: { enabled: true, storage: "database", modelName: "rateLimit", customRules: { "/sign-up/email": { window: 60, max: 10 }, "/oauth2/register": { window: 60, max: 10 } } },
    advanced: { database: { generateId: "uuid" }, defaultCookieAttributes: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" } },
    telemetry: { enabled: false },

    disabledPaths: ["/token"],
    plugins: [
      jwt({ disableSettingJwtHeader: true,jwt:{definePayload:async({user})=>tokenUserProfile(user)} }),
      mcp({
        loginPage: "/entrar", consentPage: "/mcp/authorize", resource: mcpResource(),
        scopes: [PORTFOLIO_READ_SCOPE, PORTFOLIO_WRITE_SCOPE, ALL_PORTFOLIOS_SCOPE, "offline_access"],
        resources: [{ identifier: mcpResource(), name: "My Portfolio", allowedScopes: [PORTFOLIO_READ_SCOPE, PORTFOLIO_WRITE_SCOPE, ALL_PORTFOLIOS_SCOPE], accessTokenTtl: 900 }],
        grantTypes: ["authorization_code", "refresh_token"],
        postLogin:{page:"/mcp/authorize",shouldRedirect:()=>false,consentReferenceId:async({user,scopes})=>{
          if(scopes.includes(ALL_PORTFOLIOS_SCOPE))return user.id;
          let requested:string|undefined;try{requested=(await cookies()).get('portfolio-id')?.value;}catch{}
          return (await resolvePortfolioForUser(user.id,requested)).id;
        }},
        allowDynamicClientRegistration: true, allowUnauthenticatedClientRegistration: true,
        clientRegistrationDefaultApplicationType: "infer", clientRegistrationDefaultScopes: [PORTFOLIO_READ_SCOPE, PORTFOLIO_WRITE_SCOPE, ALL_PORTFOLIOS_SCOPE, "offline_access"],
        clientPrivileges: () => false, resourcePrivileges: () => false,
        extensions: [{ claims: { accessToken: async ({ user, client, referenceId }) => {
          if (!user?.id) throw new APIError("FORBIDDEN", { message: "A portfolio user is required." });
          const consent = await prisma.oauthConsent.findFirst({ where: { userId: user.id, clientId: client.clientId, referenceId:referenceId??user.id, scopes: { has: PORTFOLIO_READ_SCOPE }, resources: { has: mcpResource() } }, select: { id: true } });
          if (!consent) throw new APIError("FORBIDDEN", { message: "Portfolio access has not been authorized or was revoked." });
          return { portfolio_grant: consent.id };
        } } }],
      }),
      cimd({ fetchClientMetadataResource, metadataProfile: "mcp-2026-07-28" }),
      nextCookies(),
    ],
  });
}

type Auth = ReturnType<typeof createAuth>;

const authRevision = Symbol("portfolio-auth-config");
const globalForAuth = globalThis as unknown as { auth?: Auth; revision?: symbol; client?: ReturnType<typeof getPrismaClient> };


export function getAuth(): Auth {
  const client = getPrismaClient();
  if (!globalForAuth.auth || globalForAuth.revision !== authRevision || globalForAuth.client !== client) { globalForAuth.auth = createAuth(); globalForAuth.revision = authRevision; globalForAuth.client = client; }
  return globalForAuth.auth;
}
