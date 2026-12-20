import { describe, expect, it } from 'vitest';
import { SantaService } from '../amplify/functions/santa-api/service';
import { MemoryStore } from '../amplify/functions/santa-api/store';
import { localCedar } from './helpers/cedar';

describe('good deeds wall', () => {
  it('needs a photo for a deed, awards points, and counts cheers once per person', async () => {
    const svc = new SantaService(new MemoryStore(), () => new Date('2026-12-20T10:00:00Z'), localCedar);
    const a = { id: 'a' };
    const b = { id: 'b' };
    await svc.saveMe(a, { name: 'Asha', city: 'Pune' });
    await expect(svc.postDeed(a, { kind: 'deed', text: 'Gave blankets' })).rejects.toThrow(/photo/);
    await expect(svc.postDeed(a, { kind: 'deed', text: 'x', photoKey: '../etc' })).rejects.toThrow();
    const r = await svc.postDeed(a, { kind: 'deed', text: 'Gave blankets at the station', photoKey: 'deeds/a/1.jpg' });
    expect(r.points).toBe(15);
    await expect(svc.postDeed(b, { kind: 'memory', text: 'Snow in Manali' })).rejects.toThrow(/photo/);
    await svc.postDeed(b, { kind: 'memory', text: 'Snow in Manali', photoKey: 'deeds/b/1.jpg' });
    const list = await svc.listDeeds(b);
    expect(list.deeds).toHaveLength(2);
    expect(list.totalDeeds).toBe(1);
    const d = list.deeds.find((x) => x.kind === 'deed')!;
    await svc.cheerDeed(b, { id: d.id, createdAt: d.createdAt });
    const again = await svc.cheerDeed(b, { id: d.id, createdAt: d.createdAt });
    expect(again.cheers).toBe(1);
    expect((await svc.getMe(a)).stats.points).toBe(15);
    // three reports from different people hide a post
    for (const id of ['r1', 'r2', 'r3']) await svc.reportDeed({ id }, { id: d.id, createdAt: d.createdAt });
    expect((await svc.listDeeds(b)).deeds.find((x) => x.id === d.id)).toBeUndefined();
    // and nobody can flood the wall
    await svc.postDeed(a, { kind: 'memory', text: 'two', photoKey: 'deeds/a/2.jpg' });
    await svc.postDeed(a, { kind: 'memory', text: 'three', photoKey: 'deeds/a/3.jpg' });
    await expect(svc.postDeed(a, { kind: 'memory', text: 'four', photoKey: 'deeds/a/4.jpg' })).rejects.toThrow(/3 times a day/);
  });
});
