import {describe, expect, it, vi} from 'vitest';
import {ReadScheduler} from './read-scheduler';

describe('passive read scheduling', () => {
  it('never starts a reserved read after the account is reset in the same turn', async () => {
    const scheduler = new ReadScheduler(1);
    const send = vi.fn(async () => 'old');
    const pending = scheduler.read('home', send);
    scheduler.reset();
    const rejection=pending.then(()=>undefined,error=>error);
    const result=await Promise.race([rejection,new Promise(resolve=>setTimeout(resolve,0))]);
    expect(result).toMatchObject({kind: 'staleContext'});
    expect(send).not.toHaveBeenCalled();
  });

  it('releases stale callers immediately while keeping native work bounded', async () => {
    const scheduler = new ReadScheduler(1);
    let fail!: (error: Error) => void;
    const first = scheduler.read('same', () => new Promise((_, reject) => { fail = reject; }));
    const queued = vi.fn(async () => 3);
    const other = scheduler.read('queued', queued);
    await Promise.resolve();
    scheduler.reset();
    const fresh = vi.fn(async () => 2);
    const next = scheduler.read('same', fresh);
    const duplicate = scheduler.read('same', fresh);
    const cancelled = Promise.allSettled([first, other]);
    const early = await Promise.race([cancelled, new Promise(resolve => setTimeout(resolve, 0))]);
    expect(fresh).not.toHaveBeenCalled();
    fail(Error('late network error'));
    expect(await next).toBe(2);
    expect(await duplicate).toBe(2);
    expect(fresh).toHaveBeenCalledOnce();
    expect(queued).not.toHaveBeenCalled();
    expect(early).toMatchObject([0, 1].map(() => ({status: 'rejected', reason: {kind: 'staleContext'}})));
  });
});
