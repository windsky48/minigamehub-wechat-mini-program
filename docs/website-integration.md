# MiniGameHub 网站接入

将 [points-client.js](../website/points-client.js) 放到网站服务端模块。通过已有登录会话取得稳定账号 ID 和昵称。网站后端使用环境变量 POINTS_API_BASE=https://YOUR_API_DOMAIN 和 WEBSITE_API_SECRET=YOUR_WEBSITE_API_SECRET。密钥与 EdgeOne 同名值一致，仅供受信任服务端使用。静态 H5 需由已有登录后端代理这些操作。

```js
import { pointsClient } from './points-client.js'

// 在网站服务端请求处理器内执行，session 来自网站的已验证登录态
const points = pointsClient(env.POINTS_API_BASE, env.WEBSITE_API_SECRET)
const account = { id: session.user.id, displayName: session.user.name }
const balance = await points.balance(account)
```

个人中心展示 balance.points。未绑定时由用户点击生成，网站同源 POST 接口执行 points.bindCode(account)，显示 bindCode 与 expiresIn 倒计时。该操作应沿用网站的 CSRF 防护。用户在小程序输入绑定码。回到页面或窗口恢复焦点后重新取余额，绑定等待期间可每 5 秒刷新直到成功或过期。记录页调用 points.history(account)。浏览器提交的 userId 不作为身份依据。

所有网站请求使用 Authorization: Bearer YOUR_WEBSITE_API_SECRET。POST 使用 application/json。成功响应为 {"success":true,"data":...}，失败为 {"success":false,"message":"..."}。400 参数错误，401 登录失效，403 禁止访问，409 绑定冲突或次数耗尽，429 限频，503 服务暂不可用。

| HTTP 路径 | 输入 | data |
|---|---|---|
| POST /api/website/bind-code | {"userId":"u123","displayName":"玩家"} | {"bindCode":"A18F3C02","expiresIn":300} |
| GET /api/points?userId=u123 | URL 编码账号 ID | userId、bound、points，绑定后另有 displayName、updatedAt（Unix 毫秒或 null）、remaining、limit、reward |
| GET /api/history?userId=u123 | URL 编码账号 ID | 最近 30 条数组，含 time（Unix 毫秒）、points、trans_id、status=credited |

userId 为 1–128 位字母数字或 _ : @ . - 。若网站已有积分，接入前需确认历史余额迁移及消费规则，避免重复叠加。

## 小程序接口

POST /api/auth/login 发送 {"code":"微信临时凭证"} 换取 token。其余接口使用该用户 Bearer token。GET /api/me 获取绑定状态和余额，POST /api/bind 提交 {"bindCode":"A18F3C02"}，同一微信标识每分钟最多尝试 5 次。POST /api/reward/prepare 发送 {} 返回 ticketId，GET /api/reward/status?ticketId=... 返回 credited。GET /api/history、GET /api/points 限当前用户。
