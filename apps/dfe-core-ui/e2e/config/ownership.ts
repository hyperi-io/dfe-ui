/** One engine call that answers with its status rather than throwing. */
export type Send = (
  method: string,
  path: string,
  body?: unknown,
) => Promise<{ status: number; json: unknown }>;

type Held = { review_required?: boolean; apps_sync_error?: string | null };

const taken = (path: string, detail: string) =>
  new Error(
    `${path} is already on this stack${detail}. The journeys delete only what ` +
      'they created: remove or rename it, then run again.',
  );

/** What one spec file created, so teardown deletes that and nothing else. */
export const ownedBy = (send: Send) => {
  const made = new Set<string>();

  /** A write that has to be live: refused, held for review or not synced throws. */
  const applied = (
    what: string,
    { status, json }: Awaited<ReturnType<Send>>,
  ) => {
    const { review_required, apps_sync_error } = (json ?? {}) as Held;
    const live = status >= 200 && status < 300;
    if (!live || review_required || apps_sync_error) {
      throw new Error(`${what} -> ${status}: ${JSON.stringify(json)}`);
    }
  };

  const write = async (method: string, path: string, body?: unknown) => {
    const reply = await send(method, path, body);
    applied(`${method} ${path}`, reply);
    return reply.json;
  };

  const remove = async (item: string) => {
    if (!made.has(item)) return;
    const { status, json } = await send('DELETE', item);
    if (![200, 204, 404].includes(status)) {
      throw new Error(`DELETE ${item} -> ${status}: ${JSON.stringify(json)}`);
    }
    made.delete(item);
  };

  return {
    write,
    remove,

    has: (item: string) => made.has(item),

    /**
     * Stop on a name already in use, else own it before a journey types it, so
     * a step that fails after the engine stored it leaves nothing. *read* is
     * the route to ask where *item* itself has no GET.
     */
    claim: async (item: string, read = item) => {
      const { status, json } = await send('GET', read);
      if (status === 200) throw taken(item, '');
      if (status !== 404) {
        throw new Error(`GET ${read} -> ${status}: ${JSON.stringify(json)}`);
      }
      made.add(item);
    },

    /** POST *body* to *collection*. A second create of *item* replaces this run's own. */
    create: async (collection: string, item: string, body: unknown) => {
      await remove(item);
      const reply = await send('POST', collection, body);
      // A 409 is not always a taken name, so ask whether anything holds this one.
      if (reply.status === 409 && (await send('GET', item)).status === 200) {
        throw taken(item, `: ${JSON.stringify(reply.json)}`);
      }
      if (reply.status >= 200 && reply.status < 300) made.add(item);
      applied(`POST ${collection}`, reply);
      return reply.json;
    },

    /**
     * Delete everything still held, newest first, and report each failure. One
     * refused because another item uses it is tried again once that has gone.
     */
    removeAll: async () => {
      let failures: string[];
      let held: number;
      do {
        held = made.size;
        failures = [];
        for (const item of [...made].reverse()) {
          await remove(item).catch((error: Error) =>
            failures.push(error.message),
          );
        }
      } while (failures.length && made.size < held);
      if (failures.length) throw new Error(failures.join('\n'));
    },
  };
};
