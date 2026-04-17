# SQLite Viewer

一个基于 Web 的 SQLite 数据库查看器，使用 Python Flask 作为后端，提供表结构浏览、SQL 查询执行、数据行内编辑、表结构修改、数据导入导出等功能。

---

## 技术栈

- **后端**: Python 3 + Flask + flask-cors
- **前端**: 原生 HTML / CSS / JavaScript
- **编辑器**: CodeMirror 5（SQL 语法高亮 + 行号）
- **代码高亮**: Prism.js（SQL 速查表页面）
- **数据库**: Python 内置 `sqlite3` 模块

---

## 项目结构

```
SQLiteViewer/
├── app.py                  # Flask 后端入口
├── requirements.txt        # Python 依赖
├── run.sh                  # 一键启动/停止脚本（自动打开 Safari）
├── CLAUDE.md               # 本文档
├── db/                     # 数据库文件存放目录
│   ├── test.db             # 测试数据库（users / orders 表）
│   └── product.db          # 测试数据库（products 表）
└── static/
    ├── index.html          # 主页面
    ├── cheatsheet.html     # SQL 速查表页面
    ├── app.js              # 前端交互逻辑
    └── style.css           # 样式表
```

---

## 启动方式

### 方式一：一键脚本（推荐）

```bash
cd /Users/yangrui/Documents/SQLiteViewer
./run.sh start    # 启动服务并自动打开 Safari
./run.sh stop     # 停止服务
./run.sh restart  # 重启服务
./run.sh status   # 查看运行状态
```

### 方式二：手动启动

```bash
cd /Users/yangrui/Documents/SQLiteViewer
pip install -r requirements.txt
python app.py
```

服务默认运行在 `http://127.0.0.1:5001`

---

## 后端 API

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/databases` | 列出当前目录下所有 .db/.sqlite/.sqlite3 文件 |
| GET | `/api/current-db` | 返回当前默认数据库文件名 |
| GET | `/api/tables` | 列出当前数据库所有表 |
| GET | `/api/tables/<name>/schema` | 获取表结构（字段、索引、外键、建表 SQL）|
| POST | `/api/query` | 执行 SELECT 查询，返回结果 + 表名 + 主键 |
| POST | `/api/execute` | 执行 DDL/DML（INSERT/UPDATE/DELETE/CREATE 等）|
| DELETE | `/api/tables/<name>` | 删除表 |
| POST | `/api/tables/<name>/rename` | 重命名表 |
| POST | `/api/tables/<name>/add-column` | 给表添加字段 |
| POST | `/api/tables/<name>/update-row` | 根据主键更新单条数据 |
| POST | `/api/tables/<name>/insert-row` | 插入单条数据 |
| POST | `/api/tables/<name>/delete-row` | 根据主键删除单条数据 |
| POST | `/api/import` | 上传 .db 文件到项目目录 |

---

## 核心功能

### 1. 数据库切换
- 顶部下拉框可切换当前目录下的所有 SQLite 数据库文件
- 通过 URL 参数 `?db=xxx` 保持状态

### 2. 表结构查看
- 左侧列出所有数据表
- 点击表名后：
  - 自动执行 `SELECT * FROM "表名" LIMIT 100`
  - 显示查询结果表格
  - 「表结构」标签页展示：字段信息、索引、外键、完整建表 SQL

### 3. SQL 查询编辑器
- 使用 CodeMirror 实现 SQL 关键字高亮（红色关键字、蓝色数字、棕色字符串）
- 支持行号显示
- 提供「运行查询」和「执行更新」两个按钮

### 4. 行内编辑数据
运行单表 SELECT 查询后，结果表格支持以下操作（需包含主键）：
- **双击编辑**：非主键单元格双击可直接修改，按 `Enter` 保存，`Esc` 取消
- **添加数据**：结果表格上方显示「+ 添加数据」按钮，弹窗表单录入新行
- **删除数据**：每行末尾显示红色「删除」按钮，带二次确认
- 后端通过主键定位行，使用参数化查询防止 SQL 注入
- 操作成功后顶部显示绿色 Toast 提示

### 5. 表结构修改
- **新建表**：可视化表单添加字段（字段名 + 类型下拉框 + 默认值 + NOT NULL + 主键）
- **添加列**：弹窗表单，类型限制为下拉选择（TEXT/INTEGER/REAL/BLOB/NUMERIC/DATETIME）
- **重命名表**：左侧表名按钮触发
- **删除表**：左侧表名按钮触发，带二次确认

### 6. SQL 速查表
- 顶部菜单「SQL 速查」按钮，点击后在**新标签页**打开
- 覆盖 11 类常用 SQL 语法：增删改查、表结构、排序分页、聚合分组、JOIN、索引、事务、实用函数
- 每个代码块右上角带「复制」按钮
- 使用 Prism.js 进行 SQL 语法高亮

### 7. 导入数据库
- 顶部「导入数据库」按钮，选择本地 `.db`/`.sqlite`/`.sqlite3` 文件上传
- 后端会验证文件是否为有效 SQLite 数据库
- 上传成功后刷新顶部下拉框，**不会自动切换**当前数据库（避免左侧表列表突变）

### 8. 一键启动脚本
- `run.sh` 提供 `start/stop/restart/status` 命令
- `./run.sh start` 启动成功后**自动调用 Safari 打开 `http://127.0.0.1:5001`**
- 通过 `.app.pid` 文件追踪进程，避免重复启动或遗留孤儿进程

---

## 修改记录（最近）

- 优化项目目录结构：所有 `.db` 数据库文件统一放入 `db/` 目录，导入功能也保存到该目录
- 查询结果支持「+ 添加数据」和每行「删除」按钮，实现完整的单表增删改查
- 新增 `/api/tables/<name>/insert-row` 和 `/api/tables/<name>/delete-row` 接口
- 新增 `run.sh` 一键启动脚本，支持自动打开 Safari
- 导入数据库后不再自动切换，改为提示用户手动从下拉框选择
- 新建表 / 添加列使用表单式交互，类型为下拉框选择
- 添加操作成功后的 Toast 提示
- 修复静态资源路径问题（CSS/JS 使用 `/static/` 前缀）
