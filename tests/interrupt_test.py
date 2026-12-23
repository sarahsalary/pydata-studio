"""Exercise the platform-neutral in-band cancellation path on a real worker."""
import json, pathlib, subprocess, sys, time, threading
root=pathlib.Path(__file__).resolve().parents[1]
p=subprocess.Popen([sys.executable,'-u',str(root/'kernel.py')],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,encoding='utf8')
def send(q):
    p.stdin.write(json.dumps(q)+'\n');p.stdin.flush()
try:
    send(dict(op='run',code='keep=42'));assert 'error' not in json.loads(p.stdout.readline())
    send(dict(op='run',code='while True:\n    pass'))
    done=threading.Event()
    def cancel():
        for _ in range(10):
            if done.wait(.15) or p.poll() is not None:return
            try:send(dict(op='interrupt'))
            except (OSError,ValueError):return
    t=threading.Thread(target=cancel,daemon=True);t.start()
    watchdog=threading.Timer(6,p.kill);watchdog.start()
    try:
        r=json.loads(p.stdout.readline());assert 'KeyboardInterrupt' in r.get('error',''),r
        send(dict(op='page',name='keep'));assert json.loads(p.stdout.readline())['page']['data']==[['42']]
    finally:
        done.set();t.join(timeout=2);watchdog.cancel()
    print('Cooperative interruption preserves workspace')
finally:
    p.stdin.close();p.wait(timeout=10)
