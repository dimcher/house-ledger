export type Bindings = {
  DB: D1Database;
  RECEIPTS: KVNamespace;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  OWNER_EMAIL?: string;
  SESSION_SECRET?: string;
  LOCAL_USER?: string;
  ANTHROPIC_API_KEY?: string;
};

export type AppEnv = { Bindings: Bindings; Variables: { userEmail: string } };
