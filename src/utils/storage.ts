import { createClient } from '@supabase/supabase-js';
import { AppState, SyncConfig } from '../types';

const STORAGE_KEY = 'exam_commander_state_v1';

export const COURSE_PALETTE = [
  '#1E3A5F', // Prussian Navy
  '#B85D3B', // Terracotta Copper
  '#1F7A5A', // Deep Pine
  '#6B4E71', // Muted Plum
  '#8C6D2E', // Brass Ochre
];

export function createInitialState(): AppState {
  // Clean 3-course skeleton matching the user's real finals schedule (12.25, 1.11, 1.12),
  // kept empty so the user can import each course cleanly at their own pace.
  return {
    courses: [
      {
        id: 'course_dec25',
        name: '金属工艺学Ⅱ',
        examDate: '2026-12-25',
        color: COURSE_PALETTE[0],
        priorityMode: 'primary',
        round2Days: 2,
        topics: [],
      },
      {
        id: 'course_jan11',
        name: '期末科目二（可改名）',
        examDate: '2027-01-11',
        color: COURSE_PALETTE[1],
        priorityMode: 'secondary',
        round2Days: 3,
        topics: [],
      },
      {
        id: 'course_jan12',
        name: '期末科目三（可改名）',
        examDate: '2027-01-12',
        color: COURSE_PALETTE[2],
        priorityMode: 'secondary',
        round2Days: 3,
        topics: [],
      },
    ],
    daySettings: {
      '2026-12-26': 'rest', // Default rest day right after the Dec 25 exam (editable anytime)
    },
    defaultDailyHours: 6,
    syncConfig: {
      supabaseUrl: '',
      supabaseAnonKey: '',
      syncKey: 'my-finals-2026',
      autoSync: false,
    },
    updatedAt: new Date().toISOString(),
  };
}

export function loadLocalState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<AppState>;
    const base = createInitialState();
    return {
      courses: Array.isArray(parsed.courses) ? parsed.courses : base.courses,
      daySettings: parsed.daySettings && typeof parsed.daySettings === 'object' ? parsed.daySettings : base.daySettings,
      defaultDailyHours: typeof parsed.defaultDailyHours === 'number' ? parsed.defaultDailyHours : 6,
      syncConfig: {
        ...base.syncConfig,
        ...(parsed.syncConfig || {}),
      },
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch {
    return createInitialState();
  }
}

export function saveLocalState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.error('Failed to save local state:', err);
  }
}

export const SUPABASE_SETUP_SQL = `-- 在 Supabase SQL Editor 中运行一次即可支持电脑+平板实时同步
create table if not exists study_snapshots (
  sync_key text primary key,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

-- 允许自用密钥读写（个人自用轻量方案）
alter table study_snapshots enable row level security;
drop policy if exists "allow_all_for_self" on study_snapshots;
create policy "allow_all_for_self"
  on study_snapshots
  for all
  using (true)
  with check (true);
grant usage on schema public to anon, authenticated;
grant all on table public.study_snapshots to anon, authenticated;`;

function isValidSyncConfig(cfg: SyncConfig): boolean {
  return Boolean(cfg.supabaseUrl.trim() && cfg.supabaseAnonKey.trim() && cfg.syncKey.trim());
}

export async function pushStateToCloud(state: AppState): Promise<{ ok: boolean; message: string; syncedAt?: string }> {
  const cfg = state.syncConfig;
  if (!isValidSyncConfig(cfg)) {
    return { ok: false, message: '请先填写完整的 Supabase URL、Anon Key 和个人同步口令。' };
  }
  try {
    const client = createClient(cfg.supabaseUrl.trim(), cfg.supabaseAnonKey.trim());
    const now = new Date().toISOString();
    const { syncConfig: _omit, ...payloadToStore } = state;
    const { error } = await client.from('study_snapshots').upsert(
      {
        sync_key: cfg.syncKey.trim(),
        payload: { ...payloadToStore, updatedAt: now },
        updated_at: now,
      },
      { onConflict: 'sync_key' },
    );
    if (error) {
      return { ok: false, message: `上传失败：${error.message}` };
    }
    return { ok: true, message: '已同步至云端', syncedAt: now };
  } catch (err) {
    return { ok: false, message: `连接异常：${err instanceof Error ? err.message : String(err)}` };
  }
}

export async function pullStateFromCloud(
  current: AppState,
): Promise<{ ok: boolean; message: string; state?: AppState; remoteUpdatedAt?: string }> {
  const cfg = current.syncConfig;
  if (!isValidSyncConfig(cfg)) {
    return { ok: false, message: '请先填写完整的 Supabase URL、Anon Key 和个人同步口令。' };
  }
  try {
    const client = createClient(cfg.supabaseUrl.trim(), cfg.supabaseAnonKey.trim());
    const { data, error } = await client
      .from('study_snapshots')
      .select('payload, updated_at')
      .eq('sync_key', cfg.syncKey.trim())
      .maybeSingle();

    if (error) {
      return { ok: false, message: `拉取失败：${error.message}` };
    }
    if (!data || !data.payload) {
      return { ok: false, message: '云端尚无此同步口令的记录，可先在当前设备点击“上传到云端”。' };
    }
    const remote = data.payload as Partial<AppState>;
    const remoteUpdatedAt = data.updated_at || remote.updatedAt || new Date().toISOString();
    const merged: AppState = {
      courses: Array.isArray(remote.courses) ? remote.courses : current.courses,
      daySettings: remote.daySettings || current.daySettings,
      defaultDailyHours: typeof remote.defaultDailyHours === 'number' ? remote.defaultDailyHours : current.defaultDailyHours,
      syncConfig: {
        ...current.syncConfig,
        lastSyncedAt: remoteUpdatedAt,
      },
      updatedAt: remoteUpdatedAt,
    };
    return { ok: true, message: '已从云端拉取最新进度', state: merged, remoteUpdatedAt };
  } catch (err) {
    return { ok: false, message: `连接异常：${err instanceof Error ? err.message : String(err)}` };
  }
}
