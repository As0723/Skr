# SKR 支付中心

SKR 支付中心是一个部署在 Vercel 的支付宝当面付收银台，支持客户自行输入付款金额。

## 网站

- 收银台：<https://kb.ls0723.cn>
- Vercel 项目：<https://vercel.com/ovvvo95588-7001/skr-knowledge-hub>
- GitHub 仓库：<https://github.com/As0723/Skr>

## 支付能力

- 自定义付款金额：人民币 ¥0.01–¥100,000.00
- 支付宝当面付：服务端创建预下单并返回二维码
- 支付结果：服务端调用支付宝交易查询接口确认
- 异步通知：RSA2 验签后确认通知来源
- AppID：`2021004134675067`

## 部署配置

在 Vercel 项目 Settings → Environment Variables 中配置：

- `ALIPAY_APP_ID`（已配置）
- `ALIPAY_PRIVATE_KEY`（待填写，必须保密）
- `ALIPAY_PUBLIC_KEY`（待填写）
- `ALIPAY_KEY_TYPE`（当前为 `PKCS8`；按密钥实际格式调整）
- `ALIPAY_NOTIFY_URL`（已配置为收银台回调地址）

不得将应用私钥提交到 GitHub 或前端代码。

## 支付宝接入说明

详见 [支付宝收银台接入文档](knowledge/alipay/README.md)。

## 原技术知识资料

原有知识库资料保留在仓库中：

- [知识库总入口](knowledge/README.md)
- [Vercel Knowledge Base CLI](knowledge/vercel/README.md)
- [Python on Vercel](knowledge/python/README.md)
- [维护与安全规范](knowledge/MAINTENANCE.md)
