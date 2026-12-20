import { fetchAuthSession } from 'aws-amplify/auth';
import outputs from '../amplify_outputs.json';
import { jingleReply, type HelpContext } from '../amplify/functions/santa-api/faq';

export type { HelpContext };

type Outputs = { custom?: { API?: Record<string, { endpoint: string }> } };
const endpoint = ((outputs as Outputs).custom?.API?.['secret-santa-sorted']?.endpoint ?? '').replace(/\/$/, '');

export interface GroupSummary {
  id: string;
  name: string;
  status: 'open' | 'drawn';
  exchangeDate: string;
  budget: number;
  currency: string;
  isOrganizer: boolean;
}

export interface MemberSummary {
  userId: string;
  name: string;
  city: string;
  status: 'active' | 'dropped';
  hasWishlist: boolean;
  isOrganizer: boolean;
}

import type { AvatarLook } from '../amplify/functions/santa-api/avatar';
export type { AvatarLook };

export interface Profile {
  userId: string;
  name: string;
  city: string;
  avatar: AvatarLook;
}

export interface MyStats {
  points: number;
  exchanges: number;
  gifts: number;
  pledges: number;
  organised: number;
  level: string;
}

export interface MailItem {
  id: string;
  kind: 'todo' | 'match' | 'changed' | 'incoming' | 'reveal';
  groupId: string;
  groupName: string;
  text: string;
  at: string;
}

export interface HomeData {
  profile: Profile | null;
  stats: MyStats;
  groups: (GroupSummary & { hasWishlist: boolean; active: boolean })[];
  mail: MailItem[];
}

export type CommentView = { id: string; name: string; text: string; createdAt: string; mine: boolean; canDelete: boolean; reported: boolean };

/** Cheers, comments and reports, the same on deeds, pledges and thank-you notes. */
export type SocialView = { cheers: number; cheered: boolean; reported: boolean; comments: CommentView[] };

export type SocialAction =
  | { action: 'cheer'; on: boolean }
  | { action: 'comment'; text: string }
  | { action: 'deleteComment'; commentId: string }
  | { action: 'reportComment'; commentId: string }
  | { action: 'report' }
  | { action: 'delete' };

export type ThanksNote = SocialView & { id: string; createdAt: string; from: string; fromCity: string; to: string; text: string; fromMe: boolean; toMe: boolean };

export type DeedPost = SocialView & {
  id: string;
  createdAt: string;
  name: string;
  city: string;
  avatar?: unknown;
  kind: 'deed' | 'memory';
  text: string;
  photoKey?: string;
  mine: boolean;
  fromStocking?: boolean;
};

export interface BoardRow {
  rank: number;
  userId: string;
  name: string;
  city: string;
  avatar: AvatarLook;
  points: number;
  exchanges: number;
  gifts: number;
  pledges: number;
  level: string;
  isMe: boolean;
}

export type WorldHandover = SocialView & { id: string; name: string; city: string; item: PledgeItem; qty: number; createdAt: string; proofKey: string | null; mine: boolean };
export type WorldKindness = { cause: string; goal: number; total: number; totals: Partial<Record<PledgeItem, number>>; cities: string[]; recent: WorldHandover[] };
export type GiftPost = GroupView['posts'][number];

export type KindRow = BoardRow & { deeds: number; kindness: number };
export type CityRow = { rank: number; city: string; points: number; players: number; kindness: number };
export type Leaderboard = { top: BoardRow[]; me: BoardRow | null; players: number; kind: KindRow[]; kindMe: KindRow | null; cities: CityRow[] };

export type PledgeItem = 'blanket' | 'sweater' | 'socks' | 'meal' | 'books' | 'toy';

export interface GroupView {
  revealDay: boolean;
  reveal: { giver: string; receiver: string }[];
  posts: (SocialView & { id: string; from: string; fromCity: string; to: string; toCity: string; photoKey: string | null; caption: string; createdAt: string; mine: boolean })[];
  kindness: {
    cause: string | null;
    goal: number | null;
    total: number;
    promised: number;
    totals: Partial<Record<PledgeItem, number>>;
    cities: string[];
    recent: (SocialView & { id: string; name: string; city: string; item: PledgeItem; qty: number; createdAt: string; proofKey: string | null; mine: boolean })[];
    thanks: ThanksNote[];
  };
  group: {
    id: string;
    name: string;
    budget: number;
    currency: string;
    exchangeDate: string;
    inviteCode: string;
    status: 'open' | 'drawn';
    drawnAt: string | null;
  };
  isOrganizer: boolean;
  me: { userId: string; name: string; city: string; wishlist: string[]; deliveryNote: string; status: string };
  members: MemberSummary[];
  exclusions: { giver: string; receiver: string; giverName: string; receiverName: string }[];
  myMatch: null | {
    name: string;
    city: string;
    wishlist: string[];
    deliveryNote: string;
    letterHidden?: boolean;
    changedAt: string | null;
    shippedAt: string | null;
    openedAt: string | null;
    proofKey: string | null;
  };
  mySanta: null | { shippedAt: string | null; name: string | null; proofKey: string | null };
}

export class ApiError extends Error {}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const session = await fetchAuthSession();
  const token = session.tokens?.idToken?.toString();
  if (!token) throw new ApiError('Please sign in again.');
  const res = await fetch(`${endpoint}${path}`, {
    method,
    headers: { Authorization: token, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data?.message ?? `Request failed (${res.status})`);
  return data as T;
}

export const api = {
  myGroups: () => call<GroupSummary[]>('GET', '/groups'),
  createGroup: (body: {
    name: string;
    budget: number;
    currency: string;
    exchangeDate: string;
    me: { name: string; city: string };
    kindness?: { cause: string; goal: number };
  }) => call<{ groupId: string; inviteCode: string }>('POST', '/groups', body),
  join: (body: { code: string; name: string; city: string }) => call<{ groupId: string }>('POST', '/join', body),
  group: (id: string) => call<GroupView>('GET', `/groups/${id}`),
  updateMe: (id: string, body: { name?: string; city?: string; wishlist?: string[]; deliveryNote?: string }) =>
    call('PUT', `/groups/${id}/me`, body),
  addExclusion: (id: string, body: { giver: string; receiver: string; mutual: boolean }) =>
    call('POST', `/groups/${id}/exclusions`, body),
  removeExclusion: (id: string, body: { giver: string; receiver: string; mutual: boolean }) =>
    call('POST', `/groups/${id}/exclusions/remove`, body),
  draw: (id: string) =>
    call<{ ok: true; matched: number } | { ok: false; reason: string; blockedNames: string[] }>(
      'POST',
      `/groups/${id}/draw`,
    ),
  dropout: (id: string, userId?: string) =>
    call<{ ok: true; changed: number; strategy: 'none' | 'splice' | 'reroute' | 'redraw' }>(
      'POST',
      `/groups/${id}/dropout`,
      { userId },
    ),
  shipped: (id: string, body: { shipped: boolean; photoKey?: string; caption?: string }) =>
    call<{ ok: true; points: number }>('POST', `/groups/${id}/shipped`, body),
  opened: (id: string) => call('POST', `/groups/${id}/opened`),
  home: () => call<HomeData>('GET', '/home'),
  me: () => call<{ profile: Profile | null; stats: MyStats }>('GET', '/me'),
  saveMe: (body: { name: string; city: string; avatar: AvatarLook }) => call<{ profile: Profile; stats: MyStats }>('PUT', '/me', body),
  deeds: () => call<{ deeds: DeedPost[]; totalDeeds: number }>('GET', '/deeds'),
  postDeed: (body: { kind: 'deed' | 'memory'; text: string; photoKey?: string }) => call<{ ok: true; points: number; id: string }>('POST', '/deeds', body),
  reportDeed: (id: string, createdAt: string) => call<{ ok: true; hidden: boolean }>('POST', '/deeds/report', { id, createdAt }),
  cheerDeed: (id: string, createdAt: string) => call<{ ok: true; cheers: number }>('POST', '/deeds/cheer', { id, createdAt }),
  leaderboard: () => call<Leaderboard>('GET', '/leaderboard'),
  deedAct: (id: string, createdAt: string, act: SocialAction) => call<{ ok: true; deleted?: boolean }>('POST', '/deeds/act', { id, createdAt, ...act }),
  kindnessAct: (groupId: string, type: 'pledge' | 'thanks', id: string, act: SocialAction) =>
    call<{ ok: true; deleted?: boolean }>('POST', `/groups/${groupId}/kindness/act`, { type, id, ...act }),
  postAct: (groupId: string, id: string, act: SocialAction) => call<{ ok: true; deleted?: boolean }>('POST', `/groups/${groupId}/posts/act`, { id, ...act }),
  worldKindness: () => call<WorldKindness>('GET', '/kindness'),
  worldPledge: (body: { item: PledgeItem; qty: number; photoKey: string }) => call<{ ok: true; points: number }>('POST', '/kindness', body),
  worldKindnessAct: (id: string, act: SocialAction) => call<{ ok: true }>('POST', '/kindness/act', { id, ...act }),
  giftWall: () => call<{ posts: GiftPost[] }>('GET', '/giftwall'),
  giftWallAct: (id: string, act: SocialAction) => call<{ ok: true }>('POST', '/giftwall/act', { id, ...act }),
  thank: (groupId: string, to: string, text: string) => call<{ ok: true; id: string }>('POST', `/groups/${groupId}/thanks`, { to, text }),
  setKindness: (id: string, body: { cause: string; goal: number } | null) => call('PUT', `/groups/${id}/kindness`, body ?? {}),
  pledge: (id: string, body: { item: PledgeItem; qty: number; photoKey: string }) => call<{ ok: true; points: number }>('POST', `/groups/${id}/pledges`, body),
  deliverPledge: (id: string, pledgeId: string, photoKey: string) => call<{ ok: true; points: number }>('POST', `/groups/${id}/pledges/${pledgeId}/delivered`, { photoKey }),
};

/** Ask Jingle (Amazon Bedrock behind the public /help route), saying where the answer came from. */
export async function askJingleWithSource(
  messages: { role: 'user' | 'assistant'; text: string }[],
  context?: HelpContext,
): Promise<{ reply: string; source: 'bedrock' | 'faq' }> {
  const offline = () => ({ reply: jingleReply(messages, context), source: 'faq' as const });
  if (!endpoint) return offline();
  try {
    const res = await fetch(`${endpoint}/help`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages, context }),
    });
    if (!res.ok) throw new Error(String(res.status));
    const data = await res.json();
    return data.reply ? { reply: data.reply, source: data.source === 'bedrock' ? 'bedrock' : 'faq' } : offline();
  } catch {
    return offline();
  }
}

export async function askJingle(messages: { role: 'user' | 'assistant'; text: string }[], context?: HelpContext): Promise<string> {
  return (await askJingleWithSource(messages, context)).reply;
}
