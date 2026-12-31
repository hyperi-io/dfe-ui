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
    await expect(owned.requireFree('/sources/okta')).rejects.toThrow(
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

  it('deletes what it created or adopted, newest first', async () => {
    const { held, calls, owned } = stack(['/rules/theirs', '/hunts/typed']);

    await owned.create('/rules', '/rules/a', { name: 'a' });
    await owned.create('/rules', '/rules/b', { name: 'b' });
    owned.adopt('/hunts/typed');
    await owned.removeAll();

    expect([...held]).toEqual(['/rules/theirs']);
    expect(calls.slice(-3)).toEqual([
      'DELETE /hunts/typed',
      'DELETE /rules/b',
      'DELETE /rules/a',
    ]);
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
