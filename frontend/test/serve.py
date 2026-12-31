import http.server, socketserver, sys, os
ROOT=sys.argv[1]; PREFIX='/sub/dir/'
class H(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        path=path.split('?')[0].split('#')[0]
        if not path.startswith(PREFIX): return '/nonexistent'
        return os.path.join(ROOT, path[len(PREFIX):] or 'index.html')
    def log_message(self,*a): pass
socketserver.TCPServer.allow_reuse_address=True
socketserver.TCPServer(('127.0.0.1',8765),H).serve_forever()
