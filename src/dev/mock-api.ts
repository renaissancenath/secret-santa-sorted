/**
 * Local preview with no AWS account: runs the real Lambda business logic
 * (SantaService + draw engine) in the browser against an in-memory store.
 * Start it with `npm run dev:mock`. The deployed app never loads this file.
 */
import { SantaService, HttpError } from '../../amplify/functions/santa-api/service';
import { MemoryStore } from '../../amplify/functions/santa-api/store';
import type { GroupSummary, GroupView, HelpContext } from '../api';
import { faqAnswer } from '../../amplify/functions/santa-api/faq';

export class ApiError extends Error {}

const store = new MemoryStore();
const service = new SantaService(store);

export const mockUsers = [
  { id: 'u-riya', name: 'Riya', city: 'Pune' },
  { id: 'u-arjun', name: 'Arjun', city: 'Bengaluru' },
  { id: 'u-meera', name: 'Meera', city: 'Delhi' },
  { id: 'u-kabir', name: 'Kabir', city: 'Mumbai' },
  { id: 'u-sana', name: 'Sana', city: 'Kolkata' },
];

export const currentUser = () => {
  const id = localStorage.getItem('mockUser') ?? mockUsers[0].id;
  return mockUsers.find((u) => u.id === id) ?? mockUsers[0];
};

const ready = (async () => {
  const { groupId, inviteCode } = await service.createGroup(mockUsers[0], {
    name: 'Hostel Wing B reunion',
    budget: 800,
    currency: 'INR',
    exchangeDate: '2026-12-25',
    me: mockUsers[0],
    kindness: { cause: 'Winter kits for the night shelter near each of us', goal: 30 },
  });
  for (const u of mockUsers.slice(1)) await service.joinGroup(u, { code: inviteCode, ...u });
  await service.updateMe(mockUsers[2], groupId, {
    wishlist: ['Woolly socks (size M)', 'A thriller you loved this year', 'Dark chocolate, the bitter kind'],
    deliveryNote: 'Flat 4B, Green Park, New Delhi 110016',
  });
  await service.addExclusion(mockUsers[0], groupId, { giver: 'u-arjun', receiver: 'u-meera', mutual: true });
  await service.pledge(mockUsers[2], groupId, { item: 'blanket', qty: 2 });
  await service.pledge(mockUsers[3], groupId, { item: 'meal', qty: 5 });
  await service.pledge(mockUsers[1], groupId, { item: 'socks', qty: 4 });
  const snapshot = localStorage.getItem('mockStore');
  if (snapshot) restore(snapshot);
})();

function persist() {
  const dump = (m: Map<string, unknown>) =>
    [...m.entries()].map(([k, v]) => [k, v instanceof Map ? [...v.entries()] : v]);
  localStorage.setItem(
    'mockStore',
    JSON.stringify({
      groups: dump(store.groups), members: dump(store.members), exclusions: dump(store.exclusions),
      assignments: dump(store.assignments), invites: dump(store.invites), userGroups: dump(store.userGroups), pledges: dump(store.pledges),
    }),
  );
}
function restore(json: string) {
  const s = JSON.parse(json);
  const nested = (rows: [string, [string, unknown][]][]) => new Map(rows.map(([k, v]) => [k, new Map(v)]));
  store.groups = new Map(s.groups);
  store.invites = new Map(s.invites);
  store.members = nested(s.members) as typeof store.members;
  store.exclusions = nested(s.exclusions) as typeof store.exclusions;
  store.assignments = nested(s.assignments) as typeof store.assignments;
  store.userGroups = nested(s.userGroups) as typeof store.userGroups;
  store.pledges = nested(s.pledges ?? []) as typeof store.pledges;
}

async function call<T>(fn: () => Promise<T>): Promise<T> {
  await ready;
  try {
    const out = structuredClone(await fn());
    persist();
    return out;
  } catch (e) {
    if (e instanceof HttpError) throw new ApiError(e.message);
    throw e;
  }
}

const me = () => currentUser();

export const api = {
  myGroups: () => call<GroupSummary[]>(() => service.listMyGroups(me())),
  createGroup: (b: any) => call(() => service.createGroup(me(), b)),
  join: (b: any) => call(() => service.joinGroup(me(), b)),
  group: (id: string) => call(() => service.getGroupView(me(), id) as Promise<GroupView>),
  updateMe: (id: string, b: any) => call(() => service.updateMe(me(), id, b)),
  addExclusion: (id: string, b: any) => call(() => service.addExclusion(me(), id, b)),
  removeExclusion: (id: string, b: any) => call(() => service.removeExclusion(me(), id, b)),
  draw: (id: string) => call(() => service.runDraw(me(), id) as Promise<any>),
  dropout: (id: string, userId?: string) => call(() => service.dropOut(me(), id, { userId }) as Promise<any>),
  shipped: (id: string, shipped: boolean) => call(() => service.markShipped(me(), id, { shipped })),
  setKindness: (id: string, b: any) => call(() => service.setKindness(me(), id, b)),
  pledge: (id: string, b: any) => call(() => service.pledge(me(), id, b)),
};

export async function askJingle(messages: { role: string; text: string }[], context?: HelpContext) {
  await new Promise((r) => setTimeout(r, 600));
  return faqAnswer(messages[messages.length - 1]?.text ?? '', context);
}
