import { getStore, PreconditionFailedError } from "@edgeone/pages-blob";

export function storage(name) {
  const store = getStore({ name, consistency: "strong" });
  return {
    get: (key) => store.get(key, { type: "json" }),
    async claim(key, data) {
      try {
        await store.setJSON(key, data, {
          onlyIfNew: true,
          cacheControl: "no-store",
        });
        return data;
      } catch (error) {
        if (!(error instanceof PreconditionFailedError)) throw error;
        const winner = await this.get(key);
        if (!winner) throw error;
        return winner;
      }
    },
    async rows(prefix) {
      const { blobs } = await store.list({ prefix });
      const rows = [];
      for (let i = 0; i < blobs.length; i += 12) {
        const batch = blobs.slice(i, i + 12);
        rows.push(
          ...(await Promise.all(batch.map((item) => this.get(item.key)))),
        );
      }
      if (rows.includes(null)) throw Error("Incomplete listing");
      return rows;
    },
  };
}
