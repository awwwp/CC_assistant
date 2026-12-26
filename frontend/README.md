# frontend

Vue 3 + TypeScript + Vite frontend for CC Assistant.

See [../README.md](../README.md) for current project documents and [../DESIGN.md](../DESIGN.md) §3 for the stack and **custom-first UI** principle.

## 技术栈

- Vue 3 + TypeScript + Vite
- Pinia（状态）、Vue Router（路由）
- axios（HTTP，封装在 `src/api/client.ts`）
- 自定义组件 + scoped CSS + 设计 token（`src/styles/tokens.css`）
- 复杂组件按需引入：FullCalendar（FE2）。轻量过渡由 CSS 实现

## 当前进度

- ✅ FE1：脚手架 + API client + `/health` 连通性检查 + 基础布局
- ✅ FE2：日历视图（FullCalendar 月视图，消费 `/api/calendar`，点某天切换当天清单，宽屏右侧常驻，手机在月历下方）
- ✅ FE3：标签管理（`/tags`）+ 在日历上新建/编辑/删除一次性事件（备忘录功能）
- ✅ FE4：在日历上给周期任务打卡 / 撤销
- ✅ FE5：用户设置 `/settings`，已实现 [SET-01、SET-02](../docs/REQUIREMENTS.md) 第一批的设置保存、冲突处理、月历周首日和“今天”标记。桌面和 360px 视口已经浏览器模拟检查，未做手机实机验收
- ✅ I-003：[VIS-01](../docs/REQUIREMENTS.md) 统一日历、标签、设置和弹窗样式，加入当前浏览器保存的浅/暗主题、桌面当天安排栏和手机布局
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

本轮新增 Vitest、Vue Test Utils 和 jsdom。首次安装或拉取依赖清单变更后执行一次 `npm install`，再运行测试。

## 开发

另一个终端按[后端指南](../backend/README.md)启动服务，监听 `127.0.0.1:8000`。

```powershell
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

打开[月历](http://127.0.0.1:5173/)或[用户设置](http://127.0.0.1:5173/settings)。可通过[健康检查](http://127.0.0.1:5173/health)确认代理能访问后端。

前端 dev server 把 `/api` 和 `/health` 代理到后端 `:8000`，所以浏览器只跟 :5173 同源通信，开发期无需 CORS。

## 其它命令

```powershell
npm run build        # 类型检查 + 生产构建到 dist/
npm run preview      # 本地预览构建产物
npm run type-check   # 只跑 vue-tsc 类型检查
npm run test         # 运行日期与表单逻辑测试、设置和月历组件测试
```

测试使用模拟请求，无需启动开发服务。组件测试会加载实际月历控件，在 jsdom 中验证交互和日期。浏览器脚本需要开发服务器、可调用的 Playwright 模块和 Microsoft Edge。启动开发服务器后，可从 `e2e/` 目录运行 `node --test layout.cjs`。场景不会调用服务端写操作，会按桌面和 360px 视口检查布局、日期、弹窗焦点和主题，并将截图放在系统临时目录。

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
