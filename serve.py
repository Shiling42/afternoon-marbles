# A static server for playing the game locally: python3 serve.py [port], then open http://localhost:8766.
# Like `python3 -m http.server`, but it asks the browser to check every file again on each load, so that after an
# edit the page never mixes old and new scripts.
import functools
import http.server
import os
import sys


class NoCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()


port = int(sys.argv[1]) if len(sys.argv) > 1 else 8766
root = os.path.dirname(os.path.abspath(__file__))
with http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(NoCache, directory=root)) as server:
    print(f'午后弹珠: http://localhost:{port}', flush=True)
    server.serve_forever()
