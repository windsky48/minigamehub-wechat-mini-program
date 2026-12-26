# 部署与上线检查

## EdgeOne Makers

1. 将仓库连接至 Makers，项目根目录选 edgeone，使用 Node.js 20，安装命令 npm ci，静态输出目录 public，无需前端构建。cloud-functions/api 下每个 JS 文件对应同名 /api 路径，使用 onRequestGet 或 onRequestPost。避免将 /api 重写到静态首页。
2. 启用私有 Blob，填写 [环境变量模板](../edgeone/.env.example) 中所有配置。BLOB_STORE_NAME 填实际存储名。AUTH_TOKEN_SECRET 和 WEBSITE_API_SECRET 分别生成独立的高熵随机值。云函数从 context.env 获取配置。测试与生产隔离存储及密钥。无需 KV。
3. 在控制台绑定 YOUR_API_DOMAIN，按提示设置 DNS 并等待有效 TLS 证书。仅使用正式 HTTPS 自定义域名。/api/* 禁用 CDN 缓存，保留查询参数和 Authorization，避免日志记录完整回调 URL、票据和绑定码。
4. 在 edgeone 目录执行 npm test。本地接入真实 Blob 时登录 EdgeOne CLI 并执行 edgeone makers dev -n YOUR_TEST_PROJECT。先检查 GET /api/me 无凭证返回 401，确认绑定码接口及强一致性读取正常。TODO 在目标项目压测 onlyIfNew 同键并发，验证只有一笔写入成功。
5. [接入网站](website-integration.md)，在网站登录后生成测试绑定码。

## 微信与 uni-ad

1. 复制 miniprogram/.env.example 到 miniprogram/.env.local，填正式 API、网站和广告位参数。编辑 src/manifest.json 中的 DCloud AppID 和微信 AppID。微信公众平台 request 合法域名添加 https://YOUR_API_DOMAIN。根据实际数据处理情况填写微信隐私保护指引，并替换隐私政策中的 YOUR_PRIVACY_CONTACT。
2. DCloud uni-ad 控制台选择实际应用和激励视频广告位，服务器回调选择“业务在传统服务器”，填写 https://YOUR_API_DOMAIN/api/reward/callback 。从该广告位配置获取 secret，仅写入 Makers 的 UNI_AD_SECRET。前端只配置公开广告位标识。禁止使用临时预览域名和 IP。
3. TODO 核实微信渠道及个人主体权限、工具类目和外部积分奖励是否获准。当前 uni-app 类型仅列出 adpid 和 adUnitId，services/rewarded-ad.ts 中 urlCallback.userId 是待验证的透传适配。确认该渠道能提供服务器回调、每次新建实例都能透传不同票据，并核实微信原生广告位与 DCloud 广告位的对应关系。若实际 SDK 要求不同，先修改该适配。未验证时生产保持 VITE_AD_ENABLED=false。
4. 在隔离测试环境设 VITE_AD_ENABLED=true，进入 miniprogram 执行 npm ci 和 npm run dev。微信开发者工具导入 dist/dev/mp-weixin，保持域名校验开启，使用真机预览。发布前 npm run build，导入 dist/build/mp-weixin 上传体验版。
5. 回调 GET 参数为 adpid、provider（china/global）、platform（weixin-mp）、sign、trans_id、user_id（本次 ticketId）及可选 extra。签名使用 SHA-256(secret + ":" + trans_id) 的小写十六进制。仅签名覆盖的交易号可用于验签，保护回调传输和日志，避免请求参数泄露。响应为 {"isValid":true} 或 {"isValid":false}。核对平台实际字段与重试策略。

## 发布前逐项验证

- [ ] 拒绝隐私协议时不登录，同意后可登录。未绑定不能看广告。过期、错误、他人用过的绑定码均被拒绝。
- [ ] 检查多个不同网站账号的隔离，确保网站仅从登录会话取 ID。
- [ ] 仅点击触发视频。加载失败、无填充、提前关闭没有奖励提示及新增流水。
- [ ] 连续两次完整观看均收到独立票据回调，前端先关闭和回调先到达均可确认。网站与小程序余额相同。
- [ ] 在测试存储验证无效签名、重复回调、并发最后一次奖励、跨零点重试和写入中断恢复。
- [ ] 配置实际隐私联系人、数据留存与删除流程。确认运营主体、广告渠道及审核资格后再打开生产广告开关并重新构建。
