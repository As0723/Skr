# Python on Vercel

## 适用方向

Vercel Python Runtime 可用于部署 Python Functions。常见 Web 框架方向包括 FastAPI、Flask 和 Django；具体可用能力、入口约定与限制应以官方文档当前版本为准。

## 建议先查阅

- [Python Runtime](https://vercel.com/docs/functions/runtimes/python)
- [FastAPI on Vercel](https://vercel.com/docs/frameworks/backend/fastapi)
- [Flask on Vercel](https://vercel.com/docs/frameworks/backend/flask)
- [Django on Vercel](https://vercel.com/docs/frameworks/backend/django)

## 在终端搜索官方指南

```bash
npx vercel@latest kb search "Python"
npx vercel@latest kb search "FastAPI"
npx vercel@latest kb search "Flask"
npx vercel@latest kb search "Django"
```

## 项目接入前需要确认

1. Python 项目使用的框架和版本。
2. 项目入口文件及路由结构。
3. 依赖清单（通常为 `requirements.txt`）。
4. 环境变量名称（不要把密钥或私钥提交到 Git）。
5. 数据库、文件存储和外部 API 等运行时依赖。

当前 Skr 仓库原本只有一个简短 README，没有可识别的 Python 应用代码。因此这里先建立知识文档与搜索入口，不会虚构一个可部署的 Python 网站。
