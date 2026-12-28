# CC Assistant 数据库设计

版本 0.5 · 2026-12-27 · I-005 · [需求说明书](REQUIREMENTS.md) · [开发日志](DEVELOPMENT_LOG.md)

**读法**　第 1 节记录 `dev@b4aac9f` 到 I-002、Alembic `0006` 的真实结构。第 2 至 6 节中，设置表已经由 `0006` 实施，日记、目标、周计划和工时表仍是分期提案。下方 SQL 只用于空白测试库演练，生产变更通过 Alembic。当前业务库为 12 张业务表，只有设置表已从本轮新增功能落地。

**I-005 首页读取约定**　HOME-01、CAL-02、VIS-02 沿用 `0006`，不增加表、迁移或持久化摘要。月历和周进度读取 `/api/calendar`，按设置的周首日确认范围，系列由 `series_id` 标识，发生记录以 `rule_id + occurrence_date` 定位。进度仅统计已完成的发生记录，撤销保持不可恢复。普通事件没有打卡状态。旧时间来源、规则版本重叠和同日多次打卡仍受 R-01、R-03 限制。

近七日读取 `/api/daily-plans`，按 `date` 汇总 `is_consumed` 为真的条目。营养值是当前关联食物的每份值乘 `quantity`，不按勾选操作时刻重新分日。热量用食物的 `calories`，三类供能比例用碳水、蛋白质、脂肪克数分别乘 4、4、9 后归一化。没有记录或分母为零时不推断摄入或比例。食物目录修订可能改变历史估算，未提供独立营养快照。A-13、R-04 未解决前不接入整批餐单替换和重生成。

周卡按 `series_id + occurrence_date` 去重，同日不同规则版本只提供日历核对入口。完成状态优先于撤销状态，撤销优先于待打卡。周分母不含已撤销日期。这些只读汇总规则不修改实例或历史记录。

## 1. 现有数据库

依据 [迁移脚本](../backend/alembic/versions/)、[模型](../backend/app/models/)、[仓储](../backend/app/repositories/)和[服务](../backend/app/services/)。已从空白临时库跑完 `0001` 至 `0006`，逐表核对模型与迁移的表名、列名和设置约束。`alembic_version` 只管理迁移版本，不计入业务表。

### 1.1 数据字典

下表省略重复说明。除 `event_tags` 使用联合主键外，每表均有整数主键 `id`。`?` 表示可空，未加问号的字段必填。外键、排序、持续分钟、GI 值为整数。日期为 DATE，时刻为 DATETIME，每日钟点为 TIME。开关为 BOOLEAN，数量和营养量为 FLOAT，其他文本为 VARCHAR。既有表的 `created_at`、`updated_at`、日志 `completed_at` 使用库默认值或应用维护，`user_settings` 的 UTC Unix 秒由应用写入。

| 迁移与表 | 字段（省略单列主键） | 已有约束和查询索引 |
|---|---|---|
| 0001 `tags` | `name, color, icon?, description?, deleted_at?, created_at` | 名称全表唯一，软删后仍占名 |
| 0002 `events` | `title, description?, start_at, end_at?, is_all_day, deleted_at?, created_at, updated_at` | 索引 `start_at`，全天默认否 |
| 0002 `event_tags` | `event_id, tag_id` | 联合主键。物理删除事件级联，标签受限 |
| 0003 `recurrence_rules` | `series_id, title, description?, rrule, dtstart, dtend?, time_of_day?, duration_minutes?, category?, tag_id?, is_active, deleted_at?, created_at, updated_at` | 索引 `series_id`，标签删除受限。默认启用。未建版本区间互斥约束 |
| 0003 `task_instances` | `rule_id, occurrence_date, completed_at?, undone_at?, notes?, override_title?, override_time?, created_at, updated_at` | `(rule_id, occurrence_date)` 唯一，两列另有单列索引。规则物理删除级联 |
| 0003 `task_completion_log` | `rule_id, series_id, occurrence_date, completed_at, title_snapshot, tag_color_snapshot?, category_snapshot?, notes?` | 前三列各有索引，规则删除受限。仓储只读，打卡时追加 |
| 0004 `food_items` | `name, category?, serving_size, serving_unit, calories, protein_g, carb_g, fat_g, fiber_g, gi_value?, notes?, is_active, deleted_at?, created_at` | 营养克数默认 0，默认启用。按每份记录 |
| 0004 `meal_templates` | `name, day_type, description?, is_active, deleted_at?, created_at` | 默认启用。允许多份同类型模板 |
| 0004 `meal_template_items` | `template_id, meal_slot, food_id, quantity, sort_order` | 索引 `template_id`，模板删除级联，食物删除受限 |
| 0005 `daily_meal_plans` | `date, day_type, source, template_id?, notes?, created_at, updated_at` | `date` 唯一且另有索引。模板物理删除时外键置空 |
| 0005 `daily_meal_items` | `plan_id, meal_slot, food_id, quantity, is_consumed, consumed_at?, notes?, sort_order` | 索引 `plan_id`，计划删除级联，食物删除受限。默认未食用 |
| 0006 `user_settings` | `time_zone, week_starts_on, block_minutes, weekly_capacity_minutes?, version, created_at, updated_at` | 单例 `id=1`。周首日为 1 或 7，时间块为 1 至 1,440 分钟，容量为 0 至 10,080 分钟或空，版本从 1 递增。时间戳为 UTC Unix 秒 |

- `event_tags` 连接事件和标签。规则可以引用一个标签。实例和打卡日志均引用具体版本，`series_id` 跨版本标识同一系列。日志是打卡记录，撤销不追加记录，直接统计日志条数会多算。个人日记另存。
- 饮食模板及每日项目共用食物库。生成餐单时复制条目和数量，营养字段仍来自食物库。`day_type` 允许 `work / training / rest / compound`，`source` 为 `auto_from_template / manual / edited`，餐次为 `breakfast / lunch / dinner / snack / pre_workout / post_workout`。这些值由应用校验。
- 外键动作描述的是建表声明。I-002 已在应用和 Alembic 的每个 SQLite 新连接上执行 `PRAGMA foreign_keys = ON`，并在启动和迁移前检查外键完整性。`UPDATE deleted_at` 不触发物理删除限制。现有索引中没有旧设计提到的规则生效范围联合索引。
- `events.start_at` 等列不能单靠 SQLite 的 DATETIME 类型保留偏移。当前前端也提交无偏移字符串。不能直接将旧值一概视为 UTC。复现步骤和后果见 [I-001](DEVELOPMENT_LOG.md#i-001)。

## 2. 变更边界和需求映射

| 需求与验收 | 数据归属 | 实施时机 |
|---|---|---|
| SET-01、SET-02，A-01 至 A-02 | `user_settings`，既有 `events` 时间兼容 | 设置已实施。旧事件的时区来源仍待确认，未改写事件 |
| CAL-01，A-02、A-03、A-10、R-01 至 R-03 | 事件、标签、旧任务保留。新工作块由日历读接口合并 | 各功能接入时回归 |
| JRN-01、JRN-02，A-03 至 A-05 | `daily_journal_entries` 独立按日期查找 | 第二批 |
| GOL-01、GOL-02，A-06 至 A-07 | `goals → goal_phases / goal_tasks` | 第三批 |
| PLN-01、PLN-02，A-08 至 A-10 | `goal_weeks` 存周目标，`weekly_slots` 存时段模板，`work_blocks` 存已确认安排 | 第四批 |
| WRK-01、WRK-02，A-11 至 A-12 | `work_sessions` 存实际起止，进度按查询聚合 | 与第四批联合验收 |
| MEAL-01，A-13 | 现有餐单及条目，按条修改，保留已食用事实 | 接入饮食编辑前 |
| UX-01、VIS-01，A-14、R-05 | 共用写入版本、事务、时间格式、隐私与外键检查。浏览器主题只使用本地存储。导航位置、当天清单的展示顺序、设置预览的表格/分组呈现和装饰交互均无须持久化，不新增数据库字段、迁移或服务端偏好 | 每批 |

### 2.1 新表关系

```text
user_settings            单用户一条，确认前零条
daily_journal_entries    每个自然日最多一条，独立于事件
goals
  ├─ goal_phases         可选阶段
  ├─ goal_weeks          每目标、每周至多一条已确认的配额
  └─ goal_tasks          每任务恰属一个目标，可选同目标阶段
       ├─ weekly_slots   每行一个星期几的固定时段
       ├─ work_blocks    可来自同任务模板，也可手工安排
       └─ work_sessions  可指向同任务工作块，也可单独补记
```

已有 `task_instances` 用规则和日期定位，不能独立表示同一天的多个工作块。新表不生成 RRULE、不写旧打卡日志、不向 `events` 复制工作块。周配额与排期可分别存在。阶段不存预算副本。目标、任务和实际工时之间只保留一条汇总路径，避免多表连接将分钟数相乘。

### 2.2 存储约定

- 新表自然日存固定长度 ISO 日期文本，钟点存当地零点后的分钟数。业务层解析并验证合法日期、IANA 时区和夏令时。周首日使用 ISO 编号，1 为周一，7 为周日。`week_start` 存周首日期，避免跨年周序号歧义。
- 新表内的具体时刻、创建和修改时间使用 UTC Unix 秒整数。涉及工时的起止值必须对齐整分钟。API 返回带 `Z` 或明确偏移的时间字符串，客户端不能直接截取 UTC 日期作为本地日。旧表仍使用原类型，按第 5 节过渡。
- 设置页预览是既有 `user_settings` 四项值的两种响应式呈现。宽栏用表格，窄栏用按项目分组的比较清单，折行不改变值、提交载荷或版本。此为客户端布局决策，不产生结构迁移。
- `version` 从 1 递增。更新、删除和恢复都要同时匹配主键、旧版本和当前状态。零行命中先判断冲突或不存在。默认 409 提示刷新，非法值 422，找不到资源 404。首次创建用唯一键拒绝竞态。非空文本长度、去空白、合法日期、状态转换等由服务端再次校验。
- 下列 SQLite 草案以整数为主键，带 `?` 的含义在 SQL 中用可空列表示。写入时由应用提供时间戳。新关联默认限制物理删除。没有定义自动清理历史的级联。若将来支持多用户，应单独设计数据所属人和按用户唯一约束。`creation_key` 由客户端生成非空 UUID，并在重试时复用，服务端不得接受空串。

## 3. 新增表及约束（设置已实施，其余仍为提案）

以下 4 段 SQL 可按顺序在同一个 SQLite 空库执行。示例采用 SQLite 3.37 及以上的 `STRICT` 表，正式实施前检查部署版本和迁移工具兼容性。没有 `NOT NULL` 的普通列可空，整数主键由 SQLite 分配。日期通过规范化后与原串对比，应用仍需解析、校验取值范围。外键未写删除动作时使用默认 `NO ACTION`。

### 3.1 设置与日记

首次明确确认时插入设置，`id=1`。记录不存在即尚未设置。I-002 已通过 Alembic `0006` 实施 `user_settings`，使用 SQLite `STRICT` 表，时间戳为 UTC Unix 秒。每周容量是所有周共用的参考值，控制某周是否休息使用目标周配额。语言、主题等只有一个可用选项时不落库。心情和精力建议用可选的 1 至 5 级，未填不推断。日记使用覆盖删除行的全表唯一键，恢复时更新原行，日记表仍未实施。

```sql
PRAGMA foreign_keys = ON;

CREATE TABLE user_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    time_zone TEXT NOT NULL CHECK (length(trim(time_zone)) > 0),
    week_starts_on INTEGER NOT NULL DEFAULT 1 CHECK (week_starts_on IN (1, 7)),
    block_minutes INTEGER NOT NULL DEFAULT 60 CHECK (block_minutes BETWEEN 1 AND 1440),
    weekly_capacity_minutes INTEGER CHECK (weekly_capacity_minutes BETWEEN 0 AND 10080),
    version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
) STRICT;

CREATE TABLE daily_journal_entries (
    id INTEGER PRIMARY KEY,
    entry_date TEXT NOT NULL UNIQUE CHECK (date(entry_date, '+0 days') IS entry_date),
    title TEXT,
    body TEXT NOT NULL CHECK (length(trim(body)) > 0),
    mood INTEGER CHECK (mood BETWEEN 1 AND 5),
    energy INTEGER CHECK (energy BETWEEN 1 AND 5),
    deleted_at INTEGER,
    version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
) STRICT;
```

按日期范围查标记只投影 `entry_date` 并过滤 `deleted_at IS NULL`。按日查详情区分空白、正常、已删除。已删除仅返回日期、状态和恢复所需版本。日志、校验异常和访问地址不得携带日记内容。数据库的 `trim` 只处理部分空白，服务端还要拒绝制表符、换行及其他纯空白正文。

### 3.2 目标、阶段和任务

`start_date`、`due_date` 均含当天。目标的 `time_zone` 和 `week_starts_on` 在创建时复制，此后保持不变。优先级建议低、普通、高三档。期限分组为空表示动态按完整起止范围推导。阶段通过复合外键限制在同一目标。独立创建短任务时，同名目标和首个任务同事务新增。下文的 `creation_key` 是客户端每次新建操作生成并在重试时复用的唯一标识。

```sql
CREATE TABLE goals (
    id INTEGER PRIMARY KEY,
    creation_key TEXT NOT NULL UNIQUE CHECK (length(trim(creation_key)) > 0),
    title TEXT NOT NULL CHECK (length(trim(title)) > 0),
    description TEXT,
    start_date TEXT NOT NULL CHECK (date(start_date, '+0 days') IS start_date),
    due_date TEXT CHECK (date(due_date, '+0 days') IS due_date AND due_date >= start_date),
    time_zone TEXT NOT NULL CHECK (length(trim(time_zone)) > 0),
    week_starts_on INTEGER NOT NULL CHECK (week_starts_on IN (1, 7)),
    horizon_override TEXT CHECK (horizon_override IN ('short','medium','long')),
    priority TEXT CHECK (priority IN ('low','normal','high')),
    estimate_minutes INTEGER CHECK (estimate_minutes > 0),
    weekly_minutes INTEGER CHECK (weekly_minutes > 0),
    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active','paused','completed','archived')),
    version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
) STRICT;
CREATE INDEX ix_goals_status_due ON goals(status, due_date);

CREATE TABLE goal_phases (
    id INTEGER PRIMARY KEY,
    creation_key TEXT NOT NULL UNIQUE CHECK (length(trim(creation_key)) > 0),
    goal_id INTEGER NOT NULL REFERENCES goals(id),
    title TEXT NOT NULL CHECK (length(trim(title)) > 0),
    sort_order INTEGER NOT NULL DEFAULT 0,
    version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    UNIQUE (id, goal_id)
) STRICT;
CREATE INDEX ix_goal_phases_order ON goal_phases(goal_id, sort_order);

CREATE TABLE goal_tasks (
    id INTEGER PRIMARY KEY,
    creation_key TEXT NOT NULL UNIQUE CHECK (length(trim(creation_key)) > 0),
    goal_id INTEGER NOT NULL REFERENCES goals(id),
    phase_id INTEGER,
    title TEXT NOT NULL CHECK (length(trim(title)) > 0),
    due_date TEXT CHECK (date(due_date, '+0 days') IS due_date),
    priority TEXT CHECK (priority IN ('low','normal','high')),
    estimate_minutes INTEGER CHECK (estimate_minutes > 0),
    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active','paused','completed','archived')),
    version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (phase_id, goal_id) REFERENCES goal_phases(id, goal_id)
) STRICT;
CREATE INDEX ix_goal_tasks_status ON goal_tasks(goal_id, status, due_date);
CREATE INDEX ix_goal_tasks_phase ON goal_tasks(phase_id, goal_id);
```

### 3.3 周目标、固定时段和工作块

一周没有记录表示未确认，`target_minutes=0` 表示确认休息。只排时间不要求先写周目标。只有用户确认后才写入周目标，`source` 记录确认时依据的手填值、常规周目标或分摊建议，并保留为该周的数值快照。模板按目标所在地的星期和钟点解释，停用时保留原行。工作块通过任务找到目标，归属周由实际排期和目标周界确定。

```sql
CREATE TABLE goal_weeks (
    id INTEGER PRIMARY KEY,
    goal_id INTEGER NOT NULL REFERENCES goals(id),
    week_start TEXT NOT NULL CHECK (date(week_start, '+0 days') IS week_start),
    target_minutes INTEGER NOT NULL CHECK (target_minutes >= 0),
    source TEXT NOT NULL CHECK (source IN ('manual','default','suggested')),
    version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    CHECK (target_minutes > 0 OR source = 'manual'),
    UNIQUE (goal_id, week_start)
) STRICT;

CREATE TABLE weekly_slots (
    id INTEGER PRIMARY KEY,
    creation_key TEXT NOT NULL UNIQUE CHECK (length(trim(creation_key)) > 0),
    task_id INTEGER NOT NULL REFERENCES goal_tasks(id),
    weekday INTEGER NOT NULL CHECK (weekday BETWEEN 1 AND 7),
    start_minute INTEGER NOT NULL CHECK (start_minute BETWEEN 0 AND 1439),
    duration_minutes INTEGER NOT NULL CHECK (duration_minutes BETWEEN 1 AND 1440),
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    CHECK (start_minute + duration_minutes <= 1440),
    UNIQUE (id, task_id),
    UNIQUE (task_id, weekday, start_minute)
) STRICT;
CREATE INDEX ix_weekly_slots_task ON weekly_slots(task_id, is_active);

CREATE TABLE work_blocks (
    id INTEGER PRIMARY KEY,
    creation_key TEXT NOT NULL UNIQUE CHECK (length(trim(creation_key)) > 0),
    task_id INTEGER NOT NULL REFERENCES goal_tasks(id),
    slot_id INTEGER,
    origin_week_start TEXT CHECK (date(origin_week_start, '+0 days') IS origin_week_start),
    start_utc INTEGER NOT NULL CHECK (start_utc % 60 = 0),
    end_utc INTEGER NOT NULL CHECK (end_utc % 60 = 0 AND end_utc > start_utc),
    status TEXT NOT NULL DEFAULT 'planned'
        CHECK (status IN ('planned','closed','cancelled')),
    closed_at INTEGER,
    version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    CHECK ((slot_id IS NULL) = (origin_week_start IS NULL)),
    CHECK ((status = 'closed') = (closed_at IS NOT NULL)),
    FOREIGN KEY (slot_id, task_id) REFERENCES weekly_slots(id, task_id),
    UNIQUE (slot_id, origin_week_start),
    UNIQUE (id, task_id)
) STRICT;
CREATE INDEX ix_blocks_task_start ON work_blocks(task_id, start_utc);
CREATE INDEX ix_blocks_window ON work_blocks(start_utc, end_utc)
    WHERE status = 'planned';
```

手工块的两个来源字段均为空。模板生成的块始终保留原 `(slot_id, origin_week_start)`，包括已取消、已移动和已收尾的块。唯一键含取消行，数据库允许多行手工块的空来源。模板同周改星期也沿用原模板编号。跨周移动时在一个事务中取消旧块、创建目标周手工块，原周仍占用来源键。目标周如有同一时段候选，须按重叠规则处理。不得用覆盖式插入重新激活旧记录。

### 3.4 实际投入与更正

每行只记一段真实经过的时间。一次安排可以对应多条记录，独立补记时允许 `block_id` 为空。跨日、跨周的记录保留完整起止，读取时按边界切分。已作废行保留，`supersedes_id` 从新记录指向直接被替代的旧行。

```sql
CREATE TABLE work_sessions (
    id INTEGER PRIMARY KEY,
    creation_key TEXT NOT NULL UNIQUE CHECK (length(trim(creation_key)) > 0),
    task_id INTEGER NOT NULL REFERENCES goal_tasks(id),
    block_id INTEGER,
    start_utc INTEGER NOT NULL CHECK (start_utc % 60 = 0),
    end_utc INTEGER NOT NULL CHECK (end_utc % 60 = 0 AND end_utc > start_utc),
    supersedes_id INTEGER UNIQUE CHECK (supersedes_id <> id),
    voided_at INTEGER,
    version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (block_id, task_id) REFERENCES work_blocks(id, task_id),
    FOREIGN KEY (supersedes_id, task_id) REFERENCES work_sessions(id, task_id),
    UNIQUE (id, task_id)
) STRICT;
CREATE INDEX ix_sessions_task_start ON work_sessions(task_id, start_utc)
    WHERE voided_at IS NULL;
CREATE INDEX ix_sessions_window ON work_sessions(start_utc, end_utc)
    WHERE voided_at IS NULL;
CREATE INDEX ix_sessions_block ON work_sessions(block_id, task_id);
```

复合外键保证阶段、模板、工作块和更正记录各自的归属一致。外键允许引用已取消或已作废的行，应用仍须验证状态。原始时段、任务及替代关系不可原地改写。作废只更新作废时刻、版本及更新时间。更正时先按版本作废仍有效的原行，再插入同任务的新行，任一步失败一起回滚。再次更正只能从当前有效行继续，禁止回指或分叉。纯撤销可以只有作废动作。

## 4. 数据库能保证什么，应用必须保证什么

### 4.1 数据库直接保证

- 单用户设置只能是 `id=1`。日记日期、目标创建键、任务创建键、模板创建键和工作块创建键不能重复。
- 阶段只能引用同一目标，工作块只能引用同一任务的模板，工时更正只能引用同一任务的原记录。一个模板在同一周的发生身份由 `(slot_id, origin_week_start)` 唯一确定。
- 日期字段由 SQLite 做格式形状检查，年份和真实日历日期仍由应用解析。分钟字段的范围、非负估算、状态枚举和 `end > start` 由 `CHECK` 约束。固定时段不能跨当地午夜。
- 软删除的日记仍占用自然日唯一键。日记恢复应更新墓碑行，不能通过新建第二行绕过并发冲突。
- 外键检查必须在每个连接建立时启用，而不是只在迁移脚本中执行一次。应用启动自检 `PRAGMA foreign_keys`，非 1 时拒绝写入并记录配置错误。

### 4.2 不能只靠 DDL 保证

| 不变量 | 保存时的应用检查 |
|---|---|
| IANA 时区、0001–9999 的 `YYYY-MM-DD`、非空 UUID | 使用标准库解析并与规范化结果比较，拒绝年份 0000、负数和空键 |
| 设置所需的 IANA 数据不可用 | 设置 GET 与 PUT 返回 503，不保存任何值。启动日志提示安装 `tzdata`。进程会缓存可用时区列表，恢复时区数据后须重启后端再重试 |
| 目标任务截止日在目标日期范围内 | 在同一事务中锁定目标，检查 `goal_tasks.due_date` 位于 `start_date..due_date` |
| `goal_weeks.week_start` 对齐目标创建时保存的周首日 | 用目标快照的时区和周首日计算后比较，设置变更不重算旧目标 |
| 周目标未知和休息的区别 | 没有 `goal_weeks` 行表示未知，有行且 `target_minutes=0` 且 `source=manual` 表示休息。算法建议为 0 时不创建建议行 |
| 期限分组 1–14、15–90、91 天 | 按含首尾自然日计算，只是筛选标签，不写成数据库约束。无截止日为持续中 |
| 时区夏令时和重复时刻 | 先以目标时区解释本地星期和钟点。不存在的时刻拒绝，重复时刻要求用户选择偏移。再转 UTC 保存 |
| 工作块、实际投入之间的重叠 | 在写事务中 `BEGIN IMMEDIATE`。计划块之间、有效工时之间全局检查半开区间 `[start,end)`，首尾相接允许。有效工时可与它关联的计划块重叠；遇到其他任务的确认块须先取消或移动后再记工时。普通事件和旧周期安排重叠只提示，由用户决定 |
| 工时不得在未来、必须整分钟、跨目标不能重复统计 | 以服务端当前时刻校验，按 UTC 相减后按目标时区切分周边界。全局重叠检查，不能只查同一任务 |
| 模板确认幂等、移动和取消不被重建 | 保留来源键和取消墓碑，重试复用 `creation_key`，确认批次在一个事务中完成 |
| 任务或目标暂停、完成、归档后的排期 | 暂停期间不生成新块，旧块保留显示但不进入 `F`；恢复后才可继续记工时。完成或归档前取消未来块，正在进行的实际记录先结束或作废 |
| 工时纠正不分叉 | 同一事务先按版本作废当前有效行，再插入替代行。`UNIQUE(supersedes_id)` 防止两个替代项，替代项必须同任务且不能引用已作废行 |
| 乐观并发 | 更新、删除、恢复都带 `id + version + 当前状态` 条件，零行命中返回 409。批量确认校验预览版本，失败整批回滚 |

### 4.3 时间、夏令时和统计口径

`weekly_slots` 的星期和钟点是目标时区的墙上时间。生成时先构造带时区的当地起点，再按真实分钟加上时长并转为 UTC。日期和周归属使用转换后的目标时区日期，不能把 UTC 日期直接当作本地日期。夏令时跳过不存在的当地时间，重复的当地时间必须让用户选择偏移。实际工时按 UTC 起止相减，因此春季跳时和秋季回拨不会被本地时间直接相减误算。首版禁止模板块跨当地午夜，完整 1,440 分钟块只有从 00:00 开始才可保存。

`P` 统计本周所有未取消块的完整计划分钟，`F` 只统计目标与任务均为 active、状态为 `planned` 且 `end_utc > now` 的块，并按 `max(end_utc - max(start_utc, now), 0)` 向下取整到分钟。总量建议先用总预计减去全部有效实际，再扣未来已确认周的剩余配额，最后分给未确认周。已结束周的欠额不向未来滚入。当前未确认周的总目标显示值需加回该周已投入量。周目标未知、休息周与实际计划分别显示，不互相替代。提前结束必须先写入 `closed_at` 并改为 `closed`。已过去但仍为 `planned` 的块不产生负数，它的 `F` 为零并提示用户收尾或重新安排。周目标 `T` 未确认时显示“未设目标”，不能把未知当作零。

### 4.4 事务边界

- 设置保存使用单条条件写入。首次创建限定 `id=1` 并在主键冲突时跳过，更新匹配 `id=1` 和当前版本后将版本加一。两种操作都在事务内用 `RETURNING` 取得本次写入的快照，未命中则返回 409。成功提交后返回这份快照，避免读到其他请求的修改。丢失回执时使用原版本重试，不自动改用新版本再次写入。
- 后续的日记恢复、目标日期调整、任务换阶段、周确认和批量生成工作块各自在一个事务内完成。
- SQLite 应用启动时用新连接检查 `foreign_keys=1` 并运行 `foreign_key_check`，发现异常则拒绝启动。在线 Alembic 迁移在显式事务中依序执行迁移前检查、结构变更、Alembic 版本更新和迁移后检查，使预检或版本写入失败时结构变更一并回滚。每个 SQLite 连接均开启外键。离线 SQL 生成不会连接或预检目标数据库，实际执行前仍须使用在线迁移流程验证。
- 目标换日期前，事务内检查任务截止日、有效工作块、有效工时和已确认周。会产生歧义时拒绝整次更新，不做部分移动。
- 模板确认先锁定并重读预览版本，再检查目标状态、周边界、过期时间和重叠，最后一次性插入。任何一块失败都回滚。
- 跨周移动先把来源块改为 `cancelled`，再建立无来源键的目标周手工块。两步必须一起提交，失败时来源块恢复原状态。
- 工时纠正必须先作废旧行，再插入替代行。插入失败时旧行也恢复，汇总永远只计算 `voided_at IS NULL` 的行。已确认块只有被链接的任务工时可以与之重叠，且只能在同一事务内校验所有其他有效工时和任务计划块。

## 5. 迁移、备份与回滚

### 5.1 迁移顺序与回滚

**已实施的 `0005 → 0006`**　暂停写入，核对实际数据库路径和版本，使用 SQLite 备份功能生成独立快照，检查完整性及外键，先在副本上演练。[后端指南](../backend/README.md#升级备份与回滚)提供命令。升级只新增设置表，不创建默认行，不改动其他业务数据。迁移后核对版本、旧数据、`PRAGMA foreign_key_check` 和 `PRAGMA integrity_check`。

如果版本仍为 `0005`，且上次中断留下同名表，只有建表语句与迁移定义一致（忽略空白分隔差异）且表为空时才复用。结构不同、表内已有数据或外键有异常时停止并排查，不覆盖或清空。失败后先检查事务是否完整回滚，保留故障库，必要时从已核验的备份恢复。主动执行 `python -m alembic downgrade 0005` 会删除设置表，须先导出已确认设置并备份全库，降级后改用兼容的应用版本。

**后续提案**　迁移编号以 Alembic 当前 head 为准，建议按以下顺序实施。

1. 新增 `daily_journal_entries` 时，先运行空值、重复日期、外键连接自检。
2. `goals_and_tasks` 新增目标、阶段和任务，先执行目标日期与任务截止日的孤儿扫描。
3. `planning_blocks` 新增周目标、固定时段和工作块。模板发生身份必须在写入首个块前确认，禁止用普通唯一索引代替来源墓碑。
4. `work_tracking` 新增实际工时及纠正链。迁移前确认不存在重叠或未来历史记录，无法自动判断的记录进入待人工处理清单。
5. 单独修复既有时间、标签、周期任务和餐单缺陷，再把新页面接入日历聚合。新表不回写旧打卡日志。

每一步都先备份 SQLite 文件，记录 Alembic 版本和校验结果。生产库禁止直接执行本文件中的草案 DDL。迁移失败时恢复备份或执行对应 downgrade，并保留失败日志。若已向用户暴露新表数据，回滚前先导出 JSON 快照，避免只回滚结构而丢失用户内容。

### 5.2 现有数据兼容

旧事件的原始时区没有可靠来源时，不批量平移。先新增来源或解释字段，逐批让用户确认，确认前只修复 API 返回的明确偏移。现有标签、周期规则和餐单使用软删除与历史快照语义，不直接搬到新目标和工时表。启用外键前执行 `PRAGMA foreign_key_check`，发现孤儿行先修复或列入迁移阻断清单。

## 6. 本轮验证记录

四段 SQL 在 Python `3.11`、SQLite `3.51.2` 的内存库执行。自动化迁移测试只使用受路径校验保护的独立临时库，验证 `0001` 至 `0006`。早期手动迁移曾误连项目库，发生经过、修复和可核对的备份范围见[开发日志 I-002.5](DEVELOPMENT_LOG.md#i-002)。可在仓库根目录运行以下 Python 代码复验 DDL 和 SQLite 自检。

```python
from pathlib import Path
import re
import sqlite3

text = Path("docs/DATABASE.md").read_text(encoding="utf-8")
blocks = re.findall(r"```sql\n(.*?)\n```", text, re.S)
assert len(blocks) == 4
connection = sqlite3.connect(":memory:")
connection.executescript("\n".join(blocks))
assert connection.execute("SELECT count(*) FROM sqlite_master WHERE type='table'").fetchone() == (9,)
assert connection.execute("PRAGMA foreign_keys").fetchone() == (1,)
assert connection.execute("PRAGMA foreign_key_check").fetchall() == []
assert connection.execute("PRAGMA integrity_check").fetchone() == ("ok",)
```

- 内存库共建立 9 张表，包含 1 张已实施的设置表和 8 张草案表。`PRAGMA foreign_keys` 为 1，`PRAGMA integrity_check` 返回 `ok`。I-002 的 `0006` 设置表在空库升级后为 `STRICT`，应用连接的 `PRAGMA foreign_keys` 为 1。
- 重复日记日期、删除墓碑后再次新建同日记录和设置单例冲突均被拒绝。墓碑恢复按版本条件成功，旧版本更新命中 0 行。日期的真实合法性（例如 2026-02-30）由应用解析拒绝，SQLite 的日期函数只负责形状检查。
- 跨目标阶段、跨任务模板与工作块、错误任务的工时更正、非正时间区间、自指更正均被拒绝。
- 同一模板同一周重复确认、同任务重复星期和起点、跨午夜固定时段均被拒绝。取消原工作块后再次应用模板仍被来源唯一键阻止。
- 工时更正按“作废旧行再插入替代行”在错误任务时整批回滚。有效工时查询只统计未作废行，`PRAGMA foreign_key_check` 为空。

设置 API、并发版本控制和 `0006` 迁移已由 [15 项后端测试](../backend/tests/test_settings.py)验证。日记、目标、周计划和工时表仍是结构草案，需在对应迭代验证服务层和端到端行为。饮食表已在 `0004` 和 `0005` 实施，已食用条目的保护仍待 A-13 验收。

## 7. 设计决策与未决项

本版已采用的设计是日记墓碑占用日期唯一键、目标保存时区和周首日快照、模板发生保留来源身份、工时纠错采用作废加替代、周目标未知用“无行”表示、计划块和实际工时分别检查重叠且允许工时与所属块重叠。仍需在对应迭代开始前确认以下事项。

- 短中长期阈值是否采用含首尾 14、90 天的建议值。
- 未来日期是否允许写日记，软删除正文保留多久，是否提供永久清除。
- 旧事件时间的真实来源和批量兼容策略。
- 全天工作块是否需要开放。当前仅允许从当地 00:00 开始的 1,440 分钟块。
- 暂停目标的已有工作块是否继续显示为可执行。当前建议保留历史但不计入 `F`。
- 是否允许同一用户同时做多个任务。当前建议所有有效工时全局禁止重叠。
