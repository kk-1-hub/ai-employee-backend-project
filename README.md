# Backend Project

这是从原仓库中拆分出的后端独立项目。

目录来源：

- 原路径：`ai-employee-miniprogram/server`

启动方式：

```bash
npm install
cp .env.example .env
npm run dev
```

常用命令：

```bash
npm run dev
npm run worker
npm run test
npm run lint
```

说明：

- 当前目录已包含后端源码、数据库脚本和运行配置
- `node_modules` 与 `dist` 没有复制，需在本目录单独安装依赖
- 与前端已完全物理分离，可独立开发、独立部署
