import { describe, expect, it } from 'vitest';
import { SantaService } from '../amplify/functions/santa-api/service';
import { MemoryStore } from '../amplify/functions/santa-api/store';
import { jingleReply } from '../amplify/functions/santa-api/faq';
import { localCedar } from './helpers/cedar';

const a = { id: 'a' }, b = { id: 'b' }, c = { id: 'c' }, d = { id: 'd' };

async function wall() {
  const svc = new SantaService(new MemoryStore(), undefined, localCedar);
  for (const [u, name] of [[a, 'Ana'], [b, 'Ben'], [c, 'Cal'], [d, 'Dee']] as const) await svc.saveMe(u, { name, city: 'Pune' });
  await svc.postDeed(a, { kind: 'deed', text: 'Blankets at the station', photoKey: 'deeds/a/1.jpg' });
  const post = (await svc.listDeeds(b)).deeds[0];
  return { svc, post };
}

describe('likes, comments, reports and delete on good deeds', () => {
  it('likes and unlikes', async () => {
    const { svc, post } = await wall();
    await svc.deedAct(b, { id: post.id, createdAt: post.createdAt, action: 'cheer', on: true });
    await svc.deedAct(b, { id: post.id, createdAt: post.createdAt, action: 'cheer', on: true });
    expect((await svc.listDeeds(b)).deeds[0]).toMatchObject({ cheers: 1, cheered: true });
    await svc.deedAct(b, { id: post.id, createdAt: post.createdAt, action: 'cheer', on: false });
    expect((await svc.listDeeds(b)).deeds[0]).toMatchObject({ cheers: 0, cheered: false });
  });

  it('comments, and lets the writer or the post owner delete a comment', async () => {
    const { svc, post } = await wall();
    const k = { id: post.id, createdAt: post.createdAt };
    await svc.deedAct(b, { ...k, action: 'comment', text: 'So kind!' });
    await svc.deedAct(c, { ...k, action: 'comment', text: 'Well done' });
    let comments = (await svc.listDeeds(c)).deeds[0].comments;
    expect(comments.map((x) => x.text)).toEqual(['So kind!', 'Well done']);
    expect(comments[0]).toMatchObject({ name: 'Ben', mine: false, canDelete: false });
    await expect(svc.deedAct(c, { ...k, action: 'deleteComment', commentId: comments[0].id })).rejects.toThrow(/own comments/);
    await svc.deedAct(c, { ...k, action: 'deleteComment', commentId: comments[1].id });
    await svc.deedAct(a, { ...k, action: 'deleteComment', commentId: comments[0].id });
    comments = (await svc.listDeeds(c)).deeds[0].comments;
    expect(comments).toHaveLength(0);
  });

  it('hides a post after three reports and never lets you report your own', async () => {
    const { svc, post } = await wall();
    const k = { id: post.id, createdAt: post.createdAt };
    await expect(svc.deedAct(a, { ...k, action: 'report' })).rejects.toThrow(/own post/);
    for (const u of [b, c, d]) await svc.deedAct(u, { ...k, action: 'report' });
    expect((await svc.listDeeds(a)).deeds).toHaveLength(0);
  });

  it('only the owner can delete, and the points go with the post', async () => {
    const { svc, post } = await wall();
    const k = { id: post.id, createdAt: post.createdAt };
    const before = (await svc.getMe(a)).stats.points;
    await expect(svc.deedAct(b, { ...k, action: 'delete' })).rejects.toThrow(/own posts/);
    await svc.deedAct(a, { ...k, action: 'delete' });
    expect((await svc.listDeeds(a)).deeds).toHaveLength(0);
    expect((await svc.getMe(a)).stats.points).toBe(before - 15);
  });
});

describe('Kindness Stocking both ways round', () => {
  it('shows thank-you notes to the writer and the person thanked, with likes, comments and delete', async () => {
    const svc = new SantaService(new MemoryStore(), undefined, localCedar);
    const { groupId, inviteCode } = await svc.createGroup(a, {
      name: 'Office', budget: 500, currency: 'INR', exchangeDate: '2026-12-25',
      me: { name: 'Ana', city: 'Pune' }, kindness: { cause: 'Shelter kits', goal: 10 },
    });
    await svc.joinGroup(b, { code: inviteCode, name: 'Ben', city: 'Delhi' });
    await expect(svc.sendThanks(a, groupId, { to: 'a', text: 'me' })).rejects.toThrow(/someone else/);
    await expect(svc.sendThanks(c, groupId, { to: 'b', text: 'hi' })).rejects.toThrow();
    await svc.sendThanks(a, groupId, { to: 'b', text: 'For carrying the blankets' });

    const forBen = (await svc.getGroupView(b, groupId)).kindness.thanks[0];
    expect(forBen).toMatchObject({ from: 'Ana', to: 'Ben', toMe: true, fromMe: false });
    await svc.kindnessAct(b, groupId, { type: 'thanks', id: forBen.id, action: 'cheer', on: true });
    await svc.kindnessAct(b, groupId, { type: 'thanks', id: forBen.id, action: 'comment', text: 'Any time' });
    const forAna = (await svc.getGroupView(a, groupId)).kindness.thanks[0];
    expect(forAna).toMatchObject({ fromMe: true, cheers: 1 });
    expect(forAna.comments[0].text).toBe('Any time');

    // The person thanked can take the note down too.
    await svc.kindnessAct(b, groupId, { type: 'thanks', id: forBen.id, action: 'delete' });
    expect((await svc.getGroupView(a, groupId)).kindness.thanks).toHaveLength(0);
  });

  it('lets you delete your own pledge, taking back its points', async () => {
    const svc = new SantaService(new MemoryStore(), undefined, localCedar);
    const { groupId, inviteCode } = await svc.createGroup(a, {
      name: 'Office', budget: 500, currency: 'INR', exchangeDate: '2026-12-25',
      me: { name: 'Ana', city: 'Pune' }, kindness: { cause: 'Shelter kits', goal: 10 },
    });
    await svc.joinGroup(b, { code: inviteCode, name: 'Ben', city: 'Delhi' });
    await svc.pledge(a, groupId, { item: 'blanket', qty: 2, photoKey: 'deeds/a.jpg' });
    const p = (await svc.getGroupView(a, groupId)).kindness.recent[0];
    const before = (await svc.getMe(a)).stats.points;
    await expect(svc.kindnessAct(b, groupId, { type: 'pledge', id: p.id, action: 'delete' })).rejects.toThrow(/Only the person/);
    await svc.kindnessAct(b, groupId, { type: 'pledge', id: p.id, action: 'cheer', on: true });
    expect((await svc.getGroupView(a, groupId)).kindness.recent[0].cheers).toBe(1);
    await svc.kindnessAct(a, groupId, { type: 'pledge', id: p.id, action: 'delete' });
    const view = await svc.getGroupView(a, groupId);
    expect(view.kindness.recent).toHaveLength(0);
    expect(view.kindness.total).toBe(0);
    expect((await svc.getMe(a)).stats.points).toBe(before - 16);
  });
});

describe('gift wall', () => {
  it('only shows gifts sent with a photo, and supports likes, reports and delete', async () => {
    const svc = new SantaService(new MemoryStore(), undefined, localCedar);
    const { groupId, inviteCode } = await svc.createGroup(a, {
      name: 'Office', budget: 500, currency: 'INR', exchangeDate: '2026-12-25', me: { name: 'Ana', city: 'Pune' },
    });
    for (const [u, n] of [[b, 'Ben'], [c, 'Cal'], [d, 'Dee']] as const) await svc.joinGroup(u, { code: inviteCode, name: n, city: 'Goa' });
    await svc.runDraw(a, groupId);
    await svc.markShipped(a, groupId, {});
    expect((await svc.getGroupView(b, groupId)).posts).toHaveLength(0);
    await svc.markShipped(b, groupId, { photoKey: 'proofs/b.jpg' });
    const post = (await svc.getGroupView(c, groupId)).posts[0];
    expect(post.photoKey).toBe('proofs/b.jpg');
    await svc.postAct(c, groupId, { id: post.id, action: 'cheer', on: true });
    expect((await svc.getGroupView(c, groupId)).posts[0].cheers).toBe(1);
    await expect(svc.postAct(c, groupId, { id: post.id, action: 'delete' })).rejects.toThrow(/own posts/);
    await expect(svc.postAct(b, groupId, { id: post.id, action: 'report' })).rejects.toThrow(/own post/);
    await svc.postAct(b, groupId, { id: post.id, action: 'delete' });
    expect((await svc.getGroupView(c, groupId)).posts).toHaveLength(0);
  });
});

describe('worldwide stocking and gift wall', () => {
  it('is one stocking for every player, with cities, photos and social actions', async () => {
    const { svc } = await wall();
    await expect(svc.worldPledge(a, { item: 'meal', qty: 3 })).rejects.toThrow(/photo/);
    await svc.worldPledge(a, { item: 'meal', qty: 3, photoKey: 'deeds/a/m.jpg' });
    const k = await svc.worldKindness(b);
    expect(k).toMatchObject({ total: 3, cities: ['Pune'] });
    expect(k.recent[0]).toMatchObject({ name: 'Ana', city: 'Pune', mine: false });
    await svc.worldKindnessAct(b, { id: k.recent[0].id, action: 'comment', text: 'Lovely' });
    expect((await svc.worldKindness(a)).recent[0].comments[0].text).toBe('Lovely');
    await expect(svc.worldKindnessAct(b, { id: k.recent[0].id, action: 'delete' })).rejects.toThrow();
    await svc.worldKindnessAct(a, { id: k.recent[0].id, action: 'delete' });
    expect((await svc.worldKindness(a)).total).toBe(0);
  });

  it('puts gifts from every exchange on one wall, with the sender kept secret', async () => {
    const svc = new SantaService(new MemoryStore(), () => new Date('2026-12-20T10:00:00Z'), localCedar);
    const { groupId, inviteCode } = await svc.createGroup(a, {
      name: 'Office', budget: 500, currency: 'INR', exchangeDate: '2026-12-25', me: { name: 'Ana', city: 'Pune' },
    });
    for (const [u, n] of [[b, 'Ben'], [c, 'Cal']] as const) await svc.joinGroup(u, { code: inviteCode, name: n, city: 'Goa' });
    await svc.runDraw(a, groupId);
    await svc.markShipped(a, groupId, { photoKey: 'proofs/a.jpg' });
    const seen = (await svc.worldGiftWall(d)).posts;
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ from: 'A Secret Santa', fromCity: 'Pune' });
    await svc.worldGiftAct(a, { id: seen[0].id, action: 'delete' });
    expect((await svc.worldGiftWall(d)).posts).toHaveLength(0);
    expect((await svc.getGroupView(b, groupId)).posts).toHaveLength(0);
  });
});

describe('worldwide leaderboards', () => {
  it('ranks every player, the kindest players, and cities', async () => {
    const { svc } = await wall();
    const board = await svc.leaderboard(b);
    expect(board.players).toBe(4);
    expect(board.top[0].name).toBe('Ana');
    expect(board.kind.map((r) => r.name)).toEqual(['Ana']);
    expect(board.cities[0]).toMatchObject({ city: 'Pune', players: 4 });
  });
});

describe('Jingle small talk', () => {
  it('greets differently and talks back', () => {
    const hi = jingleReply([{ role: 'user', text: 'Hi' }], { name: 'Reny' });
    const hello = jingleReply([{ role: 'user', text: 'Hi' }, { role: 'assistant', text: hi }, { role: 'user', text: 'hello?' }], { name: 'Reny' });
    expect(hi).toMatch(/Reny/);
    expect(hello).not.toBe(hi);
    expect(jingleReply([{ role: 'user', text: 'how are you' }])).toMatch(/How is your day going\?/);
    expect(jingleReply([{ role: 'assistant', text: 'Hey! How is your day going?' }, { role: 'user', text: 'pretty good' }])).not.toMatch(/exchange, invite friends, write a wishlist/);
    expect(jingleReply([{ role: 'user', text: 'tell me a joke' }])).toMatch(/\?/);
    expect(jingleReply([{ role: 'user', text: 'how do I invite my friends?' }])).toMatch(/invite link/);
    expect(jingleReply([{ role: 'user', text: 'my name is meera' }])).toMatch(/Meera/);
  });
});

describe('stocking and Good Deeds are connected', () => {
  it('posts a stocking handover on the deeds wall, and deleting either removes both', async () => {
    const { svc } = await wall();
    await svc.worldPledge(b, { item: 'blanket', qty: 2, photoKey: 'deeds/b/x.jpg' });
    let deeds = (await svc.listDeeds(a)).deeds;
    const linked = deeds.find((d) => d.fromStocking)!;
    expect(linked).toMatchObject({ name: 'Ben', text: 'Handed over 2 blankets to someone who needs it this winter.' });
    const before = (await svc.getMe(b)).stats.points;
    await svc.deedAct(b, { id: linked.id, createdAt: linked.createdAt, action: 'delete' });
    expect((await svc.worldKindness(a)).total).toBe(0);
    expect((await svc.getMe(b)).stats.points).toBe(before - 16);
    await svc.worldPledge(b, { item: 'socks', qty: 1, photoKey: 'deeds/b/y.jpg' });
    const p = (await svc.worldKindness(b)).recent[0];
    await svc.worldKindnessAct(b, { id: p.id, action: 'delete' });
    deeds = (await svc.listDeeds(a)).deeds;
    expect(deeds.some((d) => d.fromStocking)).toBe(false);
  });
});
