/** Rebasis environment configuration. */
export function normalizeEnv(env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  return env;
}

normalizeEnv();
