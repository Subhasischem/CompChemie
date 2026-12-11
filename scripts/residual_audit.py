import argparse,collections,hashlib,io,json,os,pathlib,re,subprocess,tempfile,tarfile,zipfile,time,selectors
MAX=64*1024*1024
LIMIT=512*1024*1024
REPO="Subhasischem/CompChemie"
KEEP={16236972159}
ALLOWED={"github-pages","synthetic-browser-qa","question-quality-report","private-content-inventory","migration-report"}
def gh(endpoint,paginate=False):
    cmd=["gh","api",endpoint]
    if paginate: cmd+=["--paginate","--slurp"]
    return json.loads(subprocess.check_output(cmd))
def names():
    return set(json.loads(subprocess.check_output(["node","-e", """const vm=require('vm'),fs=require('fs');const c=vm.createContext({});vm.runInContext(fs.readFileSync('offline-files.js','utf8'),c);console.log(JSON.stringify([...new Set([...Object.keys(c.CC_OFFLINE_FILES),'CompChemie_PYQ_Library_v3.html','CompChemie_PYQ_Library_v4.html','CompChemie_PYQ_Source_Index_v3.json','CompChemie_PYQ_Source_Index_v4.json','CompChemie_Phase5_Android_Project.zip'])]));"""])))
class Scan:
    def __init__(self,known):
        self.known=known;self.hits=set();self.flags=set();self.bytes=0;self.entries=0
    def member(self,name,size,read,depth):
        self.entries+=1
        if self.entries>50000: raise ValueError("entry budget")
        leaf=name.replace("\\","/").rstrip("/").split("/")[-1]
        if leaf in self.known:self.hits.add(leaf)
        if size>MAX or self.bytes+size>LIMIT:
            self.flags.add("size-limit");return
        self.bytes+=size
        data=read()
        if len(data)!=size:raise ValueError("member size mismatch")
        lower=leaf.lower()
        if lower.endswith((".zip",".apk",".jar",".tar",".tar.gz",".tgz")) or data.startswith(b"PK\x03\x04"):
            if depth>=4:self.flags.add("depth-limit")
            else:self.archive(io.BytesIO(data),depth+1)
        elif lower.endswith((".png",".jpg",".jpeg",".webp",".pdf",".7z",".rar",".gz")):
            self.flags.add("visual-or-unsupported")
        else:
            # Indicators are not proof of content or credentials. Never emit matching bytes.
            if re.search(rb'(?i)["\x27](?:question|questions|correctAnswer|answerKey|options)["\x27]\s*:',data):self.flags.add("question-structure")
            if re.search(rb'github_pat_[A-Za-z0-9_]{30,}|ghp_[A-Za-z0-9]{30,}|sb_secret_[A-Za-z0-9_-]{20,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----',data):self.flags.add("credential-pattern")
    def archive(self,f,depth=0):
        if zipfile.is_zipfile(f):
            with zipfile.ZipFile(f) as z:
                for m in z.infolist():
                    if not m.is_dir():self.member(m.filename,m.file_size,lambda:z.read(m),depth)
        else:
            f.seek(0)
            with tarfile.open(fileobj=f,mode="r:*") as t:
                for m in t:
                    if m.isfile():self.member(m.name,m.size,lambda:t.extractfile(m).read(),depth)
                    elif not m.isdir():self.flags.add("nonregular-entry")
    def result(self):
        return {"known_named_files":len(self.hits),"indicators":sorted(self.flags),"entries":self.entries}
class DownloadError(Exception):
    def __init__(self,reason,retryable=False):
        super().__init__(reason)
        self.reason=reason
        self.retryable=retryable

def classify_download(stderr):
    # Inspect diagnostic text privately; never emit it or response content.
    match=re.search(rb'HTTP\s+(\d{3})\b',stderr,re.I)
    status=int(match.group(1)) if match else None
    if status in (404,410):
        return DownloadError("unavailable-http-"+str(status))
    if status==429 or (status==403 and re.search(rb'rate limit|secondary rate',stderr,re.I)):
        return DownloadError("rate-limited",True)
    if status in (401,403):
        return DownloadError("authorization-http-"+str(status))
    if status in (408,425,500,502,503,504):
        return DownloadError("transient-http-"+str(status),True)
    if status:
        return DownloadError("download-http-"+str(status))
    if re.search(rb'timeout|timed out|connection reset|temporary failure|unexpected EOF|TLS handshake',stderr,re.I):
        return DownloadError("transient-transport",True)
    return DownloadError("download-failed")

def download_archive(endpoint,f):
    # Stream within a hard byte budget; never publish response or diagnostic bytes.
    with tempfile.TemporaryFile() as err:
        p=subprocess.Popen(["gh","api",endpoint],stdout=subprocess.PIPE,stderr=err)
        deadline=time.monotonic()+180
        try:
            with selectors.DefaultSelector() as selector:
                selector.register(p.stdout,selectors.EVENT_READ)
                n=0
                while True:
                    left=deadline-time.monotonic()
                    if left<=0 or not selector.select(left):
                        raise DownloadError("download-timeout",True)
                    chunk=os.read(p.stdout.fileno(),min(1024*1024,LIMIT-n+1))
                    if not chunk:
                        break
                    n+=len(chunk)
                    if n>LIMIT:
                        raise DownloadError("download-budget")
                    f.write(chunk)
            try:
                status=p.wait(timeout=max(0.01,deadline-time.monotonic()))
            except subprocess.TimeoutExpired:
                raise DownloadError("download-timeout",True)
            if status:
                err.seek(0)
                raise classify_download(err.read(65536))
        finally:
            if p.poll() is None:
                p.kill()
                p.wait()
            p.stdout.close()
    f.seek(0)

def download_scan(endpoint,known,retries=1):
    for attempt in range(1,retries+2):
        s=Scan(known)
        try:
            with tempfile.TemporaryFile() as f:
                download_archive(endpoint,f)
                s.archive(f)
            return {**s.result(),"attempts":attempt}
        except DownloadError as exc:
            if exc.retryable and attempt<=retries:
                time.sleep(min(2**attempt,10))
                continue
            reason=exc.reason
        except (zipfile.BadZipFile,tarfile.TarError,EOFError):
            reason="archive-invalid"
        except ValueError:
            reason="inspection-validation-failed"
        except OSError:
            reason="inspection-io-failed"
        except Exception:
            reason="inspection-error"
        s.flags.add("inspection-incomplete")
        return {**s.result(),"failure_reason":reason,"attempts":attempt}

def select_rows(rows,kind,after,limit,cutoff=0,targets=(),current_run=0):
    # A continuation must reuse the first batch's boundary; never chase new runs.
    if after<0 or cutoff<0 or not 1<=limit<=30:
        raise ValueError("invalid batch bounds")
    if after and not cutoff:
        raise ValueError("continuation requires cutoff")
    if targets and (after or len(targets)>limit or len(set(targets))!=len(targets)):
        raise ValueError("invalid targeted retry")
    eligible=[x for x in rows if not (kind=="logs" and x["id"]==current_run)]
    if not cutoff:
        cutoff=max((x["id"] for x in eligible),default=0)
    bounded=sorted((x for x in eligible if x["id"]<=cutoff),key=lambda x:x["id"])
    if targets:
        wanted=set(targets)
        selected=[x for x in bounded if x["id"] in wanted]
        if len(selected)!=len(wanted):
            raise ValueError("target absent, outside cutoff, or current run")
        return bounded,selected,cutoff,0
    pending=[x for x in bounded if x["id"]>after]
    return bounded,pending[:limit],cutoff,max(0,len(pending)-limit)

def inspect_log(row,known):
    if row.get("status")!="completed":
        return {"known_named_files":0,"entries":0,"indicators":["inspection-incomplete"],
                "failure_reason":"run-not-completed","attempts":0}
    return download_scan(f"repos/{REPO}/actions/runs/{row['id']}/logs",known)

def inventory(kind):
    key="artifacts" if kind=="artifacts" else "workflow_runs"
    endpoint=f"repos/{REPO}/actions/{'artifacts' if kind=='artifacts' else 'runs'}?per_page=100"
    pages=gh(endpoint,True)
    rows={x["id"]:x for p in pages for x in p[key]}
    if len(rows)!=pages[0]["total_count"]:raise ValueError("inventory changed or incomplete; retry")
    return sorted(rows.values(),key=lambda x:x["id"])
def protected(a):
    # All APKs and unknown types are protected; preserve current and newest Pages archive.
    return a["id"] in KEEP or a["name"] not in ALLOWED
def emit(x):print(json.dumps(x,sort_keys=True),flush=True)
def main():
    p=argparse.ArgumentParser();p.add_argument("mode",choices=["artifacts","logs","delete"]);p.add_argument("--after",type=int,default=0);p.add_argument("--limit",type=int,default=20);p.add_argument("--id",type=int,default=0);p.add_argument("--cutoff",type=int,default=0);p.add_argument("--targets",default="");args=p.parse_args()
    assert os.environ["GITHUB_REPOSITORY"]==REPO
    ref=os.environ["GITHUB_REF"]
    assert ref=="refs/heads/main" or (ref=="refs/heads/security/phase-2-7-2-scanner" and args.mode!="delete")
    known=names();assert len(known)==151
    if args.mode=="delete":
        assert os.environ.get("CONFIRM")==f"DELETE VERIFIED RESIDUAL ARTIFACT {args.id}" and os.environ.get("BACKUP")=="true"
        ep=f"repos/{REPO}/actions/artifacts/{args.id}"
        a=gh(ep);all_a=inventory("artifacts")
        newest=max((x["id"] for x in all_a if x["name"]=="github-pages"),default=0)
        assert not protected(a) and a["id"]!=newest and not a["expired"]
        result=download_scan(ep+"/zip",known,retries=0);emit(result)
        assert result["known_named_files"]>0 and "inspection-incomplete" not in result["indicators"] and "size-limit" not in result["indicators"] and "depth-limit" not in result["indicators"]
        assert gh(ep)==a
        # Require a separately reviewed exact artifact digest from GitHub metadata.
        assert a.get("digest") and a["digest"]==os.environ.get("EXPECTED_DIGEST")
        subprocess.check_call(["gh","api","--method","DELETE",ep])
        remaining=inventory("artifacts")
        assert not any(x["id"]==args.id for x in remaining)
        assert KEEP.issubset({x["id"] for x in remaining})
        emit({"deleted":args.id,"preserved_current":True});return
    rows=inventory(args.mode)
    targets=tuple(int(v) for v in args.targets.split(",")) if args.targets else ()
    rows,subset,cutoff,remaining=select_rows(rows,args.mode,args.after,args.limit,args.cutoff,targets,int(os.environ.get("GITHUB_RUN_ID","0")))
    for x in subset:
        if args.mode=="artifacts":
            result=download_scan(f"repos/{REPO}/actions/artifacts/{x['id']}/zip",known) if not x["expired"] else {"indicators":["expired"]}
            emit({"id":x["id"],"name":x["name"],"digest":x.get("digest"),"protected":protected(x),**result})
        else:
            result=inspect_log(x,known)
            emit({"id":x["id"],"kind":"workflow-log",**result})
    emit({"inventory_total":len(rows),"processed":len(subset),"next_after":subset[-1]["id"] if subset else args.after,"remaining":remaining,"cutoff":cutoff,"targeted":bool(targets)})
if __name__=="__main__":main()
