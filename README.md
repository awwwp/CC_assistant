# CC Assistant

个人日历、任务规划与饮食助手。项目采用 Vue 3、TypeScript、FastAPI 和 SQLite。当前产品要求及实现进度以以下文档为准。

## 项目文档

- [需求说明书](docs/REQUIREMENTS.md) 记录目标、范围、优先级、业务规则、边界情况和验收场景。
- [数据库设计](docs/DATABASE.md) 区分当前 Alembic 结构和提议结构，记录关系、约束、事务与迁移注意事项。
- [开发日志](docs/DEVELOPMENT_LOG.md) 留存历史基线和每轮开发计划、验证结果、遗留事项。
- [原始功能设想](FEATURES.md) 和 [v1 技术设计](DESIGN.md) 保留早期背景与技术决策。新需求和当前实现状态以需求说明书与迭代日志为准。
- [后端指南](backend/README.md) 和 [前端指南](frontend/README.md) 提供本地安装、启动和 API 操作说明。

## 协作规则

每轮代码或数据库改动开始前，先在开发日志登记依据文档、需求编号、目标、计划范围和验收标准。完成后回填实际改动、验证证据、偏差和遗留事项，并同步更新受影响的需求与数据库文档。数据库结构只能通过 Alembic 迁移修改。历史记录不完整的既有开发统一归档到 I-000，不补造逐轮细节。详细模板见 [开发日志](docs/DEVELOPMENT_LOG.md)。

## 当前进度

已有后端日历、标签、一次性事件、周期规则与打卡接口、饮食数据接口和用户设置 API。前端已有月历、标签、事件编辑、`/settings` 设置页，以及 I-003 浅/暗主题与响应式当天清单。主题偏好留在当前浏览器，不与服务端或其它设备同步。日记、目标周计划和饮食界面仍待开发。设置表已通过 Alembic `0006` 实施。

## 在 Windows 上查看当前版本

以下步骤适用于已安装依赖、数据库已升级到 `0006` 的环境。首次安装或升级已有库，请先看[后端安装与备份指南](backend/README.md)和[前端安装指南](frontend/README.md)。

从项目根目录打开两个 PowerShell 窗口。第一个窗口启动后端，示例使用当前用户目录中的 Conda 环境。

```powershell
Set-Location backend
& "$HOME\.conda\envs\cc_assistant\python.exe" -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

第二个窗口启动前端。

```powershell
Set-Location frontend
npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

保持两个窗口运行，打开[月历](http://127.0.0.1:5173/)或[用户设置](http://127.0.0.1:5173/settings)。首页按所选日期显示当天安排，宽屏排在右侧，手机显示在月历下面。点击右上角切换浅色/暗色主题。主题只保存在当前浏览器；设置页的日期和时间偏好单独保存在服务端。首次打开设置时可预览，点击保存才会写入服务端。关闭服务时在各自窗口按 `Ctrl+C`。
