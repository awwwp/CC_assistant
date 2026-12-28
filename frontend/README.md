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
- ✅ FE2：日历视图（FullCalendar 月视图，消费 `/api/calendar`，点某天切换当天清单，宽屏右侧常驻，手机在月历下方；完整月历路径为 `/calendar`）
- ✅ FE3：标签管理（`/tags`）+ 在日历上新建/编辑/删除一次性事件（备忘录功能）
- ✅ FE4：在日历上给周期任务打卡 / 撤销
- ✅ FE5：用户设置 `/settings`，已实现 [SET-01、SET-02](../docs/REQUIREMENTS.md) 第一批的设置保存、冲突处理、月历周首日和“今天”标记。桌面和 360px 视口已经浏览器模拟检查，未做手机实机验收
- ✅ I-004：[VIS-01](../docs/REQUIREMENTS.md) 完成全站页面级 UX/UI 规范与前端升级，覆盖日历、标签、设置、事件表单、确认弹窗、桌面侧栏和手机导航；加入原创可拖拽布面装饰
- ✅ I-005：[HOME-01、CAL-02、VIS-02](../docs/REQUIREMENTS.md) 新增月历优先首页、周期任务周进度和营养只读摘要；当天安排分组，图标、间距、站点图标统一。I-005.1 补齐打卡重试状态和 Edge 测试依赖，69 项测试、生产构建和五种模拟视口 Edge 检查通过，真实后端与手机实机尚未验收
- ✅ I-005.2：补齐日期路由切换、跨日更新及回执丢失后的状态核对。当前 78 项组件测试、生产构建和五种 Edge 视口均通过，真实后端只读检查通过；设置尚未配置，未进行写操作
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

测试工具和依赖版本以 `package.json` 与锁文件为准。首次安装或拉取依赖清单变更后执行一次 `npm install`，再运行测试。

## 开发

另一个终端按[后端指南](../backend/README.md)启动服务，监听 `127.0.0.1:8000`。

```powershell
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

打开[首页](http://127.0.0.1:5173/)、[完整月历](http://127.0.0.1:5173/calendar)或[用户设置](http://127.0.0.1:5173/settings)。可通过[健康检查](http://127.0.0.1:5173/health)确认代理能访问后端。

前端 dev server 把 `/api` 和 `/health` 代理到后端 `:8000`，所以浏览器只跟 :5173 同源通信，开发期无需 CORS。

## 其它命令

```powershell
npm run build        # 类型检查 + 生产构建到 dist/
npm run preview      # 本地预览构建产物
npm run type-check   # 只跑 vue-tsc 类型检查
npm run test         # 运行前端逻辑和页面组件测试
```

测试使用模拟请求，无需启动后端。组件测试会加载实际月历控件，在 jsdom 中验证交互和日期。浏览器回归需要 Microsoft Edge 和正在运行的前端开发服务器。先启动开发服务器，再运行 `npm run test:e2e`。该命令用 `playwright-core` 控制本机 Edge，不安装 Playwright 自带浏览器。场景会拦截全部 API 请求并返回合成数据，在 1440、1024、820、360 和 320px 视口检查首页与完整日历、时段分组、周期打卡同步、营养图表、背景动态效果、弹窗键盘焦点和两种主题。测试截图写入系统临时目录。该脚本不验证真实后端数据或手机实机表现。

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
