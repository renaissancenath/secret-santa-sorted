import { fetchAuthSession } from 'aws-amplify/auth';
import outputs from '../amplify_outputs.json';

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

export interface GroupView {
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
    changedAt: string | null;
    shippedAt: string | null;
  };
  mySanta: null | { shippedAt: string | null };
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
  shipped: (id: string, shipped: boolean) => call('POST', `/groups/${id}/shipped`, { shipped }),
};
