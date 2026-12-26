/**
 * Rebasis env names, with a transition fallback: any REBASIS_* variable
 * falls back to its pre-rename LOSSBOOK_* equivalent until Railway vars
 * are migrated. New name always wins.
 */
export function normalizeEnv(env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  for (const key of Object.keys(env)) {
    if (key.startsWith("LOSSBOOK_")) {
      const next = `REBASIS_${key.slice("LOSSBOOK_".length)}`;
      if (env[next] === undefined) env[next] = env[key];
    }
  }
  return env;
}

normalizeEnv();
