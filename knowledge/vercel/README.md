# Vercel Knowledge Base CLI

## 搜索

```bash
npx vercel@latest kb search "Python"
npx vercel@latest kb search "Vercel Functions"
npx vercel@latest kb search "deployment"
```

搜索命令无需登录；需要本机安装 Node.js/npm，并且终端可以访问网络。

## 查看最新指南与读取指南

```bash
# 查看最新指南
npx vercel@latest kb

# 按 slug 或 URL 将指定指南输出为 Markdown
npx vercel@latest kb inspect <guide>
```

注意：`<guide>` 是搜索结果返回的指南 slug 或 URL，不要直接把占位符原样执行。

## 官方资料

- [Vercel CLI：Knowledge Base](https://vercel.com/docs/cli/kb)
- [Vercel Agent Resources](https://vercel.com/docs/agent-resources)
- [Vercel Python Runtime](https://vercel.com/docs/functions/runtimes/python)

## 常见问题

- `npx` 不存在：安装 Node.js（包含 npm/npx）后重试。
- 网络错误：检查终端网络、代理和 DNS。
- 找不到指南：尝试更具体或更宽泛的关键词，例如 `Python runtime`、`FastAPI`、`Flask`。
