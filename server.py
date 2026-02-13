from __future__ import annotations

import json
import os
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler
from socketserver import TCPServer


DATA_DIR = os.path.join(os.path.dirname(__file__), "data")
DATA_FILE = os.path.join(DATA_DIR, "habits.json")


def ensure_data_file() -> None:
    os.makedirs(DATA_DIR, exist_ok=True)
    if not os.path.exists(DATA_FILE):
        with open(DATA_FILE, "w", encoding="utf-8") as handle:
            json.dump([], handle)


def read_habits() -> list:
    ensure_data_file()
    with open(DATA_FILE, "r", encoding="utf-8") as handle:
        return json.load(handle)


def write_habits(payload: list) -> None:
    ensure_data_file()
    with open(DATA_FILE, "w", encoding="utf-8") as handle:
        json.dump(payload, handle, indent=2)


class HabitHandler(SimpleHTTPRequestHandler):
    def do_GET(self) -> None:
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
    ensure_data_file()
    port = int(os.environ.get("PORT", "9119"))
    with TCPServer(("192.168.1.61", port), HabitHandler) as httpd:
        print(f"Serving on http://0.0.0.0:{port}")
        httpd.serve_forever()
