# backend

FastAPI + SQLAlchemy + Alembic backend for CC Assistant.

See [../README.md](../README.md) for current project documents. [../DESIGN.md](../DESIGN.md) retains the v1 data model and architectural decisions.

## 项目结构

```
backend/
├── app/
│   ├── config.py          # Pydantic Settings (env vars / defaults)
│   ├── db.py              # SQLAlchemy engine + Base + SessionLocal
│   ├── deps.py            # FastAPI dependencies (get_db)
│   ├── main.py            # FastAPI app entry
│   ├── models/            # SQLAlchemy ORM models
│   ├── schemas/           # Pydantic request/response schemas
│   ├── repositories/      # Data access layer (enforces invariants)
│   └── routers/           # FastAPI routers per domain
├── alembic/
│   ├── env.py
│   ├── script.py.mako
│   └── versions/          # migration scripts
├── alembic.ini
├── requirements.txt
└── README.md
```

## 当前进度

- ✅ Slice 1：骨架 + `tags` CRUD
- ✅ Slice 2：`events` + `event_tags`（一次性事件 + 多标签）
- ✅ Slice 3：`recurrence_rules` + `task_instances` + `task_completion_log`（周期任务 / 打卡 / 完成日志）
- ✅ Slice 4：`/api/calendar` 日历渲染（RRULE 展开 + 合并 events）
- ✅ Slice 5：`food_items` + `meal_templates` + `meal_template_items`（食物库 + 餐单模板）
- ✅ Slice 6：`daily_meal_plans` + `daily_meal_items` + day_type 推断 + 自动生成

**现有后端基础域已完成**——当前 Alembic `0006` 管理 12 张业务表，核心基础 endpoint 和用户设置 API 已接通。日记、目标周计划和饮食界面仍未实现，后续开发以仓库根目录的需求说明书和开发日志为准。

## 本地启动

在仓库根目录打开支持 Conda 的 PowerShell 或 Anaconda Prompt。首次搭建用 Python 3.11，SQLite 须为 3.37 或更高版本，以支持 `STRICT` 表。已有 `cc_assistant` 环境可跳过创建步骤。

```powershell
conda create -n cc_assistant python=3.11 -y
conda activate cc_assistant
cd backend
python -m pip install -r requirements.txt
```

后续从仓库根目录打开新终端，只需激活环境并进入 `backend`。以下命令都在该目录运行。核对 `DATABASE_URL` 环境变量及 `backend/.env`，默认数据库是当前目录下的 `cc_assistant.db`。

**仅首次创建空库**时运行 `python -m alembic upgrade head`。已有数据库需要升级时，先按下文「升级、备份与回滚」操作。启动应用不会自动升级数据库。

```powershell
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

打开[健康检查](http://127.0.0.1:8000/health)或[接口文档](http://127.0.0.1:8000/docs)。查看页面时，另开终端按[前端指南](../frontend/README.md)启动前端，进入[用户设置](http://127.0.0.1:5173/settings)。开发时可给启动命令加 `--reload`，Windows 出现文件监听或管道权限错误时用上面的普通启动方式。

## 用户设置 API

`GET /api/settings` 读取单用户设置。首次确认时向 `PUT /api/settings` 发送以下内容。后续修改应提交四项偏好和最近读取的 `version`，省略可选偏好会采用默认值。

```json
{
  "time_zone": "Asia/Taipei",
  "week_starts_on": 1,
  "block_minutes": 60,
  "weekly_capacity_minutes": null,
  "version": null
}
```

时区必须是有效 IANA 名称。周一为 1，周日为 7。时间块为 1 至 1,440 整分钟，每周可用时间为 0 至 10,080 整分钟。`null` 表示尚未设置，0 表示没有可用时间。

| 状态 | 含义与处理 |
|---|---|
| 200 | 返回设置、版本和 UTC 时间戳。首次保存时省略 `version` 或传 `null`，成功后版本为 1。以后每次成功保存递增 1 |
| 404 | GET 时尚未确认设置，仍可查看日历 |
| 409 | PUT 时版本不匹配或另一端抢先创建。保留草稿，重新 GET，对照后再决定是否提交 |
| 422 | PUT 字段不合法，按 `detail` 中的字段位置修改 |
| 503 | 服务缺少可用时区数据，读取和保存均不可用。安装依赖中的 `tzdata` 后重启服务，失败请求不会写入 |

## 独立运行后端测试

安装依赖后直接执行，无需启动开发服务或迁移个人库。

```powershell
python -m unittest discover -s tests -v
```

设置测试使用独立的 `.test-settings-*` 临时目录和本机随机端口，子进程会核对数据库路径。覆盖并发保存、时区校验、外键、离线 SQL、空库及旧库升级和回滚。下文手动调用接口会改动所连库，演练时请使用独立测试库。

## 其他接口手动验证

在 http://localhost:8000/docs 里：

**Tags（slice 1）**

1. `POST /api/tags` 创建一个标签：

   ```json
   { "name": "工作", "color": "#4F46E5", "icon": "briefcase" }
   ```

2. `GET /api/tags` 应返回这个标签
3. `PATCH /api/tags/{id}` 改颜色
4. `DELETE /api/tags/{id}` 软删除
5. `GET /api/tags` 应返回空数组（软删除已生效，但 DB 里行还在）

**Events（slice 2）**

需要先有至少一个 tag。

1. `POST /api/events` 创建一个一次性事件：

   ```json
   {
     "title": "出发去旅游",
     "description": "上海 -> 杭州",
     "start_at": "2026-06-12T09:00:00Z",
     "end_at": "2026-06-15T18:00:00Z",
     "is_all_day": false,
     "tag_ids": [1]
   }
   ```

2. `GET /api/events` 返回所有事件（含完整 tag 信息）
3. `GET /api/events?start=2026-06-01T00:00:00Z&end=2026-06-30T23:59:59Z` 按时间范围查
4. `PATCH /api/events/{id}` 改 `tag_ids` 或时间。注意：`tag_ids` 字段省略 = 不动；传 `[]` = 清空；传新数组 = 整体替换
5. `DELETE /api/events/{id}` 软删除

也可用 DBeaver 连 `backend/cc_assistant.db` 直接看 `events` / `event_tags` 表。

**Recurrence rules / instances / completion log（slice 3）**

需要先有至少一个 tag。

1. `POST /api/rules` 创建一条周期任务规则：

   ```json
   {
     "title": "打羽毛球",
     "rrule": "FREQ=WEEKLY;BYDAY=SU",
     "dtstart": "2026-01-01",
     "time_of_day": "18:00:00",
     "duration_minutes": 90,
     "category": "exercise",
     "tag_id": 1
   }
   ```

   注意返回的 `series_id` —— 这是该任务跨规则版本的稳定身份。

2. `POST /api/rules/{rule_id}/instances/2026-05-10/checkin`，body 可省略或传 `{"notes":"打了三局"}` → 返回 `TaskInstanceRead`，`status` 应为 `completed`，`completed_at` 已填

3. 同一个日期再 checkin 一次 → **409 conflict**（一次性写入约束）

4. `POST /api/rules/{rule_id}/instances/2026-05-10/undo` → `status` 变 `withdrawn`，`undone_at` 已填

5. 再 undo 一次、或对未打卡的日期 undo → **409 conflict**

6. `GET /api/completion-log?series_id={步骤 1 返回的 series_id}` → 返回那条 5/10 的打卡历史记录（即使撤销当前打卡，历史记录仍保留）

7. `PATCH /api/rules/{rule_id}`：
   - 只改 `title`（纯外观） → 原地更新
   - 改 `rrule` 不传 `effective_from` → **422**
   - 改 `rrule` 且 `effective_from` ≤ today → **422**
   - 改 `rrule` 且 `effective_from` 是未来日期 → 切版本，返回新规则；旧规则的 `dtend` 被截断为 `effective_from - 1`，新旧规则同 `series_id`

8. `GET /api/rules/series/{series_id}` → 看到该 series 下所有版本（按 `dtstart` 升序）

注意 slice 3 还没有「日历渲染」接口（RRULE 在某月份的展开 + 合并 events）——那是 slice 4。当前阶段只能通过 `GET /api/rules/{id}/instances` 看已被触动的具体日期记录，还看不到未打卡的「该出现但还没动」的待办格子。

**Calendar render（slice 4）**

把 slice 2 的 events 和 slice 3 的周期任务统一成「某月每天有什么」。前端日历视图的主要数据源。

1. `GET /api/calendar?start=2026-05-01&end=2026-05-31`

   响应结构：

   ```json
   {
     "start": "2026-05-01",
     "end": "2026-05-31",
     "days": {
       "2026-05-03": [
         {
           "type": "task",
           "rule_id": 1,
           "series_id": "abc-...",
           "occurrence_date": "2026-05-03",
           "title": "打羽毛球",
           "rrule": "FREQ=WEEKLY;BYDAY=SU",
           "time_of_day": "18:00:00",
           "duration_minutes": 90,
           "tag": { "id": 1, "name": "运动", "color": "#22C55E" },
           "status": "pending",
           "completed_at": null,
           "undone_at": null,
           "instance_id": null
         }
       ],
       "2026-05-10": [
         { "type": "task", ..., "status": "completed", "instance_id": 7 }
       ],
       "2026-05-12": [
         { "type": "event", "id": 1, "title": "出发去旅游", "tags": [...], ... }
       ]
     }
   }
   ```

   - 空的日期不出现在 `days` 里
   - 同一天内：events 按 `start_at` 时间排序在前，tasks 按 `time_of_day` 排序在后（全天 / 未设时间排到最后）
   - `instance_id` 为 null 表示该格子还没被打卡过（前端可以判断 "POST checkin 会新建一行 task_instance"）

2. 范围校验：
   - `start > end` → 400
   - `end - start > 366 天` → 400（防止 RRULE 在极大窗口爆炸）

3. 检查 slice 3 改规则后日历的反映：
   - 把"周日打羽毛球"改成"周六"，`effective_from = 下周一` → 当前周还是周日，下周开始变周六
   - 软删除规则 → 当前以前的日期保留待办格，未来的格子消失

注意「过去不变」的体现：即使你修改/软删了规则，过去日期的 `/api/calendar` 输出**不会变化**（因为旧版本规则的 `dtend` 截断保留了过去的展开能力）。

**Foods + Meal templates（slice 5）**

食物库 + 餐单模板。slice 6 会基于此自动生成「每日饮食」。

1. `POST /api/foods` 新建食物：

   ```json
   {
     "name": "燕麦片",
     "category": "grain",
     "serving_size": 50,
     "serving_unit": "g",
     "calories": 190,
     "protein_g": 6.5,
     "carb_g": 33,
     "fat_g": 3.5,
     "fiber_g": 5,
     "gi_value": 55,
     "notes": "慢碳，富含 β-葡聚糖"
   }
   ```

2. `GET /api/foods` 列出所有未软删的食物
3. `GET /api/foods?include_inactive=false` 还能进一步过滤掉 `is_active=False` 的（停用但未删的食物）
4. `PATCH /api/foods/{id}` 改任何字段；`DELETE` 软删除

5. `POST /api/meal-templates` 新建餐单（含 items）：

   ```json
   {
     "name": "工作日标准餐单",
     "day_type": "work",
     "description": "慢碳为主，避免午后困倦",
     "items": [
       { "meal_slot": "breakfast", "food_id": 1, "quantity": 1, "sort_order": 0 },
       { "meal_slot": "breakfast", "food_id": 2, "quantity": 1, "sort_order": 1 },
       { "meal_slot": "lunch",     "food_id": 3, "quantity": 1.5, "sort_order": 0 }
     ]
   }
   ```

   `day_type` 必须是 `work` / `training` / `rest` / `compound` 之一；`meal_slot` 必须是 `breakfast` / `lunch` / `dinner` / `snack` / `pre_workout` / `post_workout`。

6. `GET /api/meal-templates` 列表，items 内嵌完整 Food 信息

7. `PATCH /api/meal-templates/{id}` 改字段；**`items` 的语义**：
   - 字段不传 → items 不动
   - 传 `[]` → 清空所有 items
   - 传新数组 → **整体替换**（旧 items 全删，新 items 写入）
   这跟 events 的 `tag_ids` 行为一致

8. 引用不存在/已软删的 `food_id` → **400** + `Food IDs not found or deleted: [...]`
9. 同时多个 items 用同一个 `meal_slot` 是允许的（早餐可以两样东西）

**Daily plans + auto-generate（slice 6）**

前置：至少一个 `meal_template`（slice 5），且有些周期任务带 `category='exercise'` 或 `'work'`（slice 3）以便 day_type 推断有信号。

1. `POST /api/daily-plans/generate?date=2026-06-12`，body 可省略或：

   ```json
   { "force": false, "template_id": null, "day_type_override": null }
   ```

   - 服务会查 2026-06-12 这天的周期任务 → 看每条规则的 `category` → 推断 day_type（work / training / rest / compound）
   - 找一个匹配该 day_type 的活跃 `meal_template`（取最新 created_at）
   - 复制模板的 items 成 `daily_meal_items`，`source` 标记为 `auto_from_template`
   - **找不到模板** → 400 `No active meal template found for day_type='...'`
   - **该日期已有 plan** → 409；要覆盖请传 `{"force": true}`

2. `GET /api/daily-plans/2026-06-12` → 返回该日 plan，含完整 items 和内嵌 food 信息

3. `PATCH /api/daily-plans/2026-06-12`：
   - 改 `notes` / `day_type` → 原地更新；如果原 source 是 `auto_from_template`，会自动变 `edited`
   - 改 `items`（整体替换） → 同上；⚠️ 整体替换会**丢失** is_consumed 状态
   - 字段不传 → 不动

4. `POST /api/daily-plans/2026-06-12/items/{item_id}/consume`：
   - body 省略 或 `{"consumed": true}` → 标记已吃，`consumed_at = now()`
   - `{"consumed": false}` → 取消标记，`consumed_at = null`
   - 这是个自由切换的开关，**不像 task 打卡是终态**——吃饭这事儿没有那么仪式感，允许撤销

5. `POST /api/daily-plans/generate?date=...` 带 `{"template_id": 3}` → 跳过推断，直接用 3 号模板

6. `POST /api/daily-plans/generate?date=...` 带 `{"day_type_override": "training"}` → 强制 day_type，但仍用 day_type 找模板

7. `POST /api/daily-plans`（手动创建，不走 generate） → `source` 直接是 `manual`，PATCH 后保持 `manual`（不会变 edited）

8. `DELETE /api/daily-plans/2026-06-12` → 硬删除（plan 是派生的，可重新 generate）

9. `GET /api/daily-plans?start=2026-06-01&end=2026-06-30` → 列出某月所有已存在的 plan

注意 day_type 推断**只看周期任务的 category**，不看 events——events 没有 category 字段。如果某天主要由 events 定义性质（例如一次性的运动会），用 `day_type_override` 显式指定。

## 数据库管理

### 升级、备份与回滚

**备份已有 SQLite 库。** 暂停服务和其他写入。在 `backend` 目录的 PowerShell 中执行以下命令，以只读方式打开已配置的库，将完整快照写入用户目录下的新文件。核对原库和备份路径、版本、完整性结果 `[('ok',)]` 和外键异常列表 `[]`。若有异常先停止升级。把结果记入[开发日志](../docs/DEVELOPMENT_LOG.md)。

```powershell
@'
import sqlite3
from pathlib import Path
from uuid import uuid4
from app.config import settings
from sqlalchemy.engine import make_url

path = Path(make_url(settings.database_url).database).resolve(strict=True)
backup = Path.home() / f"cc_assistant-{uuid4().hex}.db"
source = sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)
copy = sqlite3.connect(backup)
source.backup(copy)
print(path, backup)
print(copy.execute("SELECT version_num FROM alembic_version").fetchall())
print(copy.execute("PRAGMA integrity_check").fetchall())
print(copy.execute("PRAGMA foreign_key_check").fetchall())
copy.close()
source.close()
'@ | python -
```

**升级。** 执行 `python -m alembic upgrade head`，成功后用 `python -m alembic current` 确认当前版本为 `0006`。该版本只新增设置表。在线迁移在同一事务内完成外键检查、结构变更和版本更新。启动时发现孤儿行也会中止。

**恢复。** 迁移失败时保留日志，先确认原版本及数据是否已自动回滚。需要恢复快照时，保留故障库及其附属文件，将经核验的备份复制到新路径，让 `DATABASE_URL` 指向这份副本，以兼容版本的应用复核数据后再恢复写入。快照不含备份后的改动。

**主动从 `0006` 降至 `0005` 会删除全部设置。** 若已有设置，先保存 `GET /api/settings` 的 JSON 响应。停写并重新备份当前库，确认可接受删除后执行 `python -m alembic downgrade 0005`，复核版本、外键和旧数据，切换至兼容 `0005` 的应用代码。详见[数据库设计 §5](../docs/DATABASE.md#5-迁移备份与回滚)。

### 新建 migration

修改 `app/models/` 后：

```powershell
alembic revision --autogenerate -m "add events table"
```

检查生成的 `alembic/versions/xxxx_*.py`，说明旧数据兼容、备份、外键检查和回滚方式。在隔离库验证后按上文流程升级。

## 设计约束（应用层强制）

详见 [../DESIGN.md](../DESIGN.md) §4.5。仓储层 (`app/repositories/`) 是约束的执行点：

- 软删除：所有 `list_*` / `get_*` 必须带 `deleted_at IS NULL` 过滤；删除走 `soft_delete` 而非 ORM `delete`
- 一次性字段（`completed_at` / `undone_at`）：仓储 update 时校验目标字段未被修改
- 只追加日志 (`task_completion_log`)：仓储不暴露 `update` / `delete`，只暴露 `append`
- 规则修改：`effective_date > today()` 强校验
- 设置时间戳以 UTC Unix 秒存储，接口返回带 `Z` 的时间。旧事件时区来源仍待确认，禁止批量平移。

新增 repository 时遵循这些约定。
