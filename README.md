# SQLite Viewer

一个基于 Web 的 SQLite 数据库查看器，让你通过浏览器就能完成数据库的浏览、查询、编辑和管理。

![Tech Stack](https://img.shields.io/badge/Backend-Python%20%2B%20Flask-blue)
![Frontend](https://img.shields.io/badge/Frontend-Vanilla%20JS-orange)
![Database](https://img.shields.io/badge/Database-SQLite-green)

---

## ✨ 功能特性

### 数据库管理
- 🔀 **多数据库切换**：顶部下拉框快速切换不同的 `.db`/`.sqlite`/`.sqlite3` 文件
- 📥 **导入数据库**：一键上传本地 SQLite 数据库文件到项目中
- 📂 **统一存储**：所有数据库文件自动存放在 `db/` 目录下

### 数据浏览与查询
- 📝 **SQL 编辑器**：基于 CodeMirror 5，支持 SQL 语法高亮和行号显示
- 🔍 **即时查询**：输入 SQL 后点击运行，结果以表格形式展示
- 📊 **表结构查看**：字段信息、索引、外键关系、完整建表语句一目了然

### 数据增删改查（CRUD）
运行单表 `SELECT` 查询后，如果结果包含主键，可直接在表格中操作：
- ✏️ **双击编辑**：双击单元格直接修改数据值，Enter 保存，Esc 取消
- ➕ **添加数据**：点击「+ 添加数据」按钮，表单式录入新记录
- 🗑️ **删除数据**：每行末尾的删除按钮，支持二次确认
- 🔒 **安全更新**：后端使用参数化查询，防止 SQL 注入

### 表结构修改
- 🆕 **新建表**：可视化表单配置字段（名称、类型下拉选择、默认值、NOT NULL、主键）
- ➕ **添加列**：弹窗式添加字段，数据类型限制为安全选项
- ✏️ **重命名表**：左侧表列表直接操作
- ❌ **删除表**：带二次确认的安全删除

### 开发辅助
- 📚 **SQL 速查表**：内置 11 类常用 SQL 语法参考（新标签页打开，支持一键复制）
- 🚀 **一键启动**：`run.sh` 脚本启动服务后自动打开 Safari

---

## 🚀 快速开始

### 环境要求
- Python 3.x
- macOS（一键启动脚本依赖 Safari）

### 安装与启动

```bash
# 1. 克隆项目
git clone https://github.com/YANGReal/SQLiteViewer.git
cd SQLiteViewer

# 2. 安装依赖
pip install -r requirements.txt

# 3. 一键启动（推荐）
./run.sh start
```

启动成功后，会自动在 Safari 中打开 `http://127.0.0.1:5001`。

### 其他命令

```bash
./run.sh stop      # 停止服务
./run.sh restart   # 重启服务
./run.sh status    # 查看运行状态
```

---

## 📖 使用指南

### 切换数据库
页面顶部下拉框会列出 `db/` 目录下所有数据库文件，点击即可切换。

### 执行 SQL 查询
1. 在左侧点击任意数据表，会自动填充 `SELECT * FROM "表名" LIMIT 100;`
2. 在编辑器中修改 SQL 语句
3. 点击「运行查询」查看结果，或「执行更新」运行 INSERT/UPDATE/DELETE/DDL

### 编辑表格数据
运行单表查询后，若结果包含主键：
- **双击**非主键单元格 → 输入新值 → 按 `Enter` 保存
- 点击表格上方的 **「+ 添加数据」** → 填写表单 → 确认插入
- 点击每行末尾的 **「删除」** 按钮 → 确认后删除该行

### 导入外部数据库
点击顶部的「导入数据库」按钮，选择本地的 `.db`/`.sqlite`/`.sqlite3` 文件即可上传。上传成功后，新数据库会出现在顶部下拉框中。

### 查看 SQL 速查表
点击顶部「SQL 速查」按钮，会在新标签页中打开常用 SQL 语句参考，支持一键复制。

---

## 🏗️ 项目结构

```
SQLiteViewer/
├── app.py                  # Flask 后端入口
├── requirements.txt        # Python 依赖
├── run.sh                  # 一键启动/停止脚本
├── README.md               # 项目说明
├── CLAUDE.md               # 项目技术文档
├── db/                     # 数据库文件目录
│   ├── test.db             # 测试数据库（users / orders 表）
│   └── product.db          # 测试数据库（products 表）
└── static/                 # 前端静态资源
    ├── index.html          # 主页面
    ├── cheatsheet.html     # SQL 速查表页面
    ├── app.js              # 前端交互逻辑
    └── style.css           # 样式表
```

---

## 🔌 API 接口

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/databases` | 列出 `db/` 目录下所有数据库文件 |
| GET | `/api/current-db` | 返回当前默认数据库文件名 |
| GET | `/api/tables` | 列出当前数据库所有表 |
| GET | `/api/tables/<name>/schema` | 获取表结构详情 |
| POST | `/api/query` | 执行 SELECT 查询 |
| POST | `/api/execute` | 执行 DDL/DML |
| DELETE | `/api/tables/<name>` | 删除表 |
| POST | `/api/tables/<name>/rename` | 重命名表 |
| POST | `/api/tables/<name>/add-column` | 添加字段 |
| POST | `/api/tables/<name>/update-row` | 更新单行数据 |
| POST | `/api/tables/<name>/insert-row` | 插入单行数据 |
| POST | `/api/tables/<name>/delete-row` | 删除单行数据 |
| POST | `/api/import` | 导入数据库文件 |

---

## 🔮 后续计划

- [ ] 查询结果导出 CSV / JSON
- [ ] 数据表分页（大数据量优化）
- [ ] 深色主题支持
- [ ] SQL 查询历史记录

---

## 📄 License

MIT License

---

> 如果你有任何建议或问题，欢迎提交 Issue 或 PR！
