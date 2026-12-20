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
import type { AssignmentItem, Comment, Deed, Group, Member, Store, Post, Social, Thanks } from './store';
import { cleanAvatar, levelFor, POINTS, type AvatarLook } from './avatar';
import type { Authorizer } from './policies';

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

/** Posts, pledges, notes and comments hide once three different people report them. */
const HIDE_AT = 3;
/** The worldwide Kindness Stocking and gift wall live under this partition, shared by every player. */
const WORLD = 'WORLD';
const WORLD_GOAL = 1000;
const visible = (it: { reportedBy?: string[] }) => (it.reportedBy?.length ?? 0) < HIDE_AT;

/** What a viewer sees of the cheers, comments and reports on something. */
function socialView(it: Social, viewer: string, ownerId: string) {
  return {
    cheers: it.cheeredBy?.length ?? 0,
    cheered: (it.cheeredBy ?? []).includes(viewer),
    reported: (it.reportedBy ?? []).includes(viewer),
    comments: (it.comments ?? []).filter(visible).map((c) => ({
      id: c.id,
      name: c.name,
      text: c.text,
      createdAt: c.createdAt,
      mine: c.userId === viewer,
      // You can remove your own comment, and the owner can tidy comments on their own post.
      canDelete: c.userId === viewer || ownerId === viewer,
      reported: (c.reportedBy ?? []).includes(viewer),
    })),
  };
}

/**
 * Applies one social action (cheer, uncheer, comment, delete comment, report, report a
 * comment) to an item in place. Returns false when nothing changed.
 */
function applySocial(it: Social, user: User, name: string, ownerId: string, body: any, now: string): boolean {
  const action = String(body?.action ?? '');
  const toggle = (list: string[] | undefined, on: boolean) => {
    const set = new Set(list ?? []);
    if (on) set.add(user.id);
    else set.delete(user.id);
    return [...set];
  };
  switch (action) {
    case 'cheer':
      it.cheeredBy = toggle(it.cheeredBy, body?.on !== false);
      return true;
    case 'report':
      if (ownerId === user.id) throw new HttpError(400, 'You cannot report your own post.');
      it.reportedBy = toggle(it.reportedBy, true);
      return true;
    case 'comment': {
      const t = text(body?.text, 'Comment', 300);
      const comments = it.comments ?? [];
      if (comments.length >= 60) throw new HttpError(429, 'This post has lots of comments already.');
      const today = now.slice(0, 10);
      if (comments.filter((c) => c.userId === user.id && c.createdAt.startsWith(today)).length >= 10)
        throw new HttpError(429, 'That is plenty of comments here for today.');
      const c: Comment = { id: randomUUID(), userId: user.id, name, text: t, createdAt: now };
      it.comments = [...comments, c];
      return true;
    }
    case 'deleteComment': {
      const c = (it.comments ?? []).find((x) => x.id === body?.commentId);
      if (!c) return false;
      if (c.userId !== user.id && ownerId !== user.id) throw new HttpError(403, 'You can only remove your own comments.');
      it.comments = (it.comments ?? []).filter((x) => x.id !== c.id);
      return true;
    }
    case 'reportComment': {
      const c = (it.comments ?? []).find((x) => x.id === body?.commentId);
      if (!c) return false;
      if (c.userId === user.id) throw new HttpError(400, 'You cannot report your own comment.');
      c.reportedBy = toggle(c.reportedBy, true);
      return true;
    }
    default:
      throw new HttpError(400, 'Unknown action.');
  }
}

export class SantaService {
  constructor(
    private store: Store,
    private now: () => Date = () => new Date(),
    /** Cedar policies (Amazon Verified Permissions in production). Without one, private data stays hidden. */
    private authz?: Authorizer,
  ) {}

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

  /** Who this user is everywhere: their saved profile, or what they typed. */
  private async identity(user: User, fallback?: { name?: string; city?: string }) {
    const profile = await this.store.getProfile(user.id);
    return {
      userId: user.id,
      name: profile?.name || fallback?.name || 'A friend',
      city: profile?.city || fallback?.city || '',
      avatar: (profile?.avatar ?? cleanAvatar({})) as AvatarLook,
    };
  }

  private async award(user: User, delta: Parameters<Store['addStats']>[1], fallback?: { name?: string; city?: string }) {
    await this.store.addStats(await this.identity(user, fallback), delta);
  }

  async getMe(user: User) {
    const profile = await this.store.getProfile(user.id);
    const stats = (await this.store.listStats()).find((s) => s.userId === user.id);
    const points = stats?.points ?? 0;
    return {
      profile: profile ?? null,
      stats: { points, exchanges: stats?.exchanges ?? 0, gifts: stats?.gifts ?? 0, pledges: stats?.pledges ?? 0, organised: stats?.organised ?? 0, level: levelFor(points) },
    };
  }

  async saveMe(user: User, body: any) {
    const existing = await this.store.getProfile(user.id);
    const profile = {
      userId: user.id,
      name: text(body?.name ?? existing?.name, 'Your name', LIMITS.name),
      city: text(body?.city ?? existing?.city, 'Your city', LIMITS.city),
      avatar: cleanAvatar(body?.avatar ?? existing?.avatar),
      createdAt: existing?.createdAt ?? this.now().toISOString(),
    };
    await this.store.putProfile(profile);
    await this.store.addStats(profile, {});
    return this.getMe(user);
  }

  async leaderboard(user: User) {
    const all = (await this.store.listStats()).sort((a, b) => b.points - a.points || b.gifts - a.gifts);
    const rows = all.map((s, i) => ({
      rank: i + 1,
      userId: s.userId,
      name: s.name,
      city: s.city,
      avatar: s.avatar,
      points: s.points,
      exchanges: s.exchanges,
      gifts: s.gifts,
      pledges: s.pledges,
      level: levelFor(s.points),
      isMe: s.userId === user.id,
    }));
    // Kindness ranking: handovers proved with a photo, plus good deeds posted on the wall.
    // Stocking handovers are already counted as pledges, so their wall posts are not counted twice.
    const deeds = (await this.store.listDeeds()).filter((d) => d.kind === 'deed' && !d.pledgeId && visible(d));
    const deedCount = new Map<string, number>();
    for (const d of deeds) deedCount.set(d.userId, (deedCount.get(d.userId) ?? 0) + 1);
    const kind = rows
      .map((r) => ({ ...r, deeds: deedCount.get(r.userId) ?? 0, kindness: r.pledges + (deedCount.get(r.userId) ?? 0) }))
      .filter((r) => r.kindness > 0)
      .sort((a, b) => b.kindness - a.kindness || b.points - a.points)
      .map((r, i) => ({ ...r, rank: i + 1 }));
    // Cities: everyone playing from the same city adds up.
    const cityMap = new Map<string, { city: string; points: number; players: number; kindness: number }>();
    for (const r of rows) {
      const key = (r.city || 'Somewhere').trim().toLowerCase();
      const c = cityMap.get(key) ?? { city: (r.city || 'Somewhere').trim(), points: 0, players: 0, kindness: 0 };
      c.points += r.points;
      c.players += 1;
      c.kindness += r.pledges + (deedCount.get(r.userId) ?? 0);
      cityMap.set(key, c);
    }
    const cities = [...cityMap.values()].sort((a, b) => b.points - a.points).slice(0, 25).map((c, i) => ({ ...c, rank: i + 1 }));
    return {
      top: rows.slice(0, 25),
      me: rows.find((r) => r.isMe) ?? null,
      players: rows.length,
      kind: kind.slice(0, 25),
      kindMe: kind.find((r) => r.isMe) ?? null,
      cities,
    };
  }

  /** Everything the cozy home needs in one call: profile, points, exchanges and the mailbox. */
  async home(user: User) {
    const me = await this.getMe(user);
    const refs = await this.store.listUserGroups(user.id);
    const groups = [];
    const mail: { id: string; kind: string; groupId: string; groupName: string; text: string; at: string }[] = [];
    for (const ref of refs) {
      const group = await this.store.getGroup(ref.groupId);
      if (!group) continue;
      const member = await this.store.getMember(group.id, user.id);
      if (!member) continue;
      const summary = {
        id: group.id, name: group.name, status: group.status, exchangeDate: group.exchangeDate,
        budget: group.budget, currency: group.currency, isOrganizer: group.organizerId === user.id,
        hasWishlist: member.wishlist.length > 0, active: member.status === 'active',
      };
      groups.push(summary);
      if (member.status !== 'active') continue;
      if (!member.wishlist.length) {
        mail.push({ id: `${group.id}:write`, kind: 'todo', groupId: group.id, groupName: group.name, text: 'Write your letter to Santa at the desk.', at: member.joinedAt });
      }
      if (group.status === 'drawn') {
        const assignments = await this.store.listAssignments(group.id);
        const mine = assignments.find((a) => a.giver === user.id);
        const santa = assignments.find((a) => a.receiver === user.id);
        if (mine && !mine.openedAt) {
          mail.push({ id: `${group.id}:match:${mine.changedAt ?? 'first'}`, kind: mine.changedAt ? 'changed' : 'match', groupId: group.id, groupName: group.name,
            text: mine.changedAt ? 'Plans changed. A new name is waiting for you.' : 'Your Secret Santa name has arrived.', at: mine.changedAt ?? group.drawnAt ?? group.createdAt });
        }
        if (santa?.shippedAt) {
          mail.push({ id: `${group.id}:incoming`, kind: 'incoming', groupId: group.id, groupName: group.name, text: 'A gift is on its way to you.', at: santa.shippedAt });
        }
        if (this.isRevealDay(group)) {
          mail.push({ id: `${group.id}:reveal`, kind: 'reveal', groupId: group.id, groupName: group.name, text: 'It’s reveal day. Find out who your Santa was.', at: `${group.exchangeDate}T00:00:00.000Z` });
        }
      }
    }
    mail.sort((a, b) => b.at.localeCompare(a.at));
    return { ...me, groups, mail };
  }

  private isRevealDay(group: Group) {
    return group.status === 'drawn' && this.now().toISOString().slice(0, 10) >= group.exchangeDate;
  }

  async markOpened(user: User, groupId: string) {
    const group = await this.requireGroup(groupId);
    await this.requireMember(group, user);
    const mine = (await this.store.listAssignments(groupId)).find((a) => a.giver === user.id);
    if (!mine) throw new HttpError(404, 'You do not have a match in this group.');
    if (!mine.openedAt) await this.store.putAssignments(groupId, [{ ...mine, openedAt: this.now().toISOString() }]);
    return { ok: true };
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
    const profile = await this.store.getProfile(user.id);
    const me = { name: body?.me?.name || profile?.name, city: body?.me?.city || profile?.city };
    await this.addMember(group, user, me);
    await this.award(user, { points: POINTS.join + POINTS.organise, exchanges: 1, organised: 1 }, me);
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
    const profile = await this.store.getProfile(user.id);
    const me = { name: body?.name || profile?.name, city: body?.city || profile?.city };
    await this.addMember(group, user, me);
    if (!existing) await this.award(user, { points: POINTS.join, exchanges: 1 }, me);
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
        // The letter and address go out only if the Cedar policies say this caller drew them.
        const mayRead = (await this.authz?.canReadWishlist({
          caller: user.id, owner: receiver.userId, santa: mine.giver, groupId,
          drawn: true, callerActive: me.status === 'active',
        })) ?? false;
        myMatch = {
          name: receiver.name,
          city: receiver.city,
          wishlist: mayRead ? receiver.wishlist : [],
          deliveryNote: mayRead ? receiver.deliveryNote : '',
          letterHidden: !mayRead,
          changedAt: mine.changedAt ?? null,
          shippedAt: mine.shippedAt ?? null,
          openedAt: mine.openedAt ?? null,
          proofKey: mine.proofKey ?? null,
        };
      }
      const santa = assignments.find((a) => a.receiver === user.id);
      mySanta = {
        shippedAt: santa?.shippedAt ?? null,
        // Only on reveal day do you learn who your Santa was.
        name: santa && this.isRevealDay(group) ? byId.get(santa.giver)?.name ?? null : null,
        proofKey: santa?.proofKey ?? null,
      };
    }
    const revealDay = this.isRevealDay(group);
    const showAll = revealDay && ((await this.authz?.canViewAllMatches({ caller: user.id, groupId, isMember: true, revealDay })) ?? false);
    const reveal = showAll
      ? (await this.store.listAssignments(groupId)).map((a) => ({ giver: byId.get(a.giver)?.name ?? '?', receiver: byId.get(a.receiver)?.name ?? '?' }))
      : [];
    const posts = (await this.store.listPosts(groupId))
      .filter((p) => visible(p) && p.photoKey)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 30)
      .map((p) => ({
        id: p.id,
        // Senders stay secret until reveal day, unless it's your own post.
        from: revealDay || p.giverId === user.id ? p.giverName : 'A Secret Santa',
        fromCity: p.giverCity,
        to: p.receiverName,
        toCity: p.receiverCity,
        photoKey: p.photoKey ?? null,
        caption: p.caption,
        createdAt: p.createdAt,
        mine: p.giverId === user.id,
        ...socialView(p, user.id, p.giverId),
      }));

    const exclusions = isOrganizer
      ? (await this.store.listExclusions(groupId)).map((e) => ({
          giver: e.giver,
          receiver: e.receiver,
          giverName: byId.get(e.giver)?.name ?? '?',
          receiverName: byId.get(e.receiver)?.name ?? '?',
        }))
      : [];

    const pledges = (await this.store.listPledges(groupId)).filter(visible);
    const delivered = pledges.filter((p) => p.proofKey);
    const thanks = (await this.store.listThanks(groupId))
      .filter(visible)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 40)
      .map((t) => ({
        id: t.id,
        createdAt: t.createdAt,
        from: t.fromName,
        fromCity: t.fromCity,
        to: t.toName,
        text: t.text,
        fromMe: t.fromId === user.id,
        toMe: t.toId === user.id,
        ...socialView(t, user.id, t.fromId),
      }));
    const totals: Record<string, number> = {};
    for (const p of delivered) totals[p.item] = (totals[p.item] ?? 0) + p.qty;

    return {
      revealDay,
      reveal,
      posts,
      kindness: {
        cause: group.kindness?.cause ?? null,
        goal: group.kindness?.goal ?? null,
        // Only handovers with a photo count. A promise alone does not fill the stocking.
        total: delivered.reduce((n, p) => n + p.qty, 0),
        promised: pledges.filter((p) => !p.proofKey).reduce((n, p) => n + p.qty, 0),
        totals,
        cities: [...new Set(delivered.map((p) => p.city))],
        recent: pledges
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .slice(0, 30)
          .map((p) => ({
            id: p.id, name: p.name, city: p.city, item: p.item, qty: p.qty, createdAt: p.createdAt,
            proofKey: p.proofKey ?? null, mine: p.userId === user.id,
            ...socialView(p, user.id, p.userId),
          })),
        thanks,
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
    // Nothing goes in the stocking without a photo of the handover.
    const photoKey = body?.photoKey;
    if (typeof photoKey !== 'string' || !/^deeds\/[\w\-./]{1,180}$/.test(photoKey) || photoKey.includes('..'))
      throw new HttpError(400, 'Add a photo of the handover first.');
    const now = this.now().toISOString();
    const today = now.slice(0, 10);
    const mineToday = (await this.store.listPledges(groupId)).filter((p) => p.userId === user.id && p.createdAt.startsWith(today));
    if (mineToday.length >= 5) throw new HttpError(429, 'You can add 5 handovers a day. Come back tomorrow.');
    await this.store.putPledge(groupId, {
      id: randomUUID(),
      userId: user.id,
      name: me.name,
      city: me.city,
      item,
      qty,
      createdAt: now,
      proofKey: photoKey,
      deliveredAt: now,
    });
    const points = POINTS.pledgeItem * qty + POINTS.photo;
    await this.award(user, { points, pledges: qty }, me);
    return { ok: true, points };
  }

  /** Cheer, comment on, report or delete a pledge or thank-you note in the Kindness Stocking. */
  async kindnessAct(user: User, groupId: string, body: any) {
    const group = await this.requireGroup(groupId);
    const me = await this.requireMember(group, user);
    const id = text(body?.id, 'id', 80);
    const now = this.now().toISOString();
    if (body?.type === 'thanks') {
      const t = (await this.store.listThanks(groupId)).find((x) => x.id === id);
      if (!t) throw new HttpError(404, 'That note is gone.');
      if (body?.action === 'delete') {
        // The writer or the person it thanks can take a note down.
        if (t.fromId !== user.id && t.toId !== user.id) throw new HttpError(403, 'Only the writer or the person thanked can remove this note.');
        await this.store.deleteThanks(groupId, t.createdAt, t.id);
        return { ok: true, deleted: true };
      }
      if (applySocial(t, user, me.name, t.fromId, body, now)) await this.store.putThanks(groupId, t);
      return { ok: true };
    }
    const p = (await this.store.listPledges(groupId)).find((x) => x.id === id);
    if (!p) throw new HttpError(404, 'That pledge is gone.');
    if (body?.action === 'delete') {
      if (p.userId !== user.id) throw new HttpError(403, 'Only the person who pledged can remove it.');
      await this.store.deletePledge(groupId, p.createdAt, p.id);
      // Points for a proved handover go away with it.
      if (p.proofKey) await this.award(user, { points: -(POINTS.pledgeItem * p.qty + POINTS.photo), pledges: -p.qty }, me);
      return { ok: true, deleted: true };
    }
    if (applySocial(p, user, me.name, p.userId, body, now)) await this.store.putPledge(groupId, p);
    return { ok: true };
  }

  // ---------- The worldwide Kindness Stocking: one stocking for every player ----------
  async worldKindness(user: User) {
    const pledges = (await this.store.listPledges(WORLD)).filter((p) => visible(p) && p.proofKey);
    const totals: Record<string, number> = {};
    for (const p of pledges) totals[p.item] = (totals[p.item] ?? 0) + p.qty;
    return {
      cause: 'Winter kits for people who need them, everywhere',
      goal: WORLD_GOAL,
      total: pledges.reduce((n, p) => n + p.qty, 0),
      totals,
      cities: [...new Set(pledges.map((p) => p.city).filter(Boolean))],
      recent: pledges
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 50)
        .map((p) => ({
          id: p.id, name: p.name, city: p.city, item: p.item, qty: p.qty, createdAt: p.createdAt,
          proofKey: p.proofKey ?? null, mine: p.userId === user.id,
          ...socialView(p, user.id, p.userId),
        })),
    };
  }

  async worldPledge(user: User, body: any) {
    const item = String(body?.item);
    if (!(PLEDGE_ITEMS as readonly string[]).includes(item)) throw new HttpError(400, 'Pick something to give.');
    const qty = Math.round(Number(body?.qty ?? 1));
    if (!Number.isFinite(qty) || qty < 1 || qty > 50) throw new HttpError(400, 'Between 1 and 50, please.');
    const photoKey = body?.photoKey;
    if (typeof photoKey !== 'string' || !/^deeds\/[\w\-./]{1,180}$/.test(photoKey) || photoKey.includes('..'))
      throw new HttpError(400, 'Add a photo of the handover first.');
    const profile = await this.store.getProfile(user.id);
    if (!profile) throw new HttpError(400, 'Make your avatar in the wardrobe first.');
    const now = this.now().toISOString();
    const today = now.slice(0, 10);
    if ((await this.store.listPledges(WORLD)).filter((p) => p.userId === user.id && p.createdAt.startsWith(today)).length >= 5)
      throw new HttpError(429, 'You can add 5 handovers a day. Come back tomorrow.');
    const pledgeId = randomUUID();
    await this.store.putPledge(WORLD, {
      id: pledgeId, userId: user.id, name: profile.name, city: profile.city, item, qty,
      createdAt: now, proofKey: photoKey, deliveredAt: now,
    });
    // The same handover goes on the Good Deeds wall too, so the two always match.
    const what = { blanket: 'blanket', sweater: 'sweater', socks: 'pair of warm socks', meal: 'hot meal', books: 'book', toy: 'toy' }[item] ?? item;
    const plural = qty === 1 ? `a ${what}` : `${qty} ${what === 'pair of warm socks' ? 'pairs of warm socks' : `${what}s`}`;
    await this.store.putDeed({
      id: randomUUID(), userId: user.id, name: profile.name, city: profile.city, avatar: profile.avatar,
      kind: 'deed', text: `Handed over ${plural} to someone who needs it this winter.`, photoKey,
      cheeredBy: [], createdAt: now, pledgeId,
    });
    const points = POINTS.pledgeItem * qty + POINTS.photo;
    await this.award(user, { points, pledges: qty }, profile);
    return { ok: true, points };
  }

  async worldKindnessAct(user: User, body: any) {
    const id = text(body?.id, 'id', 80);
    const p = (await this.store.listPledges(WORLD)).find((x) => x.id === id);
    if (!p) throw new HttpError(404, 'That handover is gone.');
    const profile = await this.store.getProfile(user.id);
    if (body?.action === 'delete') {
      if (p.userId !== user.id) throw new HttpError(403, 'Only the person who posted it can remove it.');
      await this.store.deletePledge(WORLD, p.createdAt, p.id);
      const linked = (await this.store.listDeeds()).find((d) => d.pledgeId === p.id);
      if (linked) await this.store.deleteDeed(linked.createdAt, linked.id);
      await this.award(user, { points: -(POINTS.pledgeItem * p.qty + POINTS.photo), pledges: -p.qty }, profile ?? undefined);
      return { ok: true, deleted: true };
    }
    if (applySocial(p, user, profile?.name ?? 'A kind elf', p.userId, body, this.now().toISOString())) await this.store.putPledge(WORLD, p);
    return { ok: true };
  }

  /** Every gift sent with a photo, from every exchange. Senders stay secret until that exchange's reveal day. */
  async worldGiftWall(user: User) {
    const posts = (await this.store.listPosts(WORLD))
      .filter((p) => visible(p) && p.photoKey)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 40);
    const groups = new Map<string, Group | undefined>();
    const out = [];
    for (const p of posts) {
      if (p.groupId && !groups.has(p.groupId)) groups.set(p.groupId, await this.store.getGroup(p.groupId));
      const g = p.groupId ? groups.get(p.groupId) : undefined;
      const revealed = !!g && this.isRevealDay(g);
      out.push({
        id: p.id,
        from: revealed || p.giverId === user.id ? p.giverName : 'A Secret Santa',
        fromCity: p.giverCity,
        to: p.receiverName,
        toCity: p.receiverCity,
        photoKey: p.photoKey ?? null,
        caption: p.caption,
        createdAt: p.createdAt,
        mine: p.giverId === user.id,
        ...socialView(p, user.id, p.giverId),
      });
    }
    return { posts: out };
  }

  async worldGiftAct(user: User, body: any) {
    const id = text(body?.id, 'id', 80);
    const post = (await this.store.listPosts(WORLD)).find((p) => p.id === id);
    if (!post) throw new HttpError(404, 'That post is gone.');
    if (body?.action === 'delete') {
      if (post.giverId !== user.id) throw new HttpError(403, 'You can only delete your own posts.');
      await this.store.deletePost(WORLD, post.createdAt, post.id);
      if (post.groupId) await this.store.deletePost(post.groupId, post.createdAt, post.id);
      return { ok: true, deleted: true };
    }
    const profile = await this.store.getProfile(user.id);
    if (applySocial(post, user, profile?.name ?? 'A kind elf', post.giverId, body, this.now().toISOString())) await this.store.putPost(WORLD, post);
    return { ok: true };
  }

  /** Like, comment on, report or (the sender) delete a gift wall post. */
  async postAct(user: User, groupId: string, body: any) {
    const group = await this.requireGroup(groupId);
    const me = await this.requireMember(group, user);
    const id = text(body?.id, 'id', 80);
    const post = (await this.store.listPosts(groupId)).find((p) => p.id === id);
    if (!post) throw new HttpError(404, 'That post is gone.');
    if (body?.action === 'delete') {
      if (post.giverId !== user.id) throw new HttpError(403, 'You can only delete your own posts.');
      await this.store.deletePost(groupId, post.createdAt, post.id);
      return { ok: true, deleted: true };
    }
    if (applySocial(post, user, me.name, post.giverId, body, this.now().toISOString())) await this.store.putPost(groupId, post);
    return { ok: true };
  }

  /** A thank-you note to someone in the exchange: the kindness others did for you shows up here. */
  async sendThanks(user: User, groupId: string, body: any) {
    const group = await this.requireGroup(groupId);
    const me = await this.requireMember(group, user);
    const to = await this.store.getMember(groupId, String(body?.to ?? ''));
    if (!to || to.status !== 'active') throw new HttpError(400, 'Pick someone in this exchange to thank.');
    if (to.userId === user.id) throw new HttpError(400, 'Thank someone else. You are already great.');
    const note = text(body?.text, 'Your note', 300);
    const now = this.now().toISOString();
    const today = now.slice(0, 10);
    const mine = (await this.store.listThanks(groupId)).filter((t) => t.fromId === user.id && t.createdAt.startsWith(today));
    if (mine.length >= 5) throw new HttpError(429, 'You can send 5 thank-you notes a day here.');
    const t: Thanks = {
      id: randomUUID(), fromId: user.id, fromName: me.name, fromCity: me.city,
      toId: to.userId, toName: to.name, text: note, createdAt: now,
    };
    await this.store.putThanks(groupId, t);
    return { ok: true, id: t.id };
  }

  /** Mark your own pledge as handed over, with a photo as proof. Only then does it count. */
  async deliverPledge(user: User, groupId: string, pledgeId: string, body: any) {
    const group = await this.requireGroup(groupId);
    const me = await this.requireMember(group, user);
    const pledge = (await this.store.listPledges(groupId)).find((p) => p.id === pledgeId);
    if (!pledge) throw new HttpError(404, 'That pledge is gone.');
    if (pledge.userId !== user.id) throw new HttpError(403, 'Only the person who pledged can mark it delivered.');
    if (pledge.proofKey) return { ok: true, points: 0 };
    const photoKey = body?.photoKey;
    if (typeof photoKey !== 'string' || !/^deeds\/[\w\-./]{1,180}$/.test(photoKey) || photoKey.includes('..'))
      throw new HttpError(400, 'Add a photo of the handover as proof.');
    await this.store.putPledge(groupId, { ...pledge, proofKey: photoKey, deliveredAt: this.now().toISOString() });
    const points = POINTS.pledgeItem * pledge.qty + POINTS.photo;
    await this.award(user, { points, pledges: pledge.qty }, me);
    return { ok: true, points };
  }

  async markShipped(user: User, groupId: string, body: any) {
    const group = await this.requireGroup(groupId);
    const me = await this.requireMember(group, user);
    if (group.status !== 'drawn') throw new HttpError(409, 'Names have not been drawn yet.');
    const items = await this.store.listAssignments(groupId);
    const mine = items.find((a) => a.giver === user.id);
    if (!mine) throw new HttpError(404, 'You do not have a match in this group.');
    if (body?.shipped === false) {
      await this.store.putAssignments(groupId, [{ ...mine, shippedAt: undefined }]);
      return { ok: true, points: 0 };
    }
    const photoKey = typeof body?.photoKey === 'string' && /^proofs\/[\w\-./]{1,180}$/.test(body.photoKey) ? body.photoKey : undefined;
    const caption = text(body?.caption ?? '', 'Caption', 200, false);
    const now = this.now().toISOString();
    let points = 0;
    if (!mine.awarded) {
      points = POINTS.sent + (photoKey ? POINTS.photo : 0);
      await this.award(user, { points, gifts: 1 }, me);
    }
    await this.store.putAssignments(groupId, [{ ...mine, shippedAt: now, proofKey: photoKey ?? mine.proofKey, awarded: true }]);
    const receiver = await this.store.getMember(groupId, mine.receiver);
    const post: Post = {
      id: randomUUID(),
      giverId: user.id,
      giverName: me.name,
      giverCity: me.city,
      receiverId: mine.receiver,
      receiverName: receiver?.name ?? 'someone',
      receiverCity: receiver?.city ?? '',
      photoKey,
      caption,
      createdAt: now,
    };
    // The gift walls only show gifts with a photo: the exchange's own, and the worldwide one.
    if (photoKey) {
      await this.store.putPost(groupId, post);
      await this.store.putPost(WORLD, { ...post, groupId });
    }
    return { ok: true, points };
  }


  // ---------- Good deeds and memories: one wall for everyone, around the world ----------
  async listDeeds(user: User) {
    // Posts reported by 3 different people are hidden.
    const all = (await this.store.listDeeds())
      .filter(visible)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 80);
    return {
      deeds: all.map((d) => ({
        id: d.id,
        createdAt: d.createdAt,
        name: d.name,
        city: d.city,
        avatar: d.avatar,
        kind: d.kind,
        text: d.text,
        photoKey: d.photoKey,
        ...socialView(d, user.id, d.userId),
        mine: d.userId === user.id,
        fromStocking: !!d.pledgeId,
      })),
      totalDeeds: all.filter((d) => d.kind === 'deed').length,
    };
  }

  async postDeed(user: User, body: any) {
    const kind = body?.kind === 'memory' ? 'memory' : 'deed';
    const deedText = text(body?.text, kind === 'deed' ? 'What you did' : 'Your memory', 400);
    let photoKey: string | undefined;
    if (body?.photoKey !== undefined && body?.photoKey !== null && body?.photoKey !== '') {
      if (typeof body.photoKey !== 'string' || !/^deeds\/[\w\-./]{1,180}$/.test(body.photoKey) || body.photoKey.includes('..'))
        throw new HttpError(400, 'That photo could not be used.');
      photoKey = body.photoKey;
    }
    if (!photoKey) throw new HttpError(400, kind === 'deed' ? 'Add a photo as proof of your good deed.' : 'Add a photo of your memory.');
    const today = this.now().toISOString().slice(0, 10);
    const mineToday = (await this.store.listDeeds()).filter((d) => d.userId === user.id && !d.pledgeId && d.createdAt.startsWith(today));
    if (mineToday.length >= 3) throw new HttpError(429, 'You can post 3 times a day. Come back tomorrow.');
    const profile = await this.store.getProfile(user.id);
    const deed: Deed = {
      id: randomUUID(),
      userId: user.id,
      name: profile?.name ?? 'A kind elf',
      city: profile?.city ?? '',
      avatar: profile?.avatar,
      kind,
      text: deedText,
      photoKey,
      cheeredBy: [],
      createdAt: this.now().toISOString(),
    };
    await this.store.putDeed(deed);
    const points = kind === 'deed' ? POINTS.deed : POINTS.memory;
    await this.award(user, { points });
    return { ok: true, points, id: deed.id };
  }

  /** Cheer or uncheer, comment, delete a comment, report, or (your own post) delete. */
  async deedAct(user: User, body: any) {
    const id = text(body?.id, 'id', 80);
    const createdAt = text(body?.createdAt, 'createdAt', 40);
    const deed = await this.store.getDeed(createdAt, id);
    if (!deed) throw new HttpError(404, 'That post is gone.');
    if (body?.action === 'delete') {
      if (deed.userId !== user.id) throw new HttpError(403, 'You can only delete your own posts.');
      // A post made by a stocking handover takes the handover (and its points) with it.
      if (deed.pledgeId) return this.worldKindnessAct(user, { id: deed.pledgeId, action: 'delete' }).catch(async () => {
        await this.store.deleteDeed(deed.createdAt, deed.id);
        return { ok: true, deleted: true };
      });
      await this.store.deleteDeed(deed.createdAt, deed.id);
      // The points it earned go with it, so deleting and posting again earns nothing extra.
      const profile = await this.store.getProfile(user.id);
      await this.award(user, { points: -(deed.kind === 'deed' ? POINTS.deed : POINTS.memory) }, profile ?? undefined);
      return { ok: true, deleted: true };
    }
    const profile = await this.store.getProfile(user.id);
    const name = profile?.name ?? 'A kind elf';
    if (applySocial(deed, user, name, deed.userId, body, this.now().toISOString())) await this.store.putDeed(deed);
    return { ok: true, hidden: !visible(deed), cheers: deed.cheeredBy.length };
  }

  async reportDeed(user: User, body: any) {
    const id = text(body?.id, 'id', 80);
    const createdAt = text(body?.createdAt, 'createdAt', 40);
    const deed = await this.store.getDeed(createdAt, id);
    if (!deed) throw new HttpError(404, 'That post is gone.');
    if (deed.userId === user.id) throw new HttpError(400, 'You cannot report your own post.');
    const by = new Set(deed.reportedBy ?? []);
    by.add(user.id);
    await this.store.putDeed({ ...deed, reportedBy: [...by] });
    return { ok: true, hidden: by.size >= 3 };
  }

  async cheerDeed(user: User, body: any) {
    const id = text(body?.id, 'id', 80);
    const createdAt = text(body?.createdAt, 'createdAt', 40);
    const deed = await this.store.getDeed(createdAt, id);
    if (!deed) throw new HttpError(404, 'That post is gone.');
    if (!deed.cheeredBy.includes(user.id)) {
      deed.cheeredBy.push(user.id);
      await this.store.putDeed(deed);
    }
    return { ok: true, cheers: deed.cheeredBy.length };
  }

}
