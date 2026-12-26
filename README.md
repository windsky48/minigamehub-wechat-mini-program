# MiniGameHub 积分助手

小程序由 uni-app Vue 3 + Vite 构建，后端使用 EdgeOne Makers Node.js 文件路由和 Blob。当前余额为本服务累计广告积分，未包含已有网站余额、游戏金币或消费。

- [网站账号与积分接口](docs/website-integration.md)
- [部署、真机调试和上线检查](docs/deployment.md)
- [后端环境变量](edgeone/.env.example)
- [小程序环境变量](miniprogram/.env.example)

在仓库根目录使用 Node 20+ 和 npm。

```sh
npm ci --prefix edgeone
npm test --prefix edgeone
npm ci --prefix miniprogram
npm run build --prefix miniprogram
```

测试使用内存模拟条件写，涵盖身份绑定、回调验签、并发、故障恢复和每日限额。真实微信、广告平台、Blob 与网站联调见部署清单。

## 数据与恢复

登录后以 HMAC 生成微信账号标识，签发 24 小时令牌。AUTH_TOKEN_SECRET 同时用于账号映射，须备份，轮换前迁移映射。绑定通过不可覆盖的顺序记录实现双向唯一性。先写绑定记录再生成两个查询索引，中断后由相同账号再次提交有效码补齐。绑定码只能产生一次绑定，同账号重试返回成功。

广告一次性票据有效 15 分钟。签名只覆盖交易号，回调需携带服务端生成的随机票据作为 user_id。使用 transactions 固定交易归属，used 限制一票一笔。按交易首次受理时的北京时间和限额，从 0 开始依次条件创建 ledger 下的每日槽位。槽位本身即积分流水，重试命中同一交易时补写 done。并发最后一个名额先入账者获得，超额返回 isValid=false。只有回调完成入账后才返回成功。临时故障返回 503，依赖上游重试，须核对平台重试策略。

Blob 使用强一致读取和 onlyIfNew，需在目标环境验证同键并发排他性。余额按该账号全部流水求和，绑定时扫描全局绑定日志，适合小规模起步。规模增加时先评估请求量、时延及存储成本。过期码、票据、限频记录按逻辑失效，未自动清理。交易及去重记录长期保存。
