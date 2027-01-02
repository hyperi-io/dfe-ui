import { describe, expect, it } from 'vitest';

import { ownedBy } from './ownership';

/** An engine holding *existing*, recording each call it gets. */
const stack = (
  existing: string[] = [],
  answer: Record<string, unknown> = {},
) => {
  const held = new Set(existing);
  const calls: string[] = [];
  const send = async (method: string, path: string, body?: unknown) => {
    calls.push(`${method} ${path}`);
    if (method === 'POST') {
      const item = `${path}/${(body as { name: string }).name}`;
      if (held.has(item)) return { status: 409, json: { code: 'conflict' } };
      held.add(item);
      return { status: 201, json: answer };
    }
    if (!held.has(path)) return { status: 404, json: {} };
    if (method === 'DELETE') held.delete(path);
    return { status: 200, json: {} };
  };
  return { held, calls, owned: ownedBy(send) };
};

describe('ownedBy', () => {
  it('stops on a name already in use and leaves it where it is', async () => {
    const { held, calls, owned } = stack(['/sources/okta']);

    await expect(
      owned.create('/sources', '/sources/okta', { name: 'okta' }),
    ).rejects.toThrow('/sources/okta is already on this stack');
    await expect(owned.claim('/sources/okta')).rejects.toThrow(
      'already on this stack',
    );
    await owned.remove('/sources/okta');
    await owned.removeAll();

    expect(held).toContain('/sources/okta');
    expect(calls).not.toContain('DELETE /sources/okta');
  });

  it('shows the engine reason for a 409 on a name nothing holds', async () => {
    const refusal = { code: 'match_conflict' };
    const owned = ownedBy(async (method) =>
      method === 'POST'
        ? { status: 409, json: refusal }
        : { status: 404, json: {} },
    );

    await expect(
      owned.create('/sources', '/sources/a', { name: 'a' }),
    ).rejects.toThrow(`POST /sources -> 409: ${JSON.stringify(refusal)}`);
  });

  it('deletes what it created or confirmed, newest first', async () => {
    const { held, calls, owned } = stack(['/rules/theirs']);

    await owned.create('/rules', '/rules/a', { name: 'a' });
    await owned.create('/rules', '/rules/b', { name: 'b' });
    await owned.claim('/hunts/typed');
    held.add('/hunts/typed');
    owned.confirm('/hunts/typed');
    await owned.removeAll();

    expect([...held]).toEqual(['/rules/theirs']);
    expect(calls.slice(-3)).toEqual([
      'DELETE /hunts/typed',
      'DELETE /rules/b',
      'DELETE /rules/a',
    ]);
  });

  it.each([
    ['claimed and never confirmed', async () => {}],
    [
      'released after its own delete',
      async (owned: ReturnType<typeof ownedBy>) => {
        owned.confirm('/rules/a');
        owned.release('/rules/a');
      },
    ],
  ])('leaves an item another run made when it was %s', async (_, after) => {
    const { held, calls, owned } = stack();

    await owned.claim('/rules/a');
    await after(owned);
    held.add('/rules/a');
    await owned.removeAll();

    expect([...held]).toEqual(['/rules/a']);
    expect(calls).not.toContain('DELETE /rules/a');
  });

  it.each([
    ['held in the header', { status: 204, json: '', held: true }],
    ['held in the body', { status: 200, json: { review_required: true } }],
    ['not synced', { status: 202, json: { apps_sync_error: 'no repository' } }],
  ])('keeps a delete that is %s', async (_, answer) => {
    const owned = ownedBy(async (method) =>
      method === 'POST' ? { status: 201, json: {} } : answer,
    );
    await owned.create('/rules', '/rules/a', { name: 'a' });

    await expect(owned.removeAll()).rejects.toThrow('DELETE /rules/a ->');

    expect(owned.has('/rules/a')).toBe(true);
  });

  it('tries a delete again once what uses the item has gone', async () => {
    const held = new Set<string>();
    const owned = ownedBy(async (method, path) => {
      if (method === 'GET') return { status: 404, json: {} };
      if (path === '/library/used' && held.has('/sources/user')) {
        return { status: 409, json: { code: 'in_use' } };
      }
      held.delete(path);
      return { status: 204, json: null };
    });
    for (const item of ['/sources/user', '/library/used']) {
      await owned.claim(item);
      held.add(item);
      owned.confirm(item);
    }

    await owned.removeAll();

    expect([...held]).toEqual([]);
  });

  it('asks another route where the item has no GET', async () => {
    const asked: string[] = [];
    const owned = ownedBy(async (_, path) => {
      asked.push(path);
      return { status: 404, json: {} };
    });

    await owned.claim('/schemas/a', '/schemas/a/export');

    expect(asked).toEqual(['/schemas/a/export']);
    expect(owned.has('/schemas/a')).toBe(false);
  });

  it('replaces its own when the same name is created again', async () => {
    const { calls, owned } = stack();

    await owned.create('/sources', '/sources/a', { name: 'a' });
    await owned.create('/sources', '/sources/a', { name: 'a' });

    expect(calls).toEqual([
      'POST /sources',
      'DELETE /sources/a',
      'POST /sources',
    ]);
  });

  it.each([
    ['held for review', { review_required: true }],
    ['apps not synced', { apps_sync_error: 'no deploy repository' }],
  ])(
    'throws on a create that is %s, and still removes it',
    async (_, answer) => {
      const { held, owned } = stack([], answer);

      await expect(
        owned.create('/sources', '/sources/a', { name: 'a' }),
      ).rejects.toThrow('POST /sources -> 201');
      await owned.removeAll();

      expect([...held]).toEqual([]);
    },
  );
});
