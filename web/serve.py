# Static server for piqro's bin/www with the COOP/COEP headers its SharedArrayBuffer worker needs.
import functools, http.server, sys

class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Cross-Origin-Embedder-Policy", "require-corp")
        super().end_headers()

root = sys.argv[1] if len(sys.argv) > 1 else "."
http.server.ThreadingHTTPServer(("127.0.0.1", 8765), functools.partial(H, directory=root)).serve_forever()
