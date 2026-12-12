# 小豆开放支付平台接入（独立模块）

本目录对应小豆开放平台接入包 1.0.0。原支付宝当面付接口保留，不覆盖。

## 新页面与接口

- 页面：`/xiaodou.html`
- 创建订单：`POST /api/xiaodou/create`
- 查询订单：`GET /api/xiaodou/status?out_trade_no=...`
- 异步通知：`POST /api/xiaodou/notify`

## 必须配置的 Vercel 环境变量

| 变量 | 用途 |
|---|---|
| `XD_BASE_URL` | 卖家门户「应用凭证」页下发的接入地址，不能从文档猜测 |
| `XD_APP_ID` | 小豆应用标识 |
| `XD_KEY_ID` | 上传商户公钥后平台回显的商户 `mkid_...` |
| `XD_PRIVATE_KEY_PEM` | 商户 RSA2 私钥，仅服务端保存 |
| `XD_DATABASE_URL` | PostgreSQL 连接串；Supabase/Vercel Serverless 请用 Supabase **Transaction pooler** 连接串（端口 6543），添加 `sslmode=require` |
| `XD_TRADE_SCOPE` | 可选：`PHYSICAL_FACE_TO_FACE` 或 `CARD_VIRTUAL`，必须与门户申报范围一致 |
| `XD_TIME_EXPIRE_SECONDS` | 可选：300–86400 秒 |

平台响应/事件公钥已按随包文档固定在服务端代码中；轮换时再通过环境变量 `XD_PLATFORM_PUBLIC_KEY_PEM` 覆盖。

## 数据库

先在 PostgreSQL 的独立 `xiaodou` schema 中执行 `db/xiaodou-schema.sql`。订单状态与事件去重使用持久化表；webhook 的 eventId 去重和订单状态迁移在同一数据库事务中完成。Vercel Serverless 数据库连接池上限为 1；数据库连接只在服务端，表已启用 RLS 且不授予浏览器角色访问。

## 门户必须人工完成

1. 建立/启用小豆开放平台应用并签署所需协议。
2. 在服务端本地生成 RSA2 密钥对，只上传公钥；私钥填入 Vercel 环境变量。
3. 将 Vercel 生产出口 IP 加入小豆门户白名单。
4. 在应用配置变更中提交 `https://ls0723.cn/api/xiaodou/notify`，并确认已生效。
5. 确认所需通道（支付宝/微信）及交易形态已放行。

## 安全约束

- 私钥绝不进入仓库或浏览器。
- 支付终态只认已验签 webhook 或服务端查单。
- 不记录 payUrl、qrCode、签名串、签名值或完整请求体。
- payUrl/qrCode 不写入 localStorage、sessionStorage 或 Cookie。
- 未配置数据库或凭证时接口 fail closed，不会回退到旧支付宝接口。
