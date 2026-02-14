from __future__ import annotations

import argparse
import functools
import json
import os
import shutil
import sys
import zipfile
from datetime import date, datetime, timedelta
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler
from socketserver import TCPServer


DATA_DIR = os.path.join(os.path.dirname(__file__), "data")
BASE_DIR = os.path.dirname(__file__)
DATA_FILE = os.path.join(DATA_DIR, "habits.json")
BACKUP_DIR = os.path.join(DATA_DIR, "backups")
DAILY_DIR = os.path.join(BACKUP_DIR, "daily")
WEEKLY_DIR = os.path.join(BACKUP_DIR, "weekly")
MONTHLY_DIR = os.path.join(BACKUP_DIR, "monthly")


def ensure_data_file() -> None:
    os.makedirs(DATA_DIR, exist_ok=True)
    if not os.path.exists(DATA_FILE):
        with open(DATA_FILE, "w", encoding="utf-8") as handle:
            json.dump([], handle)

    os.makedirs(DAILY_DIR, exist_ok=True)
    os.makedirs(WEEKLY_DIR, exist_ok=True)
    os.makedirs(MONTHLY_DIR, exist_ok=True)


def read_habits() -> list:
    ensure_data_file()
    with open(DATA_FILE, "r", encoding="utf-8") as handle:
        return json.load(handle)


def write_habits(payload: list) -> None:
    ensure_data_file()
    with open(DATA_FILE, "w", encoding="utf-8") as handle:
        json.dump(payload, handle, indent=2)
    create_backups()


def create_backups() -> None:
    today = date.today()
    daily_name = f"{today.isoformat()}.json"
    daily_path = os.path.join(DAILY_DIR, daily_name)
    shutil.copy2(DATA_FILE, daily_path)

    week_start = today - timedelta(days=today.weekday())
    weekly_name = f"week-{week_start.isoformat()}.zip"
    weekly_path = os.path.join(WEEKLY_DIR, weekly_name)
    write_weekly_backup(weekly_path, week_start)

    monthly_name = f"{today.year}-{today.month:02d}.zip"
    monthly_path = os.path.join(MONTHLY_DIR, monthly_name)
    write_monthly_backup(monthly_path, today)

    cleanup_old_backups()


def write_weekly_backup(weekly_path: str, week_start: date) -> None:
    daily_files = []
    for offset in range(7):
        day = week_start + timedelta(days=offset)
        path = os.path.join(DAILY_DIR, f"{day.isoformat()}.json")
        if os.path.exists(path):
            daily_files.append(path)

    if not daily_files:
        return

    with zipfile.ZipFile(weekly_path, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for path in daily_files:
            archive.write(path, arcname=os.path.join("daily", os.path.basename(path)))


def write_monthly_backup(monthly_path: str, today: date) -> None:
    weekly_files = []
    for filename in os.listdir(WEEKLY_DIR):
        if not filename.startswith("week-") or not filename.endswith(".zip"):
            continue
        date_part = filename.replace("week-", "").replace(".zip", "")
        try:
            week_start = date.fromisoformat(date_part)
        except ValueError:
            continue
        if week_start.year == today.year and week_start.month == today.month:
            weekly_files.append(os.path.join(WEEKLY_DIR, filename))

    if not weekly_files:
        return

    with zipfile.ZipFile(monthly_path, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for path in weekly_files:
            archive.write(path, arcname=os.path.join("weekly", os.path.basename(path)))


def cleanup_old_backups() -> None:
    cutoff = datetime.now() - timedelta(days=365)
    for root, _dirs, files in os.walk(BACKUP_DIR):
        for filename in files:
            path = os.path.join(root, filename)
            try:
                mtime = datetime.fromtimestamp(os.path.getmtime(path))
            except OSError:
                continue
            if mtime < cutoff:
                try:
                    os.remove(path)
                except OSError:
                    pass


class HabitHandler(SimpleHTTPRequestHandler):
    def do_GET(self) -> None:
        if self.path == "/favicon.ico":
            icon_path = os.path.join(BASE_DIR, "favicon.ico")
            if not os.path.exists(icon_path):
                self.send_error(HTTPStatus.NOT_FOUND, "Not Found")
                return
            with open(icon_path, "rb") as handle:
                body = handle.read()
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", "image/x-icon")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return

        if self.path == "/api/habits":
            data = read_habits()
            body = json.dumps(data).encode("utf-8")
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()

    def do_POST(self) -> None:
        if self.path != "/api/habits":
            self.send_error(HTTPStatus.NOT_FOUND, "Not Found")
            return

        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length)
        try:
            payload = json.loads(raw.decode("utf-8"))
            if not isinstance(payload, list):
                raise ValueError("Payload must be a list")
            write_habits(payload)
        except (json.JSONDecodeError, ValueError) as exc:
            body = json.dumps({"error": str(exc)}).encode("utf-8")
            self.send_response(HTTPStatus.BAD_REQUEST)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return

        self.send_response(HTTPStatus.NO_CONTENT)
        self.end_headers()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Habit tracker server")
    parser.add_argument(
        "command",
        nargs="?",
        default="serve",
        choices=["serve", "backup"],
        help="Run the server or trigger a backup",
    )
    args = parser.parse_args()

    ensure_data_file()

    if args.command == "backup":
        create_backups()
        print("Backup complete.")
        sys.exit(0)

    port = int(os.environ.get("PORT", "8000"))
    handler = functools.partial(HabitHandler, directory=BASE_DIR)
    with TCPServer(("0.0.0.0", port), handler) as httpd:
        print(f"Serving on http://0.0.0.0:{port}")
        httpd.serve_forever()
