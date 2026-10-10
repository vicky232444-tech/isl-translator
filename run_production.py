"""
Production Multi-Threaded WSGI Server for ISL Translator
Configured for 100+ concurrent real-time users.
"""
from waitress import serve
from app import app
import sys

if __name__ == '__main__':
    print("=" * 60)
    print("  ISL Translator - Production WSGI Server (Waitress)")
    print("  Workers: 32 Concurrent Threads | Queue: 1024")
    print("  Listening on: http://0.0.0.0:5000 (Local & LAN)")
    print("=" * 60)
    sys.stdout.flush()
    serve(
        app,
        host='0.0.0.0',
        port=5000,
        threads=32,
        backlog=1024,
        channel_timeout=120,
        connection_limit=500
    )
