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
    threads = int(os.environ.get('WEB_THREADS', 4))
    print(f"  Workers: {threads} Concurrent Threads | Queue: 1024")
    # Support Render Cloud (port 10000), local dev (port 5000), and custom $PORT
    import os
    port_env = os.environ.get('PORT')
    candidate_ports = []
    if port_env:
        try:
            candidate_ports.append(int(port_env))
        except ValueError:
            pass
            
    for p in [10000, 5000]:
        if p not in candidate_ports:
            candidate_ports.append(p)
            
    listen_specs = ' '.join([f'*:{p}' for p in candidate_ports])
    print(f"  Listening on: {listen_specs} (Render Cloud & Local)")
    print("=" * 60)
    sys.stdout.flush()
    
    try:
        serve(
            app,
            listen=listen_specs,
            threads=threads,
            backlog=1024,
            channel_timeout=120,
            connection_limit=250
        )
    except Exception as e:
        print(f"Notice: Multi-port bind notice ({e}). Falling back to single port...")
        fallback_port = candidate_ports[0] if candidate_ports else 10000
        serve(
            app,
            host='0.0.0.0',
            port=fallback_port,
            threads=threads,
            backlog=1024,
            channel_timeout=120,
            connection_limit=250
        )
