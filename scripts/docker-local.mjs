import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { parse } from "dotenv";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const envFile = path.join(root, ".env.docker");

// Only the dedicated loopback database can be used by these commands.
export function validateDockerEnvironment(env) {
  const url = new URL(env.DATABASE_URL);
  if (url.protocol !== "postgresql:" || url.hostname !== "127.0.0.1" ||
      url.port !== env.POSTGRES_PORT || url.pathname !== `/${env.POSTGRES_DB}` ||
      decodeURIComponent(url.username) !== env.POSTGRES_USER ||
      decodeURIComponent(url.password) !== env.POSTGRES_PASSWORD ||
      !/^\d+$/.test(env.POSTGRES_PORT) || Number(env.POSTGRES_PORT) < 1024 || Number(env.POSTGRES_PORT) > 65535 ||
      !/^[a-zA-Z0-9_]+$/.test(env.POSTGRES_USER) || !/^[a-zA-Z0-9_]+$/.test(env.POSTGRES_DB) ||
      !env.POSTGRES_PASSWORD || [...url.searchParams].some(([key,value]) => key !== "schema" || value !== "public")) {
    throw new Error("Docker configuration must target the dedicated local PostgreSQL database.");
  }
  return env;
}

function run(binary, args, env = process.env) {
  const result = spawnSync(binary, args, { cwd: root, env, stdio: "inherit" });
  if (result.error) throw new Error(binary === "docker" ? "Install and open Docker Desktop first. No remote database was accessed." : `Could not start ${binary}.`);
  if (result.status !== 0) throw new Error(`Command failed (${result.status ?? "interrupted"}). No remote fallback was attempted.`);
}

export function main(command = "help") {
  if (!["prepare", "up", "stop", "status", "migrate", "start", "demo"].includes(command)) {
    console.info("Usage: ./scripts/docker-local.sh prepare|up|stop|status|migrate|start|demo");
    return;
  }
  if (!existsSync(envFile)) {
    const password = randomBytes(24).toString("hex");
    writeFileSync(envFile, `# Private Docker-only development configuration.\nPOSTGRES_DB=portfolio_local\nPOSTGRES_USER=portfolio_local\nPOSTGRES_PASSWORD=${password}\nPOSTGRES_PORT=5433\nDATABASE_URL=postgresql://portfolio_local:${password}@127.0.0.1:5433/portfolio_local?schema=public\n`, { flag: "wx", mode: 0o600 });
  }
  const config = validateDockerEnvironment(parse(readFileSync(envFile)));
  if (command === "prepare") {
    console.info("Docker configuration prepared in ignored .env.docker. Existing environment files are unchanged.");
    return;
  }
  const localEnv = { ...process.env, ...config, PORTFOLIO_TEST_DIST_DIR: ".next-docker", PORTFOLIO_DEV_BUNDLER: "turbopack" };
  const compose = ["compose", "--project-name", "portfolio-local", "--env-file", envFile, "--file", path.join(root, "compose.yaml")];
  if (command === "stop") return run("docker", [...compose, "stop", "postgres"], localEnv);
  if (command === "status") return run("docker", [...compose, "ps"], localEnv);
  run("docker", [...compose, "up", "--detach", "--wait", "postgres"], localEnv);
  if (command === "migrate" || command === "demo") {
    // Explicit, additive migration deploy; never reset or seed a portfolio.
    run(process.execPath, [path.join(root, "node_modules/prisma/build/index.js"), "migrate", "deploy"], localEnv);
  }
  if (command === "demo") {
    run(process.execPath, ["--import", "tsx", path.join(root, "scripts/seed-local-demo.ts")], localEnv);
    run(process.execPath, ["--import", "tsx", path.join(root, "scripts/complete-local-demo.ts")], localEnv);
  }
  if (command === "start") {
    run("docker", [...compose, "exec", "-T", "postgres", "psql", "--username", config.POSTGRES_USER, "--dbname", config.POSTGRES_DB,
      "--set", "ON_ERROR_STOP=1", "--command", 'SELECT 1 FROM "_prisma_migrations" LIMIT 1;'], localEnv);
    run("bash", [path.join(root, "scripts/start-local.sh")], localEnv);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(process.argv[2]); }
  catch (error) { console.error(error instanceof Error ? error.message : "Local Docker command failed."); process.exitCode = 1; }
}
