"""
Production Multi-Threaded WSGI Server for ISL Translator
Configured for 100+ concurrent real-time users on Render & Local.
"""
import os
import sys
from waitress import serve
from app import app

if __name__ == '__main__':
    print("=" * 60)
    print("  ISL Translator - Production WSGI Server (Waitress)")
    threads = int(os.environ.get('WEB_THREADS', 4))
    print(f"  Workers: {threads} Concurrent Threads | Queue: 1024")
    
    # Render sets $PORT (typically 10000)
    port_env = os.environ.get('PORT')
    if port_env:
        try:
            port = int(port_env)
        except ValueError:
            port = 10000
    else:
        port = 5000
        
    print(f"  Listening on: 0.0.0.0:{port}")
    print("=" * 60)
    sys.stdout.flush()
    
    try:
        serve(
            app,
            host='0.0.0.0',
            port=port,
            threads=threads,
            backlog=1024,
            channel_timeout=120,
            connection_limit=250
        )
    except Exception as e:
        print(f"Primary bind error ({e}). Trying listen fallback...")
        serve(
            app,
            listen=f"0.0.0.0:{port}",
            threads=threads,
            backlog=1024,
            channel_timeout=120,
            connection_limit=250
        )
