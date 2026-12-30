#!/usr/bin/env python3
# Runs dist-e2e in WebKitGTK, Safari's engine, through its WebDriver: does the app start, find faces and play there?
#   apt install webkit2gtk-driver xvfb gstreamer1.0-plugins-good gstreamer1.0-libav
#   LIBGL_ALWAYS_SOFTWARE=1 xvfb-run -a python3 tools/safari-engine.py ['?debug'] [picture name] [rounds of 4 s]
import json, sys, time, base64, urllib.request, subprocess, os, http.server, threading, functools
D='/home/user/vibe-camera/dist-e2e'; Q=sys.argv[1] if len(sys.argv)>1 else '?debug'; NAME=sys.argv[2] if len(sys.argv)>2 else 'wk'; PORT=4460+os.getpid()%500
class H(http.server.SimpleHTTPRequestHandler):
    extensions_map={**http.server.SimpleHTTPRequestHandler.extensions_map,'.wasm':'application/wasm','.js':'text/javascript','.webmanifest':'application/manifest+json','.ogg':'audio/ogg','.m4a':'audio/mp4'}
    def translate_path(self,p):
        p=p.split('?')[0]
        if p.startswith('/clips/'): return '/home/user/vibe-test/clips/'+p[7:]
        return D+(p if p!='/' else '/index.html')
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(('localhost',0),H); threading.Thread(target=srv.serve_forever,daemon=True).start(); U=f'http://localhost:{srv.server_address[1]}/'
drv=subprocess.Popen(['WebKitWebDriver',f'--port={PORT}'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
def call(m,path,body=None,t=20):
    r=urllib.request.Request(f'http://127.0.0.1:{PORT}{path}',method=m,data=None if body is None else json.dumps(body).encode(),headers={'content-type':'application/json'})
    try: return json.load(urllib.request.urlopen(r,timeout=t))['value']
    except urllib.error.HTTPError as e: return {'http':e.code,'body':e.read().decode()[:400]}
time.sleep(1)
try:
    s=call('POST','/session',{'capabilities':{'alwaysMatch':{'webkitgtk:browserOptions':{'binary':subprocess.getoutput('ls /usr/lib/x86_64-linux-gnu/webkit2gtk-4*/MiniBrowser | head -1'),'args':['--automation','--enable-media-stream=true','--enable-mock-capture-devices=true']}}}})
    if 'sessionId' not in s: print(s); raise SystemExit
    S='/session/'+s['sessionId']; print(s['capabilities'].get('browserName'),s['capabilities'].get('browserVersion'))
    js=lambda code,*a: call('POST',S+'/execute/sync',{'script':code,'args':list(a)})
    call('POST',S+'/url',{'url':U+Q}); time.sleep(1)
    print(js("""window.__err=[]; addEventListener('error',e=>__err.push('E '+e.message)); addEventListener('unhandledrejection',e=>__err.push('R '+e.reason)); const w=console.warn; console.warn=(...a)=>{__err.push(a.join(' ').slice(0,300)); w(...a);};
      // the mock camera shows no face, so a film of a 3D person stands in for it
      const c=document.createElement('canvas'); c.width=720; c.height=1280; const g=c.getContext('2d'); const im=[]; for(let i=1;i<=60;i++){const k=new Image(); k.src='/clips/sam/f'+String(i*2).padStart(4,'0')+'.jpg'; im.push(k);} let n=0; setInterval(()=>{const k=im[n++%60]; if(k.complete&&k.naturalWidth) g.drawImage(k,0,0);},66);
      window.__real=navigator.mediaDevices&&navigator.mediaDevices.getUserMedia; const md=navigator.mediaDevices||{}; const fake=async()=>c.captureStream(15); window.__md=navigator.mediaDevices; if(navigator.mediaDevices) { navigator.mediaDevices.getUserMedia=fake; MediaDevices.prototype.getUserMedia=fake; } else Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:fake,enumerateDevices:async()=>[]}});
      return {ua:navigator.userAgent,offscreen:typeof OffscreenCanvas,ogg:document.createElement('audio').canPlayType('audio/ogg; codecs=opus'),mp4:document.createElement('audio').canPlayType('audio/mp4; codecs="mp4a.40.2"'),secure:isSecureContext,gum:!!window.__real,rvfc:'requestVideoFrameCallback' in HTMLVideoElement.prototype,rec:window.__app&&__app.state.clipType}"""))
    el=call('POST',S+'/element',{'using':'css selector','value':'.big'}); print('start button',call('POST',S+'/element/'+list(el.values())[0]+'/click',{}))
    for i in range(int(sys.argv[3]) if len(sys.argv)>3 else 10):
        time.sleep(4); r=js("const s=__app.state; return JSON.stringify({state:s.state,faces:s.faces,p:s.people.map(x=>[x.state,x.vibe]),way:s.find.way,ms:s.find.ms,rps:s.find.rps,fps:s.draw.fps,playing:s.playing,audio:s.audio,notes:s.find.notes})"); print((i+1)*4,'s',r)
    if 'each' in sys.argv:   # every vibe once, by hand: does each one build and draw in this engine?
        ids=js("return __app.state.scores.map(s=>s.id).concat([__app.state.lead])"); done=[]
        for v in sorted(x for x in set(js("return __app.wardrobe().defs?[...__app.wardrobe().defs.keys()]:[]"))|set(ids) if x):
            js("__app.director.reroll(__app.director.lead, arguments[0])", v); t0=time.time(); ok=False
            while time.time()-t0<9 and not ok: time.sleep(.25); ok=js("const p=__app.state.people[0]; return !!p&&p.state==='show'&&p.vibe===arguments[0]&&p.reveal>0.9", v)
            done.append(v if ok else v+' FAILED')
        print(len(done), 'vibes:', ' '.join(done))
    print(js("return window.__err.slice(0,8)"), js("const t=document.querySelector('.trouble'); return t&&t.innerText"))
    open(f'/tmp/r/{NAME}.png','wb').write(base64.b64decode(call('GET',S+'/screenshot')))
    call('DELETE',S)
finally: drv.terminate(); srv.shutdown()
