#!/bin/bash

# SQLite Viewer 一键启动/停止脚本

APP_DIR="$(cd "$(dirname "$0")" && pwd)"
PID_FILE="$APP_DIR/.app.pid"
PORT=5001

check_running() {
    if [ -f "$PID_FILE" ]; then
        PID=$(cat "$PID_FILE")
        if ps -p "$PID" > /dev/null 2>&1; then
            return 0
        else
            rm -f "$PID_FILE"
            return 1
        fi
    fi
    return 1
}

kill_port_occupier() {
    local pids
    pids=$(lsof -ti :"$PORT" 2>/dev/null)
    if [ -n "$pids" ]; then
        echo "发现端口 $PORT 被占用，正在清理残留进程 ..."
        echo "$pids" | xargs kill -9 2>/dev/null
        sleep 1
    fi
}

start() {
    if check_running; then
        echo "SQLite Viewer 已经在运行中 (PID: $(cat $PID_FILE))"
        echo "访问地址: http://127.0.0.1:$PORT"
        open -a Safari "http://127.0.0.1:$PORT"
        return
    fi

    kill_port_occupier

    echo "正在启动 SQLite Viewer ..."
    cd "$APP_DIR" || exit 1
    nohup python app.py > /tmp/sqlite_viewer.log 2>&1 &
    echo $! > "$PID_FILE"
    sleep 1

    if check_running; then
        echo "启动成功!"
        echo "访问地址: http://127.0.0.1:$PORT"
        echo "日志文件: /tmp/sqlite_viewer.log"
        open -a Safari "http://127.0.0.1:$PORT"
    else
        echo "启动失败，请检查日志: /tmp/sqlite_viewer.log"
        rm -f "$PID_FILE"
    fi
}

stop() {
    if ! check_running; then
        echo "SQLite Viewer 没有在运行"
        return
    fi

    PID=$(cat "$PID_FILE")
    echo "正在停止 SQLite Viewer (PID: $PID) ..."
    kill "$PID"
    sleep 1

    if check_running; then
        echo "普通停止失败，强制结束进程 ..."
        kill -9 "$PID"
        sleep 1
    fi

    rm -f "$PID_FILE"
    echo "已停止"
}

restart() {
    stop
    start
}

status() {
    if check_running; then
        echo "SQLite Viewer 运行中 (PID: $(cat $PID_FILE))"
        echo "访问地址: http://127.0.0.1:$PORT"
    else
        echo "SQLite Viewer 未运行"
    fi
}

case "${1:-start}" in
    start)
        start
        ;;
    stop)
        stop
        ;;
    restart)
        restart
        ;;
    status)
        status
        ;;
    *)
        echo "用法: $0 {start|stop|restart|status}"
        exit 1
        ;;
esac
