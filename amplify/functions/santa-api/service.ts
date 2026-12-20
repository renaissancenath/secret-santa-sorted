/**
 * Business rules for Secret Santa, Sorted. Every request is made as a signed-in
 * Cognito user, and this layer decides what that user may see:
 *
 * - Everyone in a group sees names, cities and who has written a wishlist.
 * - Only you see your own wishlist and delivery note... and your Secret Santa does.
 * - Only you see who you are buying for. The organiser runs the draw but never sees it.
 */
import { randomInt, randomUUID } from 'node:crypto';
import { draw, repairDropout, type Assignment } from './draw';
import type { AssignmentItem, Group, Member, Store } from './store';

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export interface User {
  id: string;
  email?: string;
}

export const PLEDGE_ITEMS = ['blanket', 'sweater', 'socks', 'meal', 'books', 'toy'] as const;

function parseKindness(value: any): Group['kindness'] {
  if (!value || !value.cause) return undefined;
  const goal = Math.round(Number(value.goal));
  if (!Number.isFinite(goal) || goal < 1 || goal > 10000) throw new HttpError(400, 'Kindness goal must be between 1 and 10000.');
  return { cause: text(value.cause, 'Kindness cause', 120), goal };
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const LIMITS = { name: 60, city: 60, wish: 200, wishes: 15, note: 400, group: 80 };

function text(value: unknown, field: string, max: number, required = true): string {
  const v = typeof value === 'string' ? value.trim() : '';
  if (required && !v) throw new HttpError(400, `${field} is required.`);
  if (v.length > max) throw new HttpError(400, `${field} must be at most ${max} characters.`);
  return v;
}

export class SantaService {
  constructor(private store: Store, private now: () => Date = () => new Date()) {}

  private async requireGroup(groupId: string) {
    const group = await this.store.getGroup(groupId);
    if (!group) throw new HttpError(404, 'Group not found.');
    return group;
  }

  private async requireMember(group: Group, user: User) {
    const member = await this.store.getMember(group.id, user.id);
    if (!member) throw new HttpError(403, 'You are not in this group.');
    return member;
  }

  private requireOrganizer(group: Group, user: User) {
    if (group.organizerId !== user.id) throw new HttpError(403, 'Only the organiser can do that.');
  }

  private async newInviteCode(): Promise<string> {
    for (let i = 0; i < 10; i++) {
      const code = Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
      if (!(await this.store.getInvite(code))) return code;
    }
    throw new HttpError(500, 'Could not create an invite code, try again.');
  }

  async createGroup(user: User, body: any) {
    const name = text(body?.name, 'Group name', LIMITS.group);
    const budget = Number(body?.budget);
    if (!Number.isFinite(budget) || budget < 0 || budget > 100000) {
      throw new HttpError(400, 'Budget must be 0 (handmade gifts) or more.');
    }
    const currency = text(body?.currency ?? 'INR', 'Currency', 5);
    const exchangeDate = text(body?.exchangeDate, 'Exchange date', 10);
    const group: Group = {
      id: randomUUID(),
      name,
      budget,
      currency,
      exchangeDate,
      organizerId: user.id,
      inviteCode: await this.newInviteCode(),
      status: 'open',
      createdAt: this.now().toISOString(),
      kindness: parseKindness(body?.kindness),
    };
    await this.store.putGroup(group);
    await this.store.putInvite(group.inviteCode, group.id);
    await this.addMember(group, user, body?.me ?? {});
    return { groupId: group.id, inviteCode: group.inviteCode };
  }

  private async addMember(group: Group, user: User, profile: any) {
    const member: Member = {
      userId: user.id,
      name: text(profile?.name, 'Your name', LIMITS.name),
      city: text(profile?.city, 'Your city', LIMITS.city),
      wishlist: [],
      deliveryNote: '',
      status: 'active',
      joinedAt: this.now().toISOString(),
    };
    await this.store.putMember(group.id, member);
    await this.store.putUserGroup(user.id, { groupId: group.id, name: group.name });
  }

  async listMyGroups(user: User) {
    const refs = await this.store.listUserGroups(user.id);
    const groups = await Promise.all(refs.map((r) => this.store.getGroup(r.groupId)));
    return groups
      .filter((g): g is Group => !!g)
      .map((g) => ({
        id: g.id,
        name: g.name,
        status: g.status,
        exchangeDate: g.exchangeDate,
        budget: g.budget,
        currency: g.currency,
        isOrganizer: g.organizerId === user.id,
      }));
  }

  async joinGroup(user: User, body: any) {
    const code = text(body?.code, 'Invite code', 12).toUpperCase().replace(/[^A-Z0-9]/g, '');
    const groupId = await this.store.getInvite(code);
    if (!groupId) throw new HttpError(404, 'No group has that invite code.');
    const group = await this.requireGroup(groupId);
    const existing = await this.store.getMember(group.id, user.id);
    if (existing && existing.status === 'active') return { groupId };
    if (group.status !== 'open') {
      throw new HttpError(409, 'The names have already been drawn for this group.');
    }
    await this.addMember(group, user, body);
    return { groupId };
  }

  async getGroupView(user: User, groupId: string) {
    const group = await this.requireGroup(groupId);
    const me = await this.requireMember(group, user);
    const isOrganizer = group.organizerId === user.id;
    const members = await this.store.listMembers(groupId);
    const byId = new Map(members.map((m) => [m.userId, m]));

    let myMatch = null;
    let mySanta = null;
    if (group.status === 'drawn' && me.status === 'active') {
      const assignments = await this.store.listAssignments(groupId);
      const mine = assignments.find((a) => a.giver === user.id);
      const receiver = mine && byId.get(mine.receiver);
      if (mine && receiver) {
        myMatch = {
          name: receiver.name,
          city: receiver.city,
          wishlist: receiver.wishlist,
          deliveryNote: receiver.deliveryNote,
          changedAt: mine.changedAt ?? null,
          shippedAt: mine.shippedAt ?? null,
        };
      }
      const santa = assignments.find((a) => a.receiver === user.id);
      mySanta = { shippedAt: santa?.shippedAt ?? null };
    }

    const exclusions = isOrganizer
      ? (await this.store.listExclusions(groupId)).map((e) => ({
          giver: e.giver,
          receiver: e.receiver,
          giverName: byId.get(e.giver)?.name ?? '?',
          receiverName: byId.get(e.receiver)?.name ?? '?',
        }))
      : [];

    const pledges = await this.store.listPledges(groupId);
    const totals: Record<string, number> = {};
    for (const p of pledges) totals[p.item] = (totals[p.item] ?? 0) + p.qty;

    return {
      kindness: {
        cause: group.kindness?.cause ?? null,
        goal: group.kindness?.goal ?? null,
        total: pledges.reduce((n, p) => n + p.qty, 0),
        totals,
        cities: [...new Set(pledges.map((p) => p.city))],
        recent: pledges
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .slice(0, 12)
          .map((p) => ({ name: p.name, city: p.city, item: p.item, qty: p.qty, createdAt: p.createdAt })),
      },
      group: {
        id: group.id,
        name: group.name,
        budget: group.budget,
        currency: group.currency,
        exchangeDate: group.exchangeDate,
        inviteCode: group.inviteCode,
        status: group.status,
        drawnAt: group.drawnAt ?? null,
      },
      isOrganizer,
      me: { ...me },
      members: members
        .sort((a, b) => a.joinedAt.localeCompare(b.joinedAt))
        .map((m) => ({
          userId: m.userId,
          name: m.name,
          city: m.city,
          status: m.status,
          hasWishlist: m.wishlist.length > 0,
          isOrganizer: m.userId === group.organizerId,
        })),
      exclusions,
      myMatch,
      mySanta,
    };
  }

  async updateMe(user: User, groupId: string, body: any) {
    const group = await this.requireGroup(groupId);
    const me = await this.requireMember(group, user);
    if (me.status !== 'active') throw new HttpError(409, 'You have left this group.');
    const wishlist: string[] = Array.isArray(body?.wishlist)
      ? body.wishlist.map((w: unknown) => text(w, 'Wish', LIMITS.wish, false)).filter(Boolean)
      : me.wishlist;
    if (wishlist.length > LIMITS.wishes) throw new HttpError(400, `At most ${LIMITS.wishes} wishes.`);
    const updated: Member = {
      ...me,
      name: body?.name !== undefined ? text(body.name, 'Your name', LIMITS.name) : me.name,
      city: body?.city !== undefined ? text(body.city, 'Your city', LIMITS.city) : me.city,
      deliveryNote:
        body?.deliveryNote !== undefined ? text(body.deliveryNote, 'Delivery note', LIMITS.note, false) : me.deliveryNote,
      wishlist,
    };
    await this.store.putMember(groupId, updated);
    return { ok: true };
  }

  async addExclusion(user: User, groupId: string, body: any) {
    const group = await this.requireGroup(groupId);
    this.requireOrganizer(group, user);
    if (group.status !== 'open') throw new HttpError(409, 'Exclusions are locked once names are drawn.');
    const a = text(body?.giver, 'Giver', 100);
    const b = text(body?.receiver, 'Receiver', 100);
    if (a === b) throw new HttpError(400, 'Pick two different people.');
    const [ma, mb] = await Promise.all([this.store.getMember(groupId, a), this.store.getMember(groupId, b)]);
    if (!ma || !mb) throw new HttpError(400, 'Both people must be in the group.');
    await this.store.putExclusion(groupId, { giver: a, receiver: b });
    if (body?.mutual !== false) await this.store.putExclusion(groupId, { giver: b, receiver: a });
    return { ok: true };
  }

  async removeExclusion(user: User, groupId: string, body: any) {
    const group = await this.requireGroup(groupId);
    this.requireOrganizer(group, user);
    if (group.status !== 'open') throw new HttpError(409, 'Exclusions are locked once names are drawn.');
    const giver = String(body?.giver);
    const receiver = String(body?.receiver);
    await this.store.deleteExclusion(groupId, { giver, receiver });
    if (body?.mutual) await this.store.deleteExclusion(groupId, { giver: receiver, receiver: giver });
    return { ok: true };
  }

  private async activeIdsAndExclusions(groupId: string) {
    const members = await this.store.listMembers(groupId);
    const active = members.filter((m) => m.status === 'active').map((m) => m.userId);
    const activeSet = new Set(active);
    const exclusions = (await this.store.listExclusions(groupId)).filter(
      (e) => activeSet.has(e.giver) && activeSet.has(e.receiver),
    );
    return { active, exclusions, members };
  }

  async runDraw(user: User, groupId: string) {
    const group = await this.requireGroup(groupId);
    this.requireOrganizer(group, user);
    if (group.status !== 'open') throw new HttpError(409, 'Names have already been drawn.');
    const { active, exclusions, members } = await this.activeIdsAndExclusions(groupId);
    const result = draw(active, exclusions);
    if (!result.ok) {
      const names = new Map(members.map((m) => [m.userId, m.name]));
      return {
        ok: false,
        reason: result.reason,
        blockedNames: result.blockedGroup.map((id) => names.get(id) ?? '?'),
      };
    }
    await this.store.putAssignments(
      groupId,
      Object.entries(result.assignment).map(([giver, receiver]) => ({ giver, receiver })),
    );
    await this.store.putGroup({ ...group, status: 'drawn', drawnAt: this.now().toISOString() });
    // The response says how many matches were made and nothing about who has whom.
    return { ok: true, matched: active.length };
  }

  /**
   * Someone leaves. Before the draw they simply leave. After the draw the matching
   * is repaired so the fewest people get a new match, and nobody sees who has whom.
   */
  async dropOut(user: User, groupId: string, body: any) {
    const group = await this.requireGroup(groupId);
    const targetId = body?.userId ? String(body.userId) : user.id;
    if (targetId !== user.id) this.requireOrganizer(group, user);
    const target = await this.store.getMember(groupId, targetId);
    if (!target || target.status !== 'active') throw new HttpError(404, 'That person is not an active member.');
    if (targetId === group.organizerId) {
      throw new HttpError(409, 'The organiser cannot leave their own group.');
    }

    await this.store.putMember(groupId, { ...target, status: 'dropped' });
    if (group.status !== 'drawn') return { ok: true, changed: 0, strategy: 'none' as const };

    const items = await this.store.listAssignments(groupId);
    const current: Assignment = Object.fromEntries(items.map((a) => [a.giver, a.receiver]));
    const { active, exclusions } = await this.activeIdsAndExclusions(groupId);
    const allExclusions = await this.store.listExclusions(groupId);
    const now = this.now().toISOString();

    const repair = repairDropout(current, targetId, allExclusions);
    let next: Assignment;
    let changed: string[];
    let strategy: 'splice' | 'reroute' | 'redraw';
    if (repair.ok) {
      next = repair.assignment;
      changed = repair.changedGivers;
      strategy = repair.strategy;
    } else {
      // No local fix exists: redraw everyone left, and tell all of them.
      const fresh = draw(active, exclusions);
      if (!fresh.ok) {
        await this.store.putMember(groupId, { ...target, status: 'active' });
        throw new HttpError(409, `Cannot remove them without breaking the draw: ${fresh.reason}`);
      }
      next = fresh.assignment;
      changed = Object.keys(next).filter((g) => next[g] !== current[g]);
      strategy = 'redraw';
    }

    await this.store.deleteAssignment(groupId, targetId);
    const updates: AssignmentItem[] = changed.map((giver) => ({
      giver,
      receiver: next[giver],
      changedAt: now,
      // A new receiver means any previous "shipped" mark no longer applies.
      shippedAt: undefined,
    }));
    await this.store.putAssignments(groupId, updates);
    return { ok: true, changed: changed.length, strategy };
  }

  async setKindness(user: User, groupId: string, body: any) {
    const group = await this.requireGroup(groupId);
    this.requireOrganizer(group, user);
    await this.store.putGroup({ ...group, kindness: parseKindness(body) });
    return { ok: true };
  }

  async pledge(user: User, groupId: string, body: any) {
    const group = await this.requireGroup(groupId);
    const me = await this.requireMember(group, user);
    const item = String(body?.item);
    if (!(PLEDGE_ITEMS as readonly string[]).includes(item)) throw new HttpError(400, 'Pick something to give.');
    const qty = Math.round(Number(body?.qty ?? 1));
    if (!Number.isFinite(qty) || qty < 1 || qty > 50) throw new HttpError(400, 'Pledge between 1 and 50.');
    await this.store.putPledge(groupId, {
      id: randomUUID(),
      userId: user.id,
      name: me.name,
      city: me.city,
      item,
      qty,
      createdAt: this.now().toISOString(),
    });
    return { ok: true };
  }

  async markShipped(user: User, groupId: string, body: any) {
    const group = await this.requireGroup(groupId);
    await this.requireMember(group, user);
    if (group.status !== 'drawn') throw new HttpError(409, 'Names have not been drawn yet.');
    const items = await this.store.listAssignments(groupId);
    const mine = items.find((a) => a.giver === user.id);
    if (!mine) throw new HttpError(404, 'You do not have a match in this group.');
    await this.store.putAssignments(groupId, [
      { ...mine, shippedAt: body?.shipped === false ? undefined : this.now().toISOString() },
    ]);
    return { ok: true };
  }
}
