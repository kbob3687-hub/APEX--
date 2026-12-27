"""Optional Windows aggregate resource sampler for long tests.

Captures no titles, identifiers, paths or per-process data. It observes the entire
machine, including the benchmark, and does not try to infer GPU clocks or heat.
"""
import ctypes, os, struct, threading, time
from album_v import put

def counters():
    k=ctypes.windll.kernel32
    a=ctypes.create_string_buffer(64)
    struct.pack_into('<I',a,0,64)
    if not k.GlobalMemoryStatusEx(a):raise ctypes.WinError()
    free=round(struct.unpack_from('<Q',a,16)[0]/1048576)
    virtual=round(struct.unpack_from('<Q',a,32)[0]/1048576)
    if not k.GetSystemPowerStatus(a):raise ctypes.WinError()
    plugged,_,_,saving=struct.unpack_from('<BBBB',a,0)
    idle,kernel,user=[ctypes.c_ulonglong() for _ in range(3)]
    if not k.GetSystemTimes(ctypes.byref(idle),ctypes.byref(kernel),ctypes.byref(user)):
        raise ctypes.WinError()
    return idle.value,kernel.value+user.value,free,virtual,plugged,saving

class Observe:
    def __init__(self,out):
        if os.name!='nt':raise OSError('--observe requires a Windows host')
        self.out=out
        self.done=threading.Event()
        self.rows=[]
        self.fault=None
        self.thread=threading.Thread(target=self.loop,daemon=True)
    def loop(self):
        try:
            old=counters()
            while True:
                last=self.done.wait(1)
                now=counters()
                total=now[1]-old[1]
                if total>0:
                    load=100*(1-(now[0]-old[0])/total)
                    self.rows.append([round(time.monotonic()-self.start,3),round(load,1),*now[2:]])
                old=now
                if last:break
        except OSError as exc:self.fault=str(exc)
    def __enter__(self):
        self.start=time.monotonic()
        self.thread.start()
        return self
    def __exit__(self,*args):
        self.done.set()
        self.thread.join()
        put(self.out,dict(error=self.fault,
            columns=['wall_s','overall_cpu_pct','available_memory_MiB','commit_headroom_MiB','AC','saver'],
            samples=self.rows))
