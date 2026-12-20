import { describe, expect, it } from 'vitest';
import { SantaService } from '../amplify/functions/santa-api/service';
import { MemoryStore } from '../amplify/functions/santa-api/store';
import { localCedar } from './helpers/cedar';

function setup(today = '2026-12-20') {
  const clock = { now: new Date(`${today}T10:00:00Z`) };
  const svc = new SantaService(new MemoryStore(), () => clock.now, localCedar);
  return { svc, clock };
}

describe('profiles, points, mailbox and reveal day', () => {
  it('remembers profile and avatar, and validates the wardrobe', async () => {
    const { svc } = setup();
    const out = await svc.saveMe({ id: 'r' }, { name: 'Riya', city: 'Pune', avatar: { hat: 'santa', top: 'tuxedo' } });
    expect(out.profile).toMatchObject({ name: 'Riya', city: 'Pune' });
    expect(out.profile!.avatar.hat).toBe('santa');
    expect(out.profile!.avatar.top).toBe('sweater'); // unknown option falls back
    const again = await svc.getMe({ id: 'r' });
    expect(again.profile!.name).toBe('Riya');
  });

  it('awards points, fills the mailbox, posts to the gift wall and reveals on the day', async () => {
    const { svc, clock } = setup();
    const users = ['r', 'a', 'b', 'c'].map((id) => ({ id }));
    for (const [i, u] of users.entries()) await svc.saveMe(u, { name: `P${i}`, city: `City${i}` });
    const { groupId, inviteCode } = await svc.createGroup(users[0], { name: 'G', budget: 500, currency: 'INR', exchangeDate: '2026-12-25' });
    for (const u of users.slice(1)) await svc.joinGroup(u, { code: inviteCode });
    await svc.runDraw(users[0], groupId);

    let home = await svc.home(users[1]);
    expect(home.mail.some((m) => m.kind === 'match')).toBe(true);
    await svc.markOpened(users[1], groupId);
    home = await svc.home(users[1]);
    expect(home.mail.some((m) => m.kind === 'match')).toBe(false);

    const sent = await svc.markShipped(users[1], groupId, { photoKey: 'proofs/g/1.jpg', caption: 'Wrapped with love' });
    expect(sent.points).toBe(35);
    const again = await svc.markShipped(users[1], groupId, {});
    expect(again.points).toBe(0); // no double points

    const board = await svc.leaderboard(users[1]);
    expect(board.top[0].userId).toBe('a');
    expect(board.top[0].points).toBe(10 + 35);

    const view = await svc.getGroupView(users[2], groupId);
    expect(view.posts[0]).toMatchObject({ from: 'A Secret Santa', caption: 'Wrapped with love', photoKey: 'proofs/g/1.jpg' });
    expect(view.revealDay).toBe(false);
    expect(view.reveal).toEqual([]);

    clock.now = new Date('2026-12-25T08:00:00Z');
    const after = await svc.getGroupView(users[2], groupId);
    expect(after.revealDay).toBe(true);
    expect(after.reveal).toHaveLength(4);
    expect(after.posts[0].from).toBe('P1');
    expect(after.mySanta?.name).toBeTruthy();
  });

  it('rejects photo keys outside the proofs folder', async () => {
    const { svc } = setup();
    const users = ['r', 'a', 'b'].map((id) => ({ id }));
    const { groupId, inviteCode } = await svc.createGroup(users[0], { name: 'G', budget: 0, currency: 'INR', exchangeDate: '2026-12-25', me: { name: 'R', city: 'X' } });
    for (const u of users.slice(1)) await svc.joinGroup(u, { code: inviteCode, name: u.id, city: 'Y' });
    await svc.runDraw(users[0], groupId);
    const r = await svc.markShipped(users[1], groupId, { photoKey: '../../etc/passwd' });
    expect(r.points).toBe(25);
  });
});
