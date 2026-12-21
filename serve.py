"""Local dev server for the portfolio.

Same as `python -m http.server`, but tells the browser not to cache files,
so a normal reload always shows your latest changes.
Run:  python serve.py   then open http://localhost:5173
"""
import http.server
import socketserver
import os

PORT = 5173
os.chdir(os.path.dirname(os.path.abspath(__file__)))


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript"}

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


if __name__ == "__main__":
    with Server(("127.0.0.1", PORT), NoCacheHandler) as httpd:
        print(f"Serving on http://localhost:{PORT}", flush=True)
        httpd.serve_forever()
