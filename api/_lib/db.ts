import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
import { seed } from '../../shared/core/model.mjs';

export interface WorkspaceSnapshot {
  state: Record<string, unknown>;
  revision: number;
  updatedAt: string;
  storage: 'neon' | 'memory';
}

const DEFAULT_WORKSPACE_ID = 'lima-sjl-demo';

// Respaldo en memoria unicamente para desarrollo local sin DATABASE_URL configurado
let memoryStore: {
  state: Record<string, unknown>;
  revision: number;
  updatedAt: string;
} | null = null;

function getConnectionString(): string {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
}

function getSql() {
  const conn = getConnectionString();
  if (!conn) return null;
  return neon(conn);
}

let schemaInitialized = false;

async function ensureSchema(sql: NeonQueryFunction<false, false>) {
  if (schemaInitialized) return;
  await sql`
    CREATE TABLE IF NOT EXISTS logitrack_workspaces (
      workspace_id TEXT PRIMARY KEY,
      state_json JSONB NOT NULL,
      revision INTEGER NOT NULL DEFAULT 1,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS logitrack_events (
      id SERIAL PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      action TEXT NOT NULL,
      summary TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  schemaInitialized = true;
}

function normalizeIso(val: unknown): string {
  if (!val) return new Date().toISOString();
  const d = val instanceof Date ? val : new Date(String(val));
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

export async function getWorkspaceHealth(): Promise<{
  ok: boolean;
  storage: 'neon' | 'memory';
  revision: number;
  updatedAt: string;
}> {
  const sql = getSql();
  if (!sql) {
    if (!memoryStore) {
      memoryStore = { state: seed(), revision: 1, updatedAt: new Date().toISOString() };
    }
    return {
      ok: true,
      storage: 'memory',
      revision: memoryStore.revision,
      updatedAt: memoryStore.updatedAt
    };
  }

  await ensureSchema(sql);
  const rows = (await sql`
    SELECT revision, updated_at
    FROM logitrack_workspaces
    WHERE workspace_id = ${DEFAULT_WORKSPACE_ID}
    LIMIT 1
  `) as Array<{ revision: number; updated_at: string | Date }>;

  if (rows.length === 0) {
    const seeded = await getWorkspaceState();
    return {
      ok: true,
      storage: seeded.storage,
      revision: seeded.revision,
      updatedAt: seeded.updatedAt
    };
  }

  return {
    ok: true,
    storage: 'neon',
    revision: Number(rows[0].revision || 1),
    updatedAt: normalizeIso(rows[0].updated_at)
  };
}

export async function getWorkspaceState(): Promise<WorkspaceSnapshot> {
  const sql = getSql();
  if (!sql) {
    if (!memoryStore) {
      memoryStore = { state: seed(), revision: 1, updatedAt: new Date().toISOString() };
    }
    return {
      state: memoryStore.state,
      revision: memoryStore.revision,
      updatedAt: memoryStore.updatedAt,
      storage: 'memory'
    };
  }

  await ensureSchema(sql);
  const existing = (await sql`
    SELECT state_json, revision, updated_at
    FROM logitrack_workspaces
    WHERE workspace_id = ${DEFAULT_WORKSPACE_ID}
    LIMIT 1
  `) as Array<{
    state_json: Record<string, unknown>;
    revision: number;
    updated_at: string | Date;
  }>;

  if (existing.length > 0) {
    return {
      state: existing[0].state_json,
      revision: Number(existing[0].revision || 1),
      updatedAt: normalizeIso(existing[0].updated_at),
      storage: 'neon'
    };
  }

  const initialState = seed() as Record<string, unknown>;
  const jsonText = JSON.stringify(initialState);
  const inserted = (await sql`
    INSERT INTO logitrack_workspaces (workspace_id, state_json, revision, updated_at)
    VALUES (${DEFAULT_WORKSPACE_ID}, ${jsonText}::jsonb, 1, NOW())
    ON CONFLICT (workspace_id) DO UPDATE
      SET workspace_id = EXCLUDED.workspace_id
    RETURNING state_json, revision, updated_at
  `) as Array<{
    state_json: Record<string, unknown>;
    revision: number;
    updated_at: string | Date;
  }>;

  await sql`
    INSERT INTO logitrack_events (workspace_id, action, summary)
    VALUES (${DEFAULT_WORKSPACE_ID}, 'seed', 'Inicialización de jornada base Lima SJL')
  `;

  return {
    state: inserted[0]?.state_json || initialState,
    revision: Number(inserted[0]?.revision || 1),
    updatedAt: normalizeIso(inserted[0]?.updated_at),
    storage: 'neon'
  };
}

export async function saveWorkspaceState(
  nextState: Record<string, unknown>,
  action = 'sync',
  summary = 'Actualización operativa'
): Promise<WorkspaceSnapshot> {
  const sql = getSql();
  if (!sql) {
    const rev = (memoryStore?.revision || 0) + 1;
    const now = new Date().toISOString();
    memoryStore = { state: nextState, revision: rev, updatedAt: now };
    return { state: nextState, revision: rev, updatedAt: now, storage: 'memory' };
  }

  await ensureSchema(sql);
  const jsonText = JSON.stringify(nextState);
  const updated = (await sql`
    INSERT INTO logitrack_workspaces (workspace_id, state_json, revision, updated_at)
    VALUES (${DEFAULT_WORKSPACE_ID}, ${jsonText}::jsonb, 1, NOW())
    ON CONFLICT (workspace_id) DO UPDATE
      SET state_json = ${jsonText}::jsonb,
          revision = logitrack_workspaces.revision + 1,
          updated_at = NOW()
    RETURNING state_json, revision, updated_at
  `) as Array<{
    state_json: Record<string, unknown>;
    revision: number;
    updated_at: string | Date;
  }>;

  await sql`
    INSERT INTO logitrack_events (workspace_id, action, summary)
    VALUES (${DEFAULT_WORKSPACE_ID}, ${action.slice(0, 64)}, ${summary.slice(0, 220)})
  `;

  return {
    state: updated[0]?.state_json || nextState,
    revision: Number(updated[0]?.revision || 1),
    updatedAt: normalizeIso(updated[0]?.updated_at),
    storage: 'neon'
  };
}

export async function resetWorkspaceState(): Promise<WorkspaceSnapshot> {
  const fresh = seed() as Record<string, unknown>;
  return saveWorkspaceState(fresh, 'reset', 'Jornada reiniciada al estado inicial');
}
