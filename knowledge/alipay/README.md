# 支付宝收银台接入说明

## 当前方案

- 网站：`https://kb.ls0723.cn`
- AppID：`2021004134675067`
- 收款方式：客户自行输入金额（人民币）
- 支付产品：支付宝当面付二维码
- 创建订单：`POST /api/alipay/create`
- 查询订单：`GET /api/alipay/status?out_trade_no=...`
- 异步通知：`POST /api/alipay/notify`

## Vercel 环境变量

请在 Vercel 项目 Settings → Environment Variables 中配置：

| 变量名 | 内容 |
| --- | --- |
| `ALIPAY_APP_ID` | 已配置：`2021004134675067` |
| `ALIPAY_PRIVATE_KEY` | 应用私钥 PEM 内容 |
| `ALIPAY_PUBLIC_KEY` | 支付宝公钥 PEM 内容 |
| `ALIPAY_KEY_TYPE` | 密钥格式；默认 `PKCS8`，若密钥为 PKCS1 请设置为 `PKCS1` |
| `ALIPAY_NOTIFY_URL` | 可选；默认 `https://kb.ls0723.cn/api/alipay/notify` |

**私钥和支付宝公钥不得提交到 GitHub、网页前端或聊天消息中。** 仅通过 Vercel 环境变量安全配置；在 Vercel 页面添加时选择 Sensitive/Encrypted（敏感加密）类型。请确认支付宝开放平台中的应用公钥与这里使用的应用私钥为同一对密钥。

## 上线前条件

1. AppID 对应应用已签约并开通当面付产品权限。
2. 应用加签方式为 RSA2。
3. 应用私钥和支付宝公钥正确，密钥格式与 `ALIPAY_KEY_TYPE` 一致。
4. `kb.ls0723.cn` DNS 已指向本 Vercel 项目，HTTPS 可用。当前 Vercel 检测到该域名 DNS 尚未正确配置；在 Cloudflare 添加 `CNAME`：名称 `kb`，目标 `14ef1ef6f87f8398.vercel-dns-017.com`，代理状态选 `DNS only`（灰云），TTL 选 Auto。只改 `kb` 这条记录，不要改 `ls0723.cn` 根域名现有记录。
5. 支付宝后台允许当前应用调用 `alipay.trade.precreate`。

## 安全与订单状态

- 金额在服务端校验，范围为 0.01 至 100000.00 元，最多两位小数。
- 每次创建订单由服务端生成唯一商户订单号。
- 前端不会自行认定支付成功；页面通过服务端调用支付宝交易查询接口确认状态。
- 异步通知使用 SDK 的 RSA2 通知验签，并校验 AppID 和订单编号。
- 当前版本未配置持久化订单数据库；通知只做验签并记录服务端日志，订单状态以支付宝交易查询结果为准。若要做财务对账、退款管理或自动发货，需要再接入持久化数据库。

## 官方资料

- [支付宝当面付预创建接口](https://developer.alibaba.com/docs/api.htm?apiId=862&docType=4)
- [支付宝 Node.js SDK](https://github.com/alipay/alipay-sdk-nodejs-all)
