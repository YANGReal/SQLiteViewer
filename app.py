import os
import re
import sqlite3
import json
from flask import Flask, request, jsonify, send_from_directory
from werkzeug.utils import secure_filename
from flask_cors import CORS

app = Flask(__name__, static_folder='static')
CORS(app)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_DIR = os.path.join(BASE_DIR, 'db')
os.makedirs(DB_DIR, exist_ok=True)

DB_PATH = os.environ.get('DB_PATH', None)


def _resolve_db_path(name_or_path):
    """将数据库名解析为完整路径"""
    if not name_or_path:
        return None
    if os.path.isabs(name_or_path):
        return name_or_path
    # 如果已经是 db/ 开头的相对路径，直接返回
    if name_or_path.startswith('db/'):
        return os.path.join(BASE_DIR, name_or_path)
    return os.path.join(DB_DIR, name_or_path)


def get_db_path():
    global DB_PATH
    db_param = request.args.get('db') if request else None
    if db_param:
        return _resolve_db_path(db_param)
    if DB_PATH:
        return _resolve_db_path(DB_PATH)
    # 自动查找 db 目录下的第一个 .db/.sqlite/.sqlite3 文件
    for f in os.listdir(DB_DIR):
        if f.endswith(('.db', '.sqlite', '.sqlite3')):
            return os.path.join(DB_DIR, f)
    return None


def get_connection():
    path = get_db_path()
    if not path:
        raise FileNotFoundError("No SQLite database found")
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    return conn


@app.route('/')
def index():
    return send_from_directory('static', 'index.html')


@app.route('/cheatsheet')
def cheatsheet():
    return send_from_directory('static', 'cheatsheet.html')


@app.route('/api/databases')
def list_databases():
    files = [f for f in os.listdir(DB_DIR) if f.endswith(('.db', '.sqlite', '.sqlite3'))]
    return jsonify(files)


@app.route('/api/current-db')
def current_db():
    path = get_db_path()
    return jsonify({"path": os.path.basename(path) if path else None})


@app.route('/api/tables')
def list_tables():
    try:
        conn = get_connection()
        cursor = conn.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
        tables = [row['name'] for row in cursor.fetchall()]
        conn.close()
        return jsonify(tables)
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/tables/<name>/schema')
def table_schema(name):
    try:
        conn = get_connection()
        # 表字段信息
        cursor = conn.execute(f"PRAGMA table_info({name})")
        columns = [dict(row) for row in cursor.fetchall()]
        # 索引信息
        cursor = conn.execute(f"PRAGMA index_list({name})")
        indexes = [dict(row) for row in cursor.fetchall()]
        for idx in indexes:
            cursor = conn.execute(f"PRAGMA index_info({idx['name']})")
            idx['columns'] = [dict(row) for row in cursor.fetchall()]
        # 外键信息
        cursor = conn.execute(f"PRAGMA foreign_key_list({name})")
        foreign_keys = [dict(row) for row in cursor.fetchall()]
        # CREATE SQL
        cursor = conn.execute(
            "SELECT sql FROM sqlite_master WHERE type='table' AND name=?", (name,)
        )
        row = cursor.fetchone()
        create_sql = row['sql'] if row else None
        conn.close()
        return jsonify({
            "columns": columns,
            "indexes": indexes,
            "foreign_keys": foreign_keys,
            "sql": create_sql
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500


def extract_table_from_sql(sql):
    # 简单正则匹配 SELECT ... FROM table_name（单表情况）
    match = re.search(r'FROM\s+(["\'`\[]?[^\s,;()]+["\'`\[]?)', sql, re.IGNORECASE)
    if not match:
        return None
    table = match.group(1).strip('"\'`[]')
    return table


def get_primary_key(table_name):
    try:
        conn = get_connection()
        cursor = conn.execute(f"PRAGMA table_info({table_name})")
        for row in cursor.fetchall():
            if row['pk']:
                conn.close()
                return row['name']
        conn.close()
    except Exception:
        pass
    return None


@app.route('/api/query', methods=['POST'])
def run_query():
    data = request.get_json() or {}
    sql = data.get('sql', '').strip()
    if not sql:
        return jsonify({"error": "SQL is empty"}), 400
    try:
        conn = get_connection()
        cursor = conn.execute(sql)
        columns = [desc[0] for desc in cursor.description] if cursor.description else []
        rows = [dict(zip(columns, row)) for row in cursor.fetchall()]
        conn.close()
        table = extract_table_from_sql(sql)
        primary_key = get_primary_key(table) if table else None
        return jsonify({
            "columns": columns,
            "rows": rows,
            "row_count": len(rows),
            "table": table,
            "primary_key": primary_key
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/execute', methods=['POST'])
def run_execute():
    data = request.get_json() or {}
    sql = data.get('sql', '').strip()
    if not sql:
        return jsonify({"error": "SQL is empty"}), 400
    try:
        conn = get_connection()
        conn.execute(sql)
        conn.commit()
        conn.close()
        return jsonify({"success": True})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/tables/<name>', methods=['DELETE'])
def drop_table(name):
    try:
        conn = get_connection()
        conn.execute(f"DROP TABLE IF EXISTS {name}")
        conn.commit()
        conn.close()
        return jsonify({"success": True})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/tables/<name>/rename', methods=['POST'])
def rename_table(name):
    data = request.get_json() or {}
    new_name = data.get('new_name', '').strip()
    if not new_name:
        return jsonify({"error": "new_name is required"}), 400
    try:
        conn = get_connection()
        conn.execute(f"ALTER TABLE {name} RENAME TO {new_name}")
        conn.commit()
        conn.close()
        return jsonify({"success": True})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/tables/<name>/add-column', methods=['POST'])
def add_column(name):
    data = request.get_json() or {}
    column_def = data.get('column_def', '').strip()
    if not column_def:
        return jsonify({"error": "column_def is required"}), 400
    try:
        conn = get_connection()
        conn.execute(f"ALTER TABLE {name} ADD COLUMN {column_def}")
        conn.commit()
        conn.close()
        return jsonify({"success": True})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/tables/<name>/update-row', methods=['POST'])
def update_row(name):
    data = request.get_json() or {}
    primary_key = data.get('primary_key', '').strip()
    primary_key_value = data.get('primary_key_value')
    column = data.get('column', '').strip()
    value = data.get('value')
    if not primary_key or not column:
        return jsonify({"error": "primary_key and column are required"}), 400
    try:
        conn = get_connection()
        # 使用参数化查询防止 SQL 注入
        sql = f'UPDATE "{name}" SET "{column}" = ? WHERE "{primary_key}" = ?'
        conn.execute(sql, (value, primary_key_value))
        conn.commit()
        conn.close()
        return jsonify({"success": True})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/tables/<name>/insert-row', methods=['POST'])
def insert_row(name):
    data = request.get_json() or {}
    row_data = data.get('row', {})
    if not row_data:
        return jsonify({"error": "row data is required"}), 400
    try:
        conn = get_connection()
        columns = list(row_data.keys())
        placeholders = ', '.join(['?' for _ in columns])
        values = [row_data[col] for col in columns]
        col_str = '", "'.join(columns)
        sql = f'INSERT INTO "{name}" ("{col_str}") VALUES ({placeholders})'
        conn.execute(sql, values)
        conn.commit()
        conn.close()
        return jsonify({"success": True})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/tables/<name>/delete-row', methods=['POST'])
def delete_row(name):
    data = request.get_json() or {}
    primary_key = data.get('primary_key', '').strip()
    primary_key_value = data.get('primary_key_value')
    if not primary_key:
        return jsonify({"error": "primary_key is required"}), 400
    try:
        conn = get_connection()
        sql = f'DELETE FROM "{name}" WHERE "{primary_key}" = ?'
        conn.execute(sql, (primary_key_value,))
        conn.commit()
        conn.close()
        return jsonify({"success": True})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/import', methods=['POST'])
def import_database():
    if 'file' not in request.files:
        return jsonify({"error": "No file part"}), 400
    file = request.files['file']
    if file.filename == '':
        return jsonify({"error": "No selected file"}), 400
    filename = secure_filename(file.filename)
    if not filename.endswith(('.db', '.sqlite', '.sqlite3')):
        return jsonify({"error": "Invalid file type. Only .db, .sqlite, .sqlite3 are allowed"}), 400
    filepath = os.path.join(DB_DIR, filename)
    try:
        file.save(filepath)
        # 简单验证是否是有效的 SQLite 文件
        conn = sqlite3.connect(filepath)
        conn.execute("SELECT name FROM sqlite_master LIMIT 1")
        conn.close()
        return jsonify({"success": True, "filename": filename})
    except Exception as e:
        if os.path.exists(filepath):
            os.remove(filepath)
        return jsonify({"error": str(e)}), 500


if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5001, debug=True)
