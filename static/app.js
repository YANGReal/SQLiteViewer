const API_BASE = '';
let currentTable = null;
let currentDb = null;
let sqlEditor = null;

function getDbQuery() {
    return currentDb ? `?db=${encodeURIComponent(currentDb)}` : '';
}

function showError(msg) {
    const el = document.getElementById('error-banner');
    el.textContent = msg;
    el.style.display = 'block';
}
function hideError() {
    document.getElementById('error-banner').style.display = 'none';
}

function showToast(msg) {
    const el = document.getElementById('success-toast');
    el.textContent = msg;
    el.style.display = 'block';
    setTimeout(() => { el.style.display = 'none'; }, 3000);
}

/* 通用请求 */
async function api(method, path, body) {
    const opts = { method, headers: { 'Content-Type': 'application/json' } };
    if (body) opts.body = JSON.stringify(body);
    const url = API_BASE + path + (currentDb ? (path.includes('?') ? '&' : '?') + `db=${encodeURIComponent(currentDb)}` : '');
    let res;
    try {
        res = await fetch(url, opts);
    } catch (e) {
        throw new Error(`网络请求失败：${e.message}。请确认您是通过 http://127.0.0.1:5001 访问本页面，而不是直接打开 HTML 文件。`);
    }
    if (!res.ok) {
        const text = await res.text();
        throw new Error(`HTTP ${res.status}：${text || res.statusText}`);
    }
    return res.json();
}

/* 初始化 */
async function init() {
    const params = new URLSearchParams(window.location.search);
    const dbParam = params.get('db');
    if (dbParam) currentDb = dbParam;

    sqlEditor = CodeMirror.fromTextArea(document.getElementById('sql-input'), {
        mode: 'text/x-sql',
        lineNumbers: true,
        theme: 'default',
        indentWithTabs: false,
        indentUnit: 2,
        tabSize: 2
    });

    try {
        await loadDatabases();
        await loadTables();
    } catch (e) {
        showError(e.message);
        console.error(e);
    }
}

async function loadDatabases() {
    try {
        const dbs = await api('GET', '/api/databases');
        const select = document.getElementById('db-select');
        const current = await api('GET', '/api/current-db');
        if (!currentDb) currentDb = current.path;

        select.innerHTML = '<option value="">-- 选择数据库 --</option>' +
            dbs.map(db => `<option value="${db}" ${db === currentDb ? 'selected' : ''}>${db}</option>`).join('');

        document.getElementById('current-db-label').textContent = currentDb || '未选择数据库';
        hideError();
    } catch (e) {
        showError('加载数据库列表失败：' + e.message);
        throw e;
    }
}

async function loadTables() {
    const list = document.getElementById('table-list');
    list.innerHTML = '<li style="color:#8c959f;padding:8px;">加载中...</li>';
    try {
        const tables = await api('GET', '/api/tables');
        if (tables.error) {
            list.innerHTML = `<li style="color:#cf222e">${tables.error}</li>`;
            return;
        }
        list.innerHTML = tables.map(name => `
            <li data-name="${name}" title="${name}">
                <span class="table-name">${name}</span>
                <span class="table-actions">
                    <button onclick="event.stopPropagation(); showAddColumn('${name}')">+列</button>
                    <button onclick="event.stopPropagation(); dropTable('${name}')">删除</button>
                </span>
            </li>
        `).join('');

        list.querySelectorAll('li').forEach(li => {
            li.addEventListener('click', () => {
                list.querySelectorAll('li').forEach(i => i.classList.remove('active'));
                li.classList.add('active');
                currentTable = li.dataset.name;
                loadSchema(currentTable);
                sqlEditor.setValue(`SELECT * FROM "${currentTable}" LIMIT 100;`);
                runCurrentQuery();
            });
        });

        if (tables.length && !currentTable) {
            list.querySelector('li').click();
        }
        hideError();
    } catch (e) {
        list.innerHTML = `<li style="color:#cf222e">加载失败：${e.message}</li>`;
        showError('加载数据表失败：' + e.message);
        throw e;
    }
}

/* Tab 切换 */
document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

function switchTab(name) {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.toggle('active', c.id === 'tab-' + name));
}

/* 表结构 */
async function loadSchema(name) {
    const container = document.getElementById('structure-result');
    container.innerHTML = '<p class="empty">加载中...</p>';
    const data = await api('GET', `/api/tables/${encodeURIComponent(name)}/schema`);
    if (data.error) {
        container.innerHTML = `<div class="alert error">${data.error}</div>`;
        return;
    }

    let html = '';

    html += `<div class="structure-actions">
        <button onclick="renameTable('${name}')">重命名表</button>
        <button onclick="showAddColumn('${name}')">+ 添加列</button>
    </div>`;

    html += `<div class="info-section"><h4>字段</h4>`;
    html += `<table class="structure-table"><thead><tr><th>cid</th><th>name</th><th>type</th><th>notnull</th><th>dflt_value</th><th>pk</th></tr></thead><tbody>`;
    for (const col of data.columns) {
        html += `<tr><td>${col.cid}</td><td>${col.name}</td><td>${col.type || ''}</td><td>${col.notnull}</td><td>${col.dflt_value ?? ''}</td><td>${col.pk}</td></tr>`;
    }
    html += '</tbody></table></div>';

    if (data.indexes && data.indexes.length) {
        html += `<div class="info-section"><h4>索引</h4>`;
        for (const idx of data.indexes) {
            html += `<p style="font-size:13px;margin:4px 0"><strong>${idx.name}</strong> ${idx.unique ? '(unique)' : ''} — columns: ${idx.columns.map(c => c.name).join(', ')}</p>`;
        }
        html += `</div>`;
    }

    if (data.foreign_keys && data.foreign_keys.length) {
        html += `<div class="info-section"><h4>外键</h4>`;
        for (const fk of data.foreign_keys) {
            html += `<p style="font-size:13px;margin:4px 0">${fk.from} → ${fk.table}(${fk.to})</p>`;
        }
        html += `</div>`;
    }

    if (data.sql) {
        html += `<div class="info-section"><h4>建表语句</h4><pre class="sql-preview">${escapeHtml(data.sql)}</pre></div>`;
    }

    container.innerHTML = html;
}

let currentQueryTable = null;
let currentQueryPrimaryKey = null;
let currentQueryColumns = [];

async function runCurrentQuery() {
    const sql = sqlEditor.getValue().trim();
    const container = document.getElementById('query-result');
    container.innerHTML = '<p class="empty">执行中...</p>';
    switchTab('query');
    const data = await api('POST', '/api/query', { sql });
    if (data.error) {
        container.innerHTML = `<div class="alert error">${data.error}</div>`;
        return;
    }
    if (!data.columns || !data.columns.length) {
        container.innerHTML = `<div class="alert success">执行成功，返回 ${data.row_count} 行</div>`;
        return;
    }
    currentQueryTable = data.table || null;
    currentQueryPrimaryKey = data.primary_key || null;
    currentQueryColumns = data.columns || [];
    const canEdit = currentQueryTable && currentQueryPrimaryKey && data.columns.includes(currentQueryPrimaryKey);

    let html = `<div style="margin-bottom:8px;font-size:13px;color:#57606a;display:flex;justify-content:space-between;align-items:center;">`;
    html += `<span>共 ${data.row_count} 行${canEdit ? ' · 双击单元格可直接编辑' : ''}</span>`;
    if (canEdit) {
        html += `<button id="btn-add-row" class="primary" style="padding:4px 10px;font-size:12px;">+ 添加数据</button>`;
    }
    html += `</div>`;
    html += '<table class="data-table" id="result-table"><thead><tr>';
    for (const col of data.columns) html += `<th>${escapeHtml(col)}</th>`;
    if (canEdit) html += '<th style="width:60px;">操作</th>';
    html += '</tr></thead><tbody>';
    for (const row of data.rows) {
        const pkVal = escapeHtml(String(row[currentQueryPrimaryKey]));
        html += `<tr data-pk-val="${pkVal}">`;
        for (const col of data.columns) {
            const val = row[col];
            const display = val === null ? '<i style="color:#8c959f">NULL</i>' : escapeHtml(String(val));
            if (canEdit && col !== currentQueryPrimaryKey) {
                html += `<td class="editable-cell" data-col="${escapeHtml(col)}" data-pk-val="${pkVal}">${display}</td>`;
            } else {
                html += `<td>${display}</td>`;
            }
        }
        if (canEdit) {
            html += `<td><button class="delete-row-btn" style="padding:2px 8px;font-size:12px;background:#cf222e;color:#fff;border:none;border-radius:4px;cursor:pointer;" data-pk-val="${pkVal}">删除</button></td>`;
        }
        html += '</tr>';
    }
    html += '</tbody></table>';
    container.innerHTML = html;

    if (canEdit) {
        container.querySelectorAll('.editable-cell').forEach(cell => {
            cell.addEventListener('dblclick', () => startEditCell(cell));
        });
        document.getElementById('btn-add-row').addEventListener('click', () => showInsertRowModal(data.columns));
        container.querySelectorAll('.delete-row-btn').forEach(btn => {
            btn.addEventListener('click', () => deleteRow(btn.dataset.pkVal));
        });
    }
}

function startEditCell(td) {
    if (td.querySelector('input')) return;
    const originalHTML = td.innerHTML;
    const originalValue = originalHTML === '<i style="color:#8c959f">NULL</i>' ? '' : td.textContent;
    td.innerHTML = `<input type="text" style="width:100%;border:none;background:transparent;outline:none;font:inherit;" value="${escapeHtml(originalValue)}">`;
    const input = td.querySelector('input');
    input.focus();

    async function finish() {
        const newValue = input.value;
        td.innerHTML = originalHTML;
        if (newValue === originalValue) return;
        const col = td.dataset.col;
        const pkVal = td.dataset.pkVal;
        td.innerHTML = '<i style="color:#8c959f">保存中...</i>';
        const data = await api('POST', `/api/tables/${encodeURIComponent(currentQueryTable)}/update-row`, {
            primary_key: currentQueryPrimaryKey,
            primary_key_value: pkVal,
            column: col,
            value: newValue
        });
        if (data.error) {
            showError('保存失败：' + data.error);
            td.innerHTML = originalHTML;
            return;
        }
        td.textContent = newValue === '' ? '' : newValue;
        showToast('保存成功');
    }

    input.addEventListener('blur', finish);
    input.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
            input.blur();
        } else if (e.key === 'Escape') {
            td.innerHTML = originalHTML;
        }
    });
}

/* 查询 */
document.getElementById('btn-run-query').addEventListener('click', runCurrentQuery);

/* 执行更新/DDL */
document.getElementById('btn-run-execute').addEventListener('click', async () => {
    const sql = sqlEditor.getValue().trim();
    const container = document.getElementById('query-result');
    container.innerHTML = '<p class="empty">执行中...</p>';
    switchTab('query');
    const data = await api('POST', '/api/execute', { sql });
    if (data.error) {
        container.innerHTML = `<div class="alert error">${data.error}</div>`;
        return;
    }
    container.innerHTML = `<div class="alert success">执行成功</div>`;
    await loadTables();
    if (currentTable) loadSchema(currentTable);
});

/* 新建表 列行渲染 */
function createColumnRow() {
    const div = document.createElement('div');
    div.className = 'column-row';
    div.innerHTML = `
        <input type="text" class="name" placeholder="字段名">
        <select class="type">
            <option value="TEXT">TEXT</option>
            <option value="INTEGER">INTEGER</option>
            <option value="REAL">REAL</option>
            <option value="BLOB">BLOB</option>
            <option value="NUMERIC">NUMERIC</option>
            <option value="DATETIME">DATETIME</option>
        </select>
        <input type="text" class="default" placeholder="默认值">
        <label><input type="checkbox" class="notnull"> NOT NULL</label>
        <label><input type="checkbox" class="pk"> 主键</label>
        <button class="remove-btn" title="删除此字段">×</button>
    `;
    div.querySelector('.remove-btn').addEventListener('click', () => div.remove());
    return div;
}

function renderNewTableColumns() {
    const container = document.getElementById('new-table-columns');
    container.innerHTML = '';
    container.appendChild(createColumnRow());
}

function buildColumnDefs() {
    const rows = document.querySelectorAll('#new-table-columns .column-row');
    const defs = [];
    rows.forEach(row => {
        const name = row.querySelector('.name').value.trim();
        const type = row.querySelector('.type').value;
        const defVal = row.querySelector('.default').value.trim();
        const notnull = row.querySelector('.notnull').checked;
        const pk = row.querySelector('.pk').checked;
        if (!name) return;
        let col = `"${name}" ${type}`;
        if (notnull) col += ' NOT NULL';
        if (defVal !== '') {
            const quote = /^\d+(\.\d+)?$/.test(defVal) ? '' : "'";
            col += ` DEFAULT ${quote}${defVal}${quote}`;
        }
        if (pk) col += ' PRIMARY KEY';
        defs.push(col);
    });
    return defs.join(', ');
}

/* 新建表 */
document.getElementById('btn-new-table').addEventListener('click', () => {
    document.getElementById('modal-new-table').classList.add('active');
    renderNewTableColumns();
});
document.getElementById('btn-cancel-new-table').addEventListener('click', () => {
    document.getElementById('modal-new-table').classList.remove('active');
});
document.getElementById('btn-add-column-row').addEventListener('click', () => {
    document.getElementById('new-table-columns').appendChild(createColumnRow());
});
document.getElementById('btn-confirm-new-table').addEventListener('click', async () => {
    const name = document.getElementById('new-table-name').value.trim();
    const defs = buildColumnDefs();
    if (!name) return alert('请填写表名');
    if (!defs) return alert('请至少添加一个字段');
    const sql = `CREATE TABLE "${name}" (${defs})`;
    const data = await api('POST', '/api/execute', { sql });
    if (data.error) return alert(data.error);
    document.getElementById('modal-new-table').classList.remove('active');
    document.getElementById('new-table-name').value = '';
    showToast(`表 "${name}" 创建成功`);
    await loadTables();
});

/* 添加列 */
function showAddColumn(tableName) {
    currentTable = tableName;
    document.getElementById('add-col-name').value = '';
    document.getElementById('add-col-type').value = 'TEXT';
    document.getElementById('add-col-default').value = '';
    document.getElementById('add-col-notnull').checked = false;
    document.getElementById('modal-add-column').classList.add('active');
}
document.getElementById('btn-cancel-add-column').addEventListener('click', () => {
    document.getElementById('modal-add-column').classList.remove('active');
});
document.getElementById('btn-confirm-add-column').addEventListener('click', async () => {
    const name = document.getElementById('add-col-name').value.trim();
    const type = document.getElementById('add-col-type').value;
    const defVal = document.getElementById('add-col-default').value.trim();
    const notnull = document.getElementById('add-col-notnull').checked;
    if (!name || !currentTable) return alert('请填写字段名');

    let colDef = `"${name}" ${type}`;
    if (notnull) colDef += ' NOT NULL';
    if (defVal !== '') {
        const quote = /^\d+(\.\d+)?$/.test(defVal) ? '' : "'";
        colDef += ` DEFAULT ${quote}${defVal}${quote}`;
    }
    const data = await api('POST', `/api/tables/${encodeURIComponent(currentTable)}/add-column`, { column_def: colDef });
    if (data.error) return alert(data.error);
    document.getElementById('modal-add-column').classList.remove('active');
    showToast(`字段 "${name}" 添加成功`);
    await loadTables();
    if (currentTable) loadSchema(currentTable);
});

/* 删除表 */
async function dropTable(name) {
    if (!confirm(`确定删除表 "${name}" 吗？`)) return;
    const data = await api('DELETE', `/api/tables/${encodeURIComponent(name)}`);
    if (data.error) return alert(data.error);
    currentTable = null;
    await loadTables();
    document.getElementById('structure-result').innerHTML = '<p class="empty">请在左侧选择一个表查看结构</p>';
}

/* 重命名表 */
async function renameTable(name) {
    const newName = prompt(`将表 "${name}" 重命名为：`, name);
    if (!newName || newName === name) return;
    const data = await api('POST', `/api/tables/${encodeURIComponent(name)}/rename`, { new_name: newName });
    if (data.error) return alert(data.error);
    currentTable = newName;
    await loadTables();
    loadSchema(newName);
}

/* 导入数据库 */
document.getElementById('btn-import-db').addEventListener('click', () => {
    document.getElementById('import-file-input').click();
});
document.getElementById('import-file-input').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('file', file);
    try {
        const res = await fetch(API_BASE + '/api/import', {
            method: 'POST',
            body: formData
        });
        const data = await res.json();
        if (data.error) {
            showError('导入失败：' + data.error);
            return;
        }
        showToast(`数据库 "${data.filename}" 导入成功，请从顶部下拉框切换`);
        await loadDatabases();
    } catch (err) {
        showError('导入失败：' + err.message);
    }
    e.target.value = '';
});

/* 刷新数据库 */
document.getElementById('btn-refresh-db').addEventListener('click', async () => {
    await loadDatabases();
    await loadTables();
});

/* 切换数据库 */
document.getElementById('db-select').addEventListener('change', async (e) => {
    const path = e.target.value;
    if (!path) return;
    currentDb = path;
    const url = new URL(window.location.href);
    url.searchParams.set('db', path);
    window.history.pushState({}, '', url);
    document.getElementById('current-db-label').textContent = currentDb;
    await loadTables();
    document.getElementById('structure-result').innerHTML = '<p class="empty">请在左侧选择一个表查看结构</p>';
});

async function deleteRow(pkVal) {
    if (!confirm(`确定删除主键为 "${pkVal}" 的这条记录吗？`)) return;
    const data = await api('POST', `/api/tables/${encodeURIComponent(currentQueryTable)}/delete-row`, {
        primary_key: currentQueryPrimaryKey,
        primary_key_value: pkVal
    });
    if (data.error) {
        showError('删除失败：' + data.error);
        return;
    }
    showToast('删除成功');
    await runCurrentQuery();
}

/* 添加数据行 */
function showInsertRowModal(columns) {
    const container = document.getElementById('insert-row-fields');
    container.innerHTML = '';
    columns.forEach(col => {
        const row = document.createElement('div');
        row.className = 'column-row';
        row.style.marginBottom = '8px';
        row.innerHTML = `
            <label style="width:120px;font-size:13px;color:#24292f;">${escapeHtml(col)}</label>
            <input type="text" class="insert-val" data-col="${escapeHtml(col)}" placeholder="${col === currentQueryPrimaryKey ? '自动填充（主键）' : ''}" style="flex:1;">
        `;
        container.appendChild(row);
    });
    document.getElementById('modal-insert-row').classList.add('active');
}

document.getElementById('btn-cancel-insert-row').addEventListener('click', () => {
    document.getElementById('modal-insert-row').classList.remove('active');
});

document.getElementById('btn-confirm-insert-row').addEventListener('click', async () => {
    const inputs = document.querySelectorAll('#insert-row-fields .insert-val');
    const rowData = {};
    inputs.forEach(input => {
        const col = input.dataset.col;
        const val = input.value.trim();
        if (val !== '') {
            rowData[col] = val;
        }
    });
    if (!currentQueryTable) return alert('未知目标表');
    const data = await api('POST', `/api/tables/${encodeURIComponent(currentQueryTable)}/insert-row`, { row: rowData });
    if (data.error) return alert(data.error);
    document.getElementById('modal-insert-row').classList.remove('active');
    showToast('数据添加成功');
    await runCurrentQuery();
});

function escapeHtml(str) {
    return str.replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

init();