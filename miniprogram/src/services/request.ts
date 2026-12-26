const env = import.meta.env;
export const website = env.VITE_WEBSITE_URL || "https://YOUR_WEBSITE_DOMAIN";
export const consent = () => uni.getStorageSync("privacy-v1") === true;
export function notice(error: unknown) {
  uni.showToast({
    title: error instanceof Error ? error.message : "请求失败，请重试",
    icon: "none",
  });
}

let token = "";
let signingIn: Promise<void> | undefined;
async function login() {
  const { code } = await uni.login({ provider: "weixin" });
  token = (await request("auth/login", { code })).token;
}
export async function request(
  path: string,
  body?: object,
  retry = true,
): Promise<any> {
  if (!consent()) throw Error("请先阅读并同意隐私政策");
  const base = env.VITE_API_BASE_URL;
  if (!base?.startsWith("https://") || base.includes("YOUR_"))
    throw Error("请先配置 API 域名");
  if (path !== "auth/login" && !token) {
    signingIn ??= login().finally(() => {
      signingIn = undefined;
    });
    await signingIn;
  }
  const result = await uni.request({
    url: base + "/api/" + path,
    method: body ? "POST" : "GET",
    data: body,
    header: token ? { Authorization: "Bearer " + token } : {},
    timeout: 10000,
  });
  if (result.statusCode === 401 && retry && path !== "auth/login") {
    token = "";
    return request(path, body, false);
  }
  const response = result.data as any;
  if (!response?.success) throw Error(response?.message || "服务暂时不可用");
  return response.data;
}
