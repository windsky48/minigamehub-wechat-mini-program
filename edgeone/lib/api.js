import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { storage } from "./blob.js";

const hash = (value) => createHash("sha256").update(value).digest("hex");
const id = () => randomBytes(16).toString("hex");
const equal = (a, b) =>
  timingSafeEqual(Buffer.from(hash(a)), Buffer.from(hash(b)));
const validId = (value) =>
  typeof value === "string" && /^[A-Za-z0-9_:@.-]{1,128}$/.test(value);
function requireThat(ok, message = "请求无效", status = 400) {
  if (!ok) throw Object.assign(Error(message), { http: status });
}
function config(env, key) {
  const value = env[key];
  if (!value || String(value).startsWith("YOUR_"))
    throw Error("Missing " + key);
  return value;
}
function positive(value) {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 1 || n > 1000000)
    throw Error("Invalid config");
  return n;
}

// An immutable ordered log serializes competing first bindings. Indexes are recoverable.
async function bind(db, identity, code) {
  requireThat(
    typeof code === "string" && /^[A-F0-9]{8}$/.test(code),
    "绑定码格式错误",
  );
  const key = hash(code);
  const target = await db.get("codes/" + key);
  requireThat(target?.expiresAt > Date.now(), "绑定码无效或已过期");
  const { userId, displayName } = target;
  const proposal = { identity, userId, displayName, codeHash: key };
  const existing = await db.rows("bindings/");
  function matches(row) {
    return row.identity === identity || row.userId === userId;
  }
  let row = existing.find(matches);
  for (let i = existing.length; !row; i++) {
    const winner = await db.claim("bindings/" + i, proposal);
    if (matches(winner)) row = winner;
  }
  requireThat(
    row.identity === identity && row.userId === userId,
    "账号已绑定",
    409,
  );
  await db.claim("site/" + hash(userId), row);
  await db.claim("wx/" + identity, row);
  return row;
}

async function callback(db, env, query, day, limit) {
  const transId = query.get("trans_id");
  const ticketId = query.get("user_id");
  const signature = query.get("sign") || "";
  const invalid = { isValid: false };
  const valid = { isValid: true };
  if (
    !validId(transId) ||
    query.get("adpid") !== config(env, "UNI_AD_ADPID") ||
    !["china", "global"].includes(query.get("provider")) ||
    query.get("platform") !== "weixin-mp" ||
    !equal(signature, hash(config(env, "UNI_AD_SECRET") + ":" + transId))
  )
    return invalid;

  const txn = hash(transId);
  if (await db.get("done/" + txn)) return valid;
  if (!/^[a-f0-9]{32}$/.test(ticketId)) return invalid;
  const ticket = await db.get("tickets/" + ticketId);
  if (!ticket) return invalid;
  const key = "transactions/" + txn;
  let record = await db.get(key);
  if (!record) {
    if (ticket.expiresAt <= Date.now()) return invalid;
    record = await db.claim(key, {
      ...ticket,
      ticketId,
      transId,
      day,
      limit,
      time: Date.now(),
    });
  }
  if (record.ticketId !== ticketId) return invalid;
  const owner = await db.claim("used/" + ticketId, { txn });
  if (owner.txn !== txn) return invalid;

  // Every retry scans from slot zero in the original day, including after midnight.
  const prefix = "ledger/" + hash(record.userId) + "/" + record.day + "/";
  for (let i = 0; i < record.limit; i++) {
    const winner = await db.claim(prefix + i, record);
    if (winner.transId === transId) {
      await db.claim("done/" + txn, { ticketId });
      return valid;
    }
  }
  return invalid;
}

export async function execute(route, request, env, db) {
  const query = new URL(request.url).searchParams;
  const limit = positive(env.DAILY_REWARD_LIMIT || 5);
  const points = positive(env.REWARD_POINTS || 10);
  const day = new Intl.DateTimeFormat("sv-SE", {
    timeZone: env.TIME_ZONE || "Asia/Shanghai",
  }).format(new Date());
  if (route === "callback") return callback(db, env, query, day, limit);
  const body =
    request.method === "POST" ? await request.json().catch(() => null) : {};
  requireThat(body && typeof body === "object");
  const mac = (value) =>
    createHmac("sha256", config(env, "AUTH_TOKEN_SECRET"))
      .update(value)
      .digest("hex");
  if (route === "login") {
    requireThat(validId(body.code));
    const params = new URLSearchParams({
      appid: config(env, "WECHAT_APPID"),
      secret: config(env, "WECHAT_APP_SECRET"),
      js_code: body.code,
      grant_type: "authorization_code",
    });
    const result = await fetch(
      "https://api.weixin.qq.com/sns/jscode2session?" + params,
    );
    const { openid } = await result.json();
    requireThat(result.ok && validId(openid), "微信登录失败", 401);
    const session = mac("wx:" + openid) + "." + (Date.now() + 86400000);
    return { token: session + "." + mac(session) };
  }

  const token =
    request.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1] || "";
  const site = equal(token, config(env, "WEBSITE_API_SECRET"));
  let account;
  if (site) {
    requireThat(
      ["bind-code", "points", "history"].includes(route),
      "无权限",
      403,
    );
    const userId = route === "bind-code" ? body.userId : query.get("userId");
    requireThat(validId(userId));
    if (route === "bind-code") {
      requireThat(!(await db.get("site/" + hash(userId))), "账号已绑定", 409);
      const bindCode = randomBytes(4).toString("hex").toUpperCase();
      const expiresIn = positive(env.BIND_CODE_TTL_SECONDS || 300);
      const data = {
        userId,
        displayName: String(body.displayName || userId).slice(0, 48),
        expiresAt: Date.now() + expiresIn * 1000,
      };
      if ((await db.claim("codes/" + hash(bindCode), data)) !== data)
        throw Error("Collision");
      return { bindCode, expiresIn };
    }
    account = await db.get("site/" + hash(userId));
    if (!account)
      return route === "history" ? [] : { userId, bound: false, points: 0 };
  } else {
    const [identity, expires, sign] = token.split(".");
    requireThat(
      /^[a-f0-9]{64}$/.test(identity) &&
        Number(expires) > Date.now() &&
        equal(sign || "", mac(identity + "." + expires)),
      "请重新登录",
      401,
    );
    requireThat(route !== "bind-code", "无权限", 403);
    if (route === "bind") {
      const minute = Math.floor(Date.now() / 60000);
      const nonce = id();
      for (let i = 0; i < 5; i++) {
        const entry = await db.claim(
          "attempts/" + identity + "/" + minute + "/" + i,
          { nonce },
        );
        if (entry.nonce === nonce) break;
        requireThat(i < 4, "请稍后再试", 429);
      }
      await bind(db, identity, body.bindCode);
      return { bound: true };
    }
    account = await db.get("wx/" + identity);
    if (!account && route === "me")
      return { bound: false, limit, reward: points };
    requireThat(account, "请先绑定网站账号", 403);
  }

  const { userId, displayName } = account;
  const rows = await db.rows("ledger/" + hash(userId) + "/");
  rows.sort((a, b) => b.time - a.time);
  if (route === "history")
    return rows
      .slice(0, 30)
      .map(({ time, points, transId }) => ({
        time,
        points,
        trans_id: transId,
        status: "credited",
      }));
  if (route === "status")
    return {
      credited: rows.some((row) => row.ticketId === query.get("ticketId")),
    };
  const remaining = Math.max(
    0,
    limit - rows.filter((row) => row.day === day).length,
  );
  if (route === "prepare") {
    requireThat(remaining > 0, "今日次数已用完", 409);
    const ticketId = id();
    await db.claim("tickets/" + ticketId, {
      userId,
      points,
      expiresAt: Date.now() + 900000,
    });
    return { ticketId };
  }
  return {
    bound: true,
    userId,
    displayName,
    remaining,
    limit,
    reward: points,
    points: rows.reduce((total, row) => total + row.points, 0),
    updatedAt: rows[0]?.time || null,
  };
}

export function handler(route) {
  return async ({ request, env }) => {
    const respond = (data, status = 200) =>
      Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
    try {
      const data = await execute(
        route,
        request,
        env,
        storage(config(env, "BLOB_STORE_NAME")),
      );
      return respond(route === "callback" ? data : { success: true, data });
    } catch (error) {
      if (!error.http) console.error("API failure", route, error.name);
      return respond(
        {
          success: false,
          message: error.http ? error.message : "服务暂时不可用",
        },
        error.http || 503,
      );
    }
  };
}
