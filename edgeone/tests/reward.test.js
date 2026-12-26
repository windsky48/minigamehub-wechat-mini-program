import test from "node:test";
import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import { execute } from "../lib/api.js";

test("绑定、鉴权、验签、并发重放、故障恢复及限额", async () => {
  const map = new Map();
  let fail = true;
  const db = {
    async get(key) {
      return map.get(key);
    },
    async claim(key, data) {
      if (fail && key.startsWith("done/")) {
        fail = false;
        throw Error("interrupted");
      }
      if (!map.has(key)) map.set(key, data);
      return map.get(key);
    },
    async rows(prefix) {
      return [...map]
        .filter(([key]) => key.startsWith(prefix))
        .map(([, row]) => row);
    },
  };
  const env = {
    WEBSITE_API_SECRET: "site",
    AUTH_TOKEN_SECRET: "test",
    UNI_AD_SECRET: "secret",
    UNI_AD_ADPID: "unit",
  };
  function session(identity) {
    const data = identity.repeat(64) + "." + (Date.now() + 100000);
    return data + "." + createHmac("sha256", "test").update(data).digest("hex");
  }
  function call(route, body, query = "", token = session("a")) {
    return execute(
      route,
      new Request("https://example.invalid/?" + query, {
        headers: { Authorization: "Bearer " + token },
        method: body ? "POST" : "GET",
        body: JSON.stringify(body),
      }),
      env,
      db,
    );
  }
  const { bindCode } = await call("bind-code", { userId: "u" }, "", "site");
  await assert.rejects(call("prepare", {}));
  await call("bind", { bindCode });
  await assert.rejects(call("bind", { bindCode }, "", session("b")));
  function reward(ticket, tx, signature) {
    const sign =
      signature ||
      createHash("sha256")
        .update("secret:" + tx)
        .digest("hex");
    return call(
      "callback",
      undefined,
      new URLSearchParams({
        sign,
        user_id: ticket,
        trans_id: tx,
        provider: "china",
        platform: "weixin-mp",
        adpid: "unit",
      }).toString(),
      "",
    );
  }
  const { ticketId } = await call("prepare", {});
  assert.equal((await reward(ticketId, "first", "bad")).isValid, false);
  await assert.rejects(reward(ticketId, "first"), /interrupted/);
  const retries = await Promise.all(
    Array.from({ length: 8 }, () => reward(ticketId, "first")),
  );
  assert.ok(retries.every((row) => row.isValid));
  assert.equal((await reward(ticketId, "other")).isValid, false);
  assert.equal((await call("me")).points, 10);
  const tickets = await Promise.all(
    Array.from({ length: 9 }, () => call("prepare", {})),
  );
  await Promise.all(
    tickets.map((ticket, i) => reward(ticket.ticketId, "tx" + i)),
  );
  assert.equal(
    (await call("points", undefined, "userId=u", "site")).points,
    50,
  );
  assert.equal((await call("history")).length, 5);
  await assert.rejects(call("prepare", {}));
});
