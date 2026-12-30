# Runs checker/check.py on Vercel, because GitHub's schedule can be late or not start at all. /api/latest calls it with the agent key.
import json,os,sys,time
from http.server import BaseHTTPRequestHandler
from urllib.error import HTTPError
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','checker'))
import check
last=0
class handler(BaseHTTPRequestHandler):
    def say(self,status,body):
        self.send_response(status); self.send_header('Content-Type','application/json'); self.send_header('Cache-Control','private, no-store'); self.end_headers(); self.wfile.write(json.dumps(body).encode())
    def do_POST(self):
        global last
        def add(jobs): return check.get(os.environ['SITE_URL']+'/api/jobs',{'Authorization':self.headers.get('Authorization') or '','Content-Type':'application/json'},json.dumps({'jobs':jobs}).encode())
        try: add([]) # /api/jobs decides whether the key is right, before any work
        except HTTPError as e: return self.say(401 if e.code==401 else 502,{'error':'Not allowed' if e.code==401 else 'The site did not answer'})
        if time.time()-last<780: return self.say(200,{'skipped':'checked a moment ago'})
        last=time.time(); jobs,bad,n=check.scan(); r=add(jobs) if jobs else {}
        print(len(jobs),'openings from',n-len(bad),'of',n,'boards; failed:',', '.join(bad) or 'none;',r)
        self.say(200,{'boards':n,'failed':len(bad),'found':len(jobs),'added':r.get('added',0)})
