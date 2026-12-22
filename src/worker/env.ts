export type Bindings = {
  DB: D1Database;
  RECEIPTS: KVNamespace;
  ACCESS_TEAM_DOMAIN: string;
  ACCESS_AUD: string;
  LOCAL_USER?: string;
  ANTHROPIC_API_KEY?: string;
};

export type AppEnv = { Bindings: Bindings; Variables: { userEmail: string } };
