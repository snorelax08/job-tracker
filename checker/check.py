# Reads the company job boards in boards.txt and sends openings from the last 48 hours to the site. No AI, no keys.
#   python3 check.py         print what it would send
#   python3 check.py send    send it (GitHub Actions; needs SITE_URL)
import gzip,html,json,os,re,sys,time,urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime,timedelta,timezone
H=48
API={'ashby':'https://api.ashbyhq.com/posting-api/job-board/%s','lever':'https://api.lever.co/v0/postings/%s?mode=json',
 'greenhouse':'https://boards-api.greenhouse.io/v1/boards/%s/jobs',
 'smartrecruiters':'https://api.smartrecruiters.com/v1/companies/%s/postings?limit=100&country=in'}
def get(u,headers={},data=None):
    r=urllib.request.urlopen(urllib.request.Request(u,data=data,headers={'User-Agent':'job-tracker','Accept-Encoding':'gzip',**headers}),timeout=30)
    b=r.read(); return json.loads(gzip.decompress(b) if r.headers.get('Content-Encoding')=='gzip' else b)
def ts(s): return datetime.fromisoformat(s.replace('Z','+00:00')).timestamp()
def text(h): return re.sub(r'\s+',' ',re.sub('<[^>]+>',' ',html.unescape(html.unescape(h or ''))))
def read(kind,co):
    d=get(API[kind]%co); out=[]
    if kind=='ashby':
        for j in d['jobs']: out.append((j['title'],' / '.join([j.get('location') or '']+[x.get('location','') for x in j.get('secondaryLocations') or []])+(' remote' if j.get('isRemote') else ''),ts(j['publishedAt']),j['jobUrl'],j.get('descriptionPlain') or ''))
    elif kind=='lever':
        for j in d: out.append((j['text'],' / '.join(j['categories'].get('allLocations') or [j['categories'].get('location','')])+' '+(j.get('workplaceType') or ''),j['createdAt']/1000,j['hostedUrl'],text(j.get('description','')+' '.join(l['text']+l['content'] for l in j.get('lists',[]))+j.get('additional',''))))
    elif kind=='greenhouse':
        for j in d['jobs']: out.append((j['title'],j['location']['name'],ts(j.get('first_published') or j['updated_at']),j['absolute_url'],'#'+f'https://boards-api.greenhouse.io/v1/boards/{co}/jobs/{j["id"]}'))
    else:
        for j in d['content']:
            l=j.get('location',{}); out.append((j['name'],f"{l.get('city','')}, India"+(' remote' if l.get('remote') else ''),ts(j['releasedDate']),f"https://jobs.smartrecruiters.com/{co}/{j['id']}",'#'+j['ref']))
    return [(co,)+x for x in out]
IN=re.compile(r'india|bengaluru|bangalore|hyderabad|pune|mumbai|gurgaon|gurugram|noida|delhi|chennai|kolkata|ahmedabad|jaipur|kochi|indore',re.I)
OPEN=re.compile(r'^\W*(remote|anywhere|global|worldwide)\W*(remote|global|worldwide|anywhere)?\W*$|apac|asia',re.I)
ROLE=re.compile(r'engineer|developer|sde\b|software|product|analyst|\bai\b|\bml\b|machine learning|data|program|project|founder|research|vision|associate|intern|trainee|graduate|fresher|implementation|operations|solutions',re.I)
SENIOR=re.compile(r'senior|\bsr\b|staff|principal|\blead\b|director|head|\bvp\b|vice president|architect|\bmanager (ii|iii|2|3)|\b(ii|iii|iv)\b|\b[234]\b|counsel|sales|account exec|recruit|nurse|mechanical|civil|(?<!product )(?<!program )(?<!project )manager',re.I)
YEARS=re.compile(r'(\d{1,2})\s*(?:\+|plus)?\s*(?:(?:-|–|—|to)\s*(\d{1,2})\s*\+?)?\s*(?:years?|yrs?)',re.I)
def minyears(t):
    if re.search(r'\b0\s*(?:-|–|—|to)\s*\d+\+?\s*(?:years?|yrs?)',t,re.I): return 0
    m=[int(x[1]) for x in YEARS.finditer(t) if 'experience' in t[max(0,x.start()-80):x.end()+150].lower() and int(x[1])<20]
    return min(m) if m else None
def safe(b):
    try: return b,read(*b),None
    except Exception as e: return b,[],repr(e)[:80]
def describe(d):
    if d[:1]!='#': return d
    try: j=get(d[1:])
    except Exception: return ''
    return text(j['content']) if 'content' in j else text(' '.join(s.get('text','') for s in j['jobAd']['sections'].values()))
def scan():
    boards=[l.split() for l in open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'boards.txt')) if l.strip()]
    with ThreadPoolExecutor(12) as ex: res=list(ex.map(safe,boards))
    bad=[' '.join(b) for b,_,e in res if e]; found=[]
    hits=[j for _,jobs,_ in res for j in jobs if time.time()-j[3]<=H*3600 and (IN.search(j[2]) or OPEN.search(j[2])) and ROLE.search(j[1]) and not SENIOR.search(j[1])]
    with ThreadPoolExecutor(8) as ex: texts=list(ex.map(lambda j:describe(j[5]),hits))
    for (co,t,loc,when,u,_),desc in zip(hits,texts):
        y=minyears(desc)
        if y: continue
        found.append({'link':u,'role':t.strip(),'company':co.replace('-',' ').title() if co.islower() else co,'location':loc.strip(' /'),'date':datetime.fromtimestamp(when,timezone(timedelta(hours=5,minutes=30))).strftime('%Y-%m-%d'),'experience':'Starts at 0 years' if y==0 else '','checkYears':y is None,'when':when})
    return sorted(found,key=lambda j:-j.pop('when')),bad,len(boards)
if __name__=='__main__':
    jobs,bad,n=scan(); print(len(jobs),'openings from',n-len(bad),'of',n,'boards; failed:',', '.join(bad) or 'none')
    if sys.argv[1:]!=['send']:
        for j in jobs: print(j)
    elif jobs:
        e=os.environ
        tok=get(e['ACTIONS_ID_TOKEN_REQUEST_URL']+'&audience=job-tracker',{'Authorization':'bearer '+e['ACTIONS_ID_TOKEN_REQUEST_TOKEN']})['value']
        print(get(e['SITE_URL']+'/api/jobs',{'Authorization':'Bearer '+tok,'Content-Type':'application/json'},json.dumps({'jobs':jobs}).encode()))
    if len(bad)>n/2: sys.exit('Most boards failed')
