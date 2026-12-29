# UniGun Portal

<div align="center">
<img alt="Version 1.0.0" src="https://img.shields.io/badge/version-1.0.0-117567">
<img alt="Tests" src="https://img.shields.io/badge/tests-node%20--test-17776c">
<img alt="JavaScript" src="https://img.shields.io/badge/language-JavaScript-e9c34a">
<img alt="License MIT" src="https://img.shields.io/badge/license-MIT-blue">
</div>

[打开 UniGun Portal](https://unigun.hachile.org/)　[活动日历](https://events.hachile.org/)　[常用工具](https://tools.hachile.org/)

UniGun 是面向同济同学的校园工作台。可以查活动、找队友、选自习地点、记待办，分别授权 14 个站点同步收藏，也可以手动备份同济大学模拟器的存档。

[使用场景](#使用场景) / [账号与隐私](#账号与隐私) / [本地开发](#本地开发) / [接口与接入](#接口与接入) / [部署](#部署) / [参与维护](#参与维护) / [许可证](#许可证)

## 使用场景

| 目标 | 操作 |
| --- | --- |
| 打开常用站点 | 默认显示活动日历、常用工具、同济野史和国豪书院。到「应用中心」点击星标，最多固定 8 个应用 |
| 记录待办 | 在工作台添加、勾选或移除任务，最多保留 100 条 |
| 回顾收藏 | 在「校园日程」或「工具箱」切到「我的收藏」，可直接打开对应内容 |
| 收藏 AI 学习资料 | 在「同济校园」授权 [AI 学习指南](https://ai.hachile.org/#saved)，跨设备查看收藏的课程、论文与工具。学习进度留在浏览器中 |
| 查看健身收藏 | 在「同济校园」授权[同济健身网](https://muscle.hachile.org/#saved)，跨设备查看已收藏的运动场馆、体育课程指南和健身技巧。仅同步条目编号 |
| 收藏投票、创意和模型 | 从「投票、创意与评测」分别授权 [Vote](https://vote.hachile.org/#mine)、[Ideas](https://ideas.hachile.org/#saved) 和 [Bench](https://bench.hachile.org/#stars)。工作台显示各站的收藏数，点击可返回原站查看 |
| 同步校园收藏 | 从工作台进入[组队广场](https://team.hachile.org/)、[机会站](https://opp.hachile.org/)、[社团志](https://club.hachile.org/)、[失物招领](https://lost.hachile.org/)、[空教室](https://room.hachile.org/)、[饭团](https://tjfood.hachile.org/)或[接力](https://relay.hachile.org/)，核对站点后点「允许并返回」。授权后工作台显示各站收藏数 |
| 换设备继续游戏 | 在[同济大学模拟器](https://tjsim.hachile.org/#cloud)标题页选择 UniGun，在原设备手动备份，再在新设备恢复 |
| 用同一个身份参与讨论 | 在 [Hachile Forum](https://forum.hachile.org/) 选择 UniGun 登录，在工作台核对账号后点「允许并返回」。论坛只获得身份验证权限 |
| 管理授权 | 在「账号与安全」取消某站授权、退出当前会话或退出所有设备 |

页面右下角的 Hachi 站点助手可解答账号创建和收藏同步问题。助手由站点目录提供，嵌入脚本只向助手发送页面语言、路径和空片段，不发送账号、待办、收藏或查询参数。站点助手的对话记录独立于 UniGun 账号。详见[数据说明](https://site.hachile.org/terms/#privacy)。

## 账号与隐私

1. 点击「登录」，选择「创建账号」，填写昵称并在设备上创建通行密钥。昵称可重复，账号由随机 ID 区分。
2. 已登录时，可在「账号与安全」修改昵称。建议使用能同步的通行密钥，或在登录后五分钟内添加备用密钥。失去全部密钥后不能通过昵称找回账号。
3. 工作台与各站点分别保留访客数据，登录后可自行选择导入。工作台导入成功会清除其访客副本，各收藏站保留本机副本。校园站点同步的是收藏条目的编号，不传递投稿草稿、私信或管理凭据。
4. 站点授权仅在当前登录会话内生效。获授权的站点可以读取昵称和账号 ID，读写本站的收藏或存档，不能访问待办、密钥或其他站点的私人数据。模拟器仅在用户确认后上传角色名、进度和已解锁结局。每个账号有一个备份位，恢复会覆盖本机进度，保留已解锁的结局。若备份已在别处更改，请刷新后再决定是否覆盖。
5. 删除账号需要再次验证通行密钥。服务端删除账号、已登记的公钥、会话、授权及个人数据。各浏览器的本机访客数据和设备密码管理器中的凭证需自行清理。

Vote 仅同步主动收藏的投票编号，持有编号的人可以打开投票。投票选择、访问历史和管理权限不随收藏同步。Ideas 的收藏独立于支持票、投稿和合作申请。Bench 只同步模型编号，自测记录留在浏览器中。

论坛只读取昵称和账号 ID，用于核验发帖、回复和点赞的身份。它无法读写 UniGun 中的收藏、存档或待办。撤销授权或退出会话即会使未使用的论坛票据失效，论坛独立保存的内容不会随之删除。论坛入口保留在「账号与安全」的授权列表，校园应用目录保持原有范围。

账号服务使用 Cloudflare Workers 和 D1。服务端记录凭证公钥、会话摘要、昵称、收藏和待办等数据，不接收设备 PIN 或生物特征。会话 Cookie 仅发给账号接口域名，有效期为 30 天。每天清理过期会话和验证请求。

## 本地开发

使用 Node.js 22.16 或更新版本，在仓库根目录运行以下命令。

```sh
npm ci
npm run build
npm run db:local
npm test
npm run dev
```

打开 http://localhost:18787/ 。联调时按 [clients.js](docs/clients.js) 中的端口启动对应站点。`events`、`tools`、`team`、`opp`、`club`、`lost`、`room`、`tjfood`、`relay`、`tjsim` 依次使用 18790 到 18799。`vote`、`ideas` 和 `bench` 分别使用 18800、18801 和 18802。静态服务器需要为 `.mjs` 和 `.js` 返回 JavaScript 类型。各站统一使用 `localhost` 主机名。

AI 学习指南使用 `http://localhost:18804/`。同济健身网使用 `http://localhost:18803/`，从其仓库的 `docs/` 目录启动静态服务器。

论坛前端使用 `http://localhost:18805/`。同时运行 UniGun 与论坛的本地 Worker，论坛通过服务绑定调用下方的票据兑换接口。

`docs/` 是 Pages 发布目录。`npm run build` 更新浏览器端通行密钥模块、图标和第三方许可。`docs/directory.json` 包含公开条目的离线快照，日历优先显示最新的公开数据。需要更新快照时，将另两个仓库放在同级目录，运行 `node scripts/build.mjs --catalog`。

## 接口与接入

请求发送至 `https://unigun-api.hachile.org/api/`。使用 JSON POST 和 `credentials: 'include'`。接口根据浏览器发出的 Origin 判断客户端，写入时还会校验当前账号 ID。不会把会话令牌交给接入站点或放入回跳链接。

| 路径 | 功能 |
| --- | --- |
| `session` | 返回当前站点可见的数据，未授权时只返回 `{"user":null}` |
| `forum/ticket` | 仅供已授权的论坛来源调用，提交 `{user: user.id}`，返回 60 秒内有效的单次票据 `{ticket}` |
| `auth/start`、`auth/finish` | 在 Portal 发起并完成通行密钥注册、登录、增加密钥或删除账号 |
| `connect`、`disconnect` | 在 Portal 授权或撤销站点。接入站点只能撤销自己的授权 |
| `favorites` | 添加或移除本账号指定站点的收藏 |
| `save` | 模拟器读取、写入或清除本账号的存档。写入和清除需提供上次读取的版本，冲突时返回 409，单份存档上限为 192 KiB |
| `profile`、`pins`、`task`、`logout` | 在 Portal 修改昵称、管理应用和待办、退出会话 |

论坛从 `/?connect=forum` 进入授权页。授权后返回论坛根路径，查询参数为 `?unigun=connected`，不携带身份信息。每次需认证的操作单独取票，直接交给论坛后端。票据不写入链接、日志或浏览器存储。

论坛 Worker 的 `UNIGUN` 服务绑定指向 `unigun-portal` 的 `ForumLogin` 命名入口。该入口接受 JSON POST `/api/forum/redeem`，请求体为 `{ticket}`，有效时返回 `{user:{id,name}}`，无效或过期时返回 401。此接口未向公网开放。D1 只存票据摘要，兑换时原子删除，并复核会话及授权。

新接入需在 `docs/clients.js` 登记站点、来源端口和授权提示，通过 D1 迁移向 `connected_sites` 添加站点标识，并核对 `worker/access.js` 的访问范围和 `worker/index.js` 的输入校验。校园站与 Vote、Ideas、Bench 使用 [共用客户端](scripts/unigun.js)，在端口表添加站点后将脚本复制到新站的发布目录。仅在应用目录里放置链接不会获得账号权限。

## 部署

- GitHub Pages 从 `main` 分支的 `/docs` 发布，正式域名由 `docs/CNAME` 指定。
- 在自己的 Cloudflare 账号中创建 D1，按实际环境更新 `wrangler.jsonc` 的数据库绑定和 API 域名。同步更新前端、各站点客户端、内容安全策略和来源白名单。
- 先运行 `npm run db:remote` 迁移目标数据库，确认测试通过后运行 `npm run deploy` 发布 Worker。`LOCAL` 只用于本机开发。
- 使用独立测试账号验证各站的授权、保存、取消授权、退出与删除流程，测试后清理账号。

## 参与维护

应用中心只展示 [校园应用清单](docs/apps.js) 中的服务。旧版固定的站点若已下架，将不再显示或占用名额。工具箱只展示适合同学的条目，不会删除工具站中已有的收藏。

提交前运行 `npm test` 和 `npm run build`。修改授权范围时请补充跨站与跨账号隔离测试。反馈问题时写明站点名称、浏览器及复现步骤。请勿在公开 Issue 中粘贴登录回调链接、验证码、Cookie 或其他登录凭据。

## 许可证

本站代码采用 [MIT 许可证](LICENSE)。图标使用 [Lucide](docs/lucide-LICENSE.txt)，通行密钥功能使用 [SimpleWebAuthn](docs/passkeys-LICENSE.txt)。外链、活动资料及站点标识的权利归各自权利人所有。
