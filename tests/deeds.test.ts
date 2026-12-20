import { describe, expect, it } from 'vitest';
import { SantaService } from '../amplify/functions/santa-api/service';
import { MemoryStore } from '../amplify/functions/santa-api/store';

describe('good deeds wall', () => {
  it('needs a photo for a deed, awards points, and counts cheers once per person', async () => {
    const svc = new SantaService(new MemoryStore(), () => new Date('2026-12-20T10:00:00Z'));
    const a = { id: 'a' };
    const b = { id: 'b' };
    await svc.saveMe(a, { name: 'Asha', city: 'Pune' });
    await expect(svc.postDeed(a, { kind: 'deed', text: 'Gave blankets' })).rejects.toThrow(/photo/);
    await expect(svc.postDeed(a, { kind: 'deed', text: 'x', photoKey: '../etc' })).rejects.toThrow();
    const r = await svc.postDeed(a, { kind: 'deed', text: 'Gave blankets at the station', photoKey: 'deeds/a/1.jpg' });
    expect(r.points).toBe(15);
    await svc.postDeed(b, { kind: 'memory', text: 'Snow in Manali' });
    const list = await svc.listDeeds(b);
    expect(list.deeds).toHaveLength(2);
    expect(list.totalDeeds).toBe(1);
    const d = list.deeds.find((x) => x.kind === 'deed')!;
    await svc.cheerDeed(b, { id: d.id, createdAt: d.createdAt });
    const again = await svc.cheerDeed(b, { id: d.id, createdAt: d.createdAt });
    expect(again.cheers).toBe(1);
    expect((await svc.getMe(a)).stats.points).toBe(15);
  });
});
