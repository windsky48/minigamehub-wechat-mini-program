// Server only. Populate account from the authenticated website session.
export function pointsClient(baseUrl, apiSecret) {
  if (!baseUrl?.startsWith("https://") || !apiSecret)
    throw Error("Missing points configuration");
  async function call(path, body) {
    const response = await fetch(new URL("/api/" + path, baseUrl), {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + apiSecret,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      cache: "no-store",
      redirect: "error",
    });
    const result = await response.json();
    if (!response.ok || !result.success)
      throw Error(result.message || "积分服务异常");
    return result.data;
  }
  function userId(account) {
    if (account?.id == null || !String(account.id)) throw Error("请先登录");
    return String(account.id);
  }
  return {
    bindCode: (account) =>
      call("website/bind-code", {
        userId: userId(account),
        displayName: account.displayName,
      }),
    balance: (account) =>
      call("points?userId=" + encodeURIComponent(userId(account))),
    history: (account) =>
      call("history?userId=" + encodeURIComponent(userId(account))),
  };
}
