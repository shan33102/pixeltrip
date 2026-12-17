import type { SupabaseClient, RealtimeChannel } from '@supabase/supabase-js';
import type { Trip } from '../types';
import { CLOUD_CONFIG } from './supabaseConfig';

export type TripRole = 'owner' | 'editor' | 'viewer';
export type InviteRole = 'editor' | 'viewer';

export interface CloudTripRow {
  id: string;
  owner_id: string;
  invite_code: string;
  invite_role: InviteRole;
  rev: number;
  data: Trip;
  updated_at: string;
}

export interface CloudTripBundle {
  trip: Trip;
  rev: number;
  inviteRole: InviteRole;
  memberId: string;
  role: TripRole;
  ownerId: string;
}

export interface PushResult {
  ok: boolean;
  rev?: number;
  latest?: CloudTripRow;
}

export interface JoinResult {
  trip: Trip;
  memberId: string;
  role: TripRole;
  rev: number;
  inviteRole: InviteRole;
  already: boolean;
}

export function isCloudConfigured(): boolean {
  return Boolean(CLOUD_CONFIG.url && CLOUD_CONFIG.anonKey && /^https:\/\//i.test(CLOUD_CONFIG.url));
}

let client: SupabaseClient | null = null;
let initPromise: Promise<{ client: SupabaseClient; userId: string }> | null = null;

/** 懒加载 Supabase 客户端 + 匿名登录（每个浏览器一个独立身份） */
export async function getCloud(): Promise<{ client: SupabaseClient; userId: string }> {
  if (!isCloudConfigured()) throw new Error('CLOUD_NOT_CONFIGURED');
  if (!initPromise) {
    initPromise = (async () => {
      // 按需加载 supabase-js，纯本地模式不会下载这段代码
      const { createClient } = await import('@supabase/supabase-js');
      const c = createClient(CLOUD_CONFIG.url, CLOUD_CONFIG.anonKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
      });
      const { data: sessionData, error: sessionError } = await c.auth.getSession();
      if (sessionError) throw sessionError;
      let session = sessionData.session;
      if (!session) {
        const { data, error } = await c.auth.signInAnonymously();
        if (error || !data.session) throw error || new Error('匿名登录失败');
        session = data.session;
      }
      client = c;
      return { client: c, userId: session.user.id };
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

const TRIP_COLUMNS = 'id, owner_id, invite_code, invite_role, rev, data, updated_at';

function normalizeRow(raw: unknown): CloudTripRow {
  const row = raw as CloudTripRow;
  return { ...row, rev: Number(row.rev), data: { ...row.data, inviteCode: row.invite_code } };
}

export function randomInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

/** 拉取「我」加入的全部旅程 */
export async function fetchMyTrips(): Promise<CloudTripBundle[]> {
  const { client: c, userId } = await getCloud();
  const { data, error } = await c
    .from('trip_members')
    .select(`member_id, role, trips!inner(${TRIP_COLUMNS})`)
    .eq('user_id', userId);
  if (error) throw error;
  const rows = (data || []) as unknown as Array<{
    member_id: string;
    role: TripRole;
    trips: CloudTripRow | CloudTripRow[];
  }>;
  const out: CloudTripBundle[] = [];
  for (const row of rows) {
    const t = Array.isArray(row.trips) ? row.trips[0] : row.trips;
    if (!t) continue;
    const normalized = normalizeRow(t);
    out.push({
      trip: normalized.data,
      rev: normalized.rev,
      inviteRole: normalized.invite_role,
      memberId: row.member_id,
      role: row.role,
      ownerId: normalized.owner_id,
    });
  }
  // 最近创建的排在后面，保持与本地一致的顺序
  out.sort((a, b) => a.trip.createdAt.localeCompare(b.trip.createdAt));
  return out;
}

/** 在云端新建旅程（自动处理邀请码重复） */
export async function createTripRemote(trip: Trip, ownerMemberId: string): Promise<{ trip: Trip; rev: number }> {
  const { client: c, userId } = await getCloud();
  let code = (trip.inviteCode || randomInviteCode()).toUpperCase();
  for (let attempt = 0; attempt < 6; attempt++) {
    const payload: Trip = { ...trip, inviteCode: code };
    const { error } = await c.from('trips').insert({
      id: trip.id,
      owner_id: userId,
      invite_code: code,
      invite_role: 'editor',
      rev: 1,
      data: payload,
    });
    if (!error) {
      const { error: memberError } = await c.from('trip_members').insert({
        trip_id: trip.id,
        user_id: userId,
        member_id: ownerMemberId,
        role: 'owner',
      });
      if (memberError) throw memberError;
      return { trip: payload, rev: 1 };
    }
    if ((error as { code?: string }).code === '23505' && attempt < 5) {
      code = randomInviteCode();
      continue;
    }
    throw error;
  }
  throw new Error('邀请码生成失败，请重试');
}

export async function fetchTripRemote(tripId: string): Promise<CloudTripRow | null> {
  const { client: c } = await getCloud();
  const { data, error } = await c.from('trips').select(TRIP_COLUMNS).eq('id', tripId).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return normalizeRow(data);
}

/**
 * 乐观并发保存：只有云端 rev 仍等于 baseRev 才写入。
 * 返回 ok=false + latest 时，说明期间有别人改过，需要以云端为准或二次处理。
 */
export async function pushTripRemote(trip: Trip, baseRev: number): Promise<PushResult> {
  const { client: c } = await getCloud();
  const nextRev = baseRev + 1;
  const { data, error } = await c
    .from('trips')
    .update({ data: trip, rev: nextRev, updated_at: new Date().toISOString() })
    .eq('id', trip.id)
    .eq('rev', baseRev)
    .select(TRIP_COLUMNS)
    .maybeSingle();
  if (error) throw error;
  if (data) return { ok: true, rev: Number((data as CloudTripRow).rev) };
  const latest = await fetchTripRemote(trip.id);
  return { ok: false, latest: latest || undefined };
}

/** 通过邀请码加入（已是成员则直接返回） */
export async function joinTripByCode(
  code: string,
  profile: { name: string; color: string; face: number; memberId: string },
): Promise<JoinResult> {
  const { client: c } = await getCloud();
  const { data, error } = await c.rpc('join_trip_by_code', {
    code,
    p_name: profile.name,
    p_member_id: profile.memberId,
    p_color: profile.color,
    p_face: profile.face,
  });
  if (error) throw error;
  const res = data as {
    trip: Trip;
    member_id: string;
    role: TripRole;
    rev: number;
    invite_role: InviteRole;
    already: boolean;
  };
  return {
    trip: res.trip,
    memberId: res.member_id,
    role: res.role,
    rev: Number(res.rev),
    inviteRole: res.invite_role,
    already: Boolean(res.already),
  };
}

export async function setInviteRoleRemote(tripId: string, role: InviteRole): Promise<InviteRole> {
  const { client: c } = await getCloud();
  const { data, error } = await c.rpc('set_invite_role', { p_trip_id: tripId, p_role: role });
  if (error) throw error;
  return data === 'viewer' ? 'viewer' : 'editor';
}

/** 把压缩后的拍立得上传到 Supabase Storage，返回公开访问 URL */
export async function uploadTripPhoto(tripId: string, dataUrl: string): Promise<string> {
  const { client: c } = await getCloud();
  const blob = await (await fetch(dataUrl)).blob();
  const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
  const rand = Math.random().toString(36).slice(2, 8);
  const path = `${tripId}/${Date.now().toString(36)}-${rand}.${ext}`;
  const { error } = await c.storage.from('trip-photos').upload(path, blob, {
    contentType: blob.type || 'image/jpeg',
    upsert: false,
  });
  if (error) throw error;
  const { data } = c.storage.from('trip-photos').getPublicUrl(path);
  return data.publicUrl;
}

export interface TripRealtimeHandlers {
  onTrip: (row: CloudTripRow) => void;
  onPresence?: (memberIds: string[]) => void;
}

/** 订阅某段旅程的实时更新 + 在线成员（Presence） */
export function subscribeTrip(
  tripId: string,
  meta: { memberId: string; name: string },
  handlers: TripRealtimeHandlers,
): () => void {
  if (!client) return () => {};
  const c = client;
  const channel: RealtimeChannel = c
    .channel(`trip-room:${tripId}`, { config: { presence: { key: meta.memberId } } })
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'trips', filter: `id=eq.${tripId}` },
      (payload) => {
        const row = payload.new as CloudTripRow;
        if (!row || !row.data) return;
        handlers.onTrip(normalizeRow(row));
      },
    )
    .on('presence', { event: 'sync' }, () => {
      if (!handlers.onPresence) return;
      const state = channel.presenceState() as Record<string, Array<{ member_id?: string }>>;
      const ids = new Set<string>();
      Object.values(state).forEach((list) => list.forEach((p) => p.member_id && ids.add(p.member_id)));
      handlers.onPresence(Array.from(ids));
    })
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        void channel.track({ member_id: meta.memberId, name: meta.name, online_at: new Date().toISOString() });
      }
    });
  return () => {
    void c.removeChannel(channel);
  };
}
