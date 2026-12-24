# frontend

Vue 3 + TypeScript + Vite frontend for CC Assistant.

See [../README.md](../README.md) for current project documents and [../DESIGN.md](../DESIGN.md) §3 for the stack and **custom-first UI** principle.

## 技术栈

- Vue 3 + TypeScript + Vite
- Pinia（状态）、Vue Router（路由）
- axios（HTTP，封装在 `src/api/client.ts`）
- 自定义组件 + scoped CSS + 设计 token（`src/styles/tokens.css`）
- 复杂组件按需引入：FullCalendar（FE2）、anime.js（动画）

## 当前进度

- ✅ FE1：脚手架 + API client + `/health` 连通性检查 + 基础布局
- ✅ FE2：日历视图（FullCalendar 月视图，消费 `/api/calendar`，点某天弹详情抽屉）
- ✅ FE3：标签管理（`/tags`）+ 在日历上新建/编辑/删除一次性事件（备忘录功能）
- ✅ FE4：在日历上给周期任务打卡 / 撤销
- ✅ FE5：用户设置 `/settings`，按 [需求说明书](../docs/REQUIREMENTS.md) 的 SET-01、SET-02 第一批验收
- ⬜ 后续：日记、目标任务、周计划和实际投入，按需求编号与验收场景分轮实现
- ⬜ 后续：饮食界面，接入前先通过餐单保护场景 A-13

复杂周期规则暂缓扩展。每轮范围与进度以 [开发日志](../docs/DEVELOPMENT_LOG.md) 为准，响应式验收随每项功能进行。

## 环境要求

Node.js（用 nvm 管理的话）：

```powershell
nvm use 24.10.0
node -v   # 确认有版本号
```

## 首次安装

```powershell
cd frontend
npm install
```

> 后续某些切片会新增依赖（如 FE2 引入了 FullCalendar）。拉到新代码后若启动报 `Failed to resolve import`，再跑一次 `npm install` 即可。

## 开发

**前提：后端要先跑起来**（另一个终端，`uvicorn app.main:app --reload`，监听 :8000）。

```powershell
npm run dev
```

打开 http://localhost:5173 ——首页会显示「后端连接正常」（绿点）说明前后端打通了。

前端 dev server 把 `/api` 和 `/health` 代理到后端 `:8000`，所以浏览器只跟 :5173 同源通信，开发期无需 CORS。

## 其它命令

```powershell
npm run build        # 类型检查 + 生产构建到 dist/
npm run preview      # 本地预览构建产物
npm run type-check   # 只跑 vue-tsc 类型检查
```

## 目录结构

```
frontend/
├── index.html
├── vite.config.ts        # 含 /api、/health 代理
├── tsconfig*.json
├── env.d.ts
└── src/
    ├── main.ts           # 入口：挂载 Pinia + Router
    ├── App.vue           # 应用外壳（header + router-view）
    ├── router/           # 路由表
    ├── api/              # axios client + 各域接口封装
    ├── stores/           # Pinia stores（按域添加）
    ├── views/            # 页面级组件
    ├── components/       # 复用组件（按需添加）
    └── styles/           # tokens.css（设计变量）+ base.css（reset）
```
