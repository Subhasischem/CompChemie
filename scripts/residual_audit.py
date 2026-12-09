import argparse,collections,hashlib,io,json,os,pathlib,re,subprocess,tempfile,tarfile,zipfile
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
def download_scan(endpoint,known):
    s=Scan(known)
    try:
        with tempfile.TemporaryFile() as f:
            p=subprocess.Popen(["gh","api",endpoint],stdout=subprocess.PIPE,stderr=subprocess.DEVNULL)
            try:
                n=0
                while True:
                    chunk=p.stdout.read(1024*1024)
                    if not chunk:break
                    n+=len(chunk)
                    if n>LIMIT:raise ValueError("download budget")
                    f.write(chunk)
                if p.wait()!=0:raise ValueError("download failed")
            finally:
                if p.poll() is None:p.kill();p.wait()
                p.stdout.close()
            f.seek(0);s.archive(f)
    except Exception:s.flags.add("inspection-incomplete")
    return s.result()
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
    p=argparse.ArgumentParser();p.add_argument("mode",choices=["artifacts","logs","delete"]);p.add_argument("--after",type=int,default=0);p.add_argument("--limit",type=int,default=20);p.add_argument("--id",type=int,default=0);args=p.parse_args()
    assert os.environ["GITHUB_REPOSITORY"]==REPO and os.environ["GITHUB_REF"]=="refs/heads/main"
    known=names();assert len(known)==151
    if args.mode=="delete":
        assert os.environ.get("CONFIRM")==f"DELETE VERIFIED RESIDUAL ARTIFACT {args.id}" and os.environ.get("BACKUP")=="true"
        ep=f"repos/{REPO}/actions/artifacts/{args.id}"
        a=gh(ep);all_a=inventory("artifacts")
        newest=max((x["id"] for x in all_a if x["name"]=="github-pages"),default=0)
        assert not protected(a) and a["id"]!=newest and not a["expired"]
        result=download_scan(ep+"/zip",known);emit(result)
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
    subset=[x for x in rows if x["id"]>args.after][:max(1,min(args.limit,30))]
    for x in subset:
        if args.mode=="artifacts":
            result=download_scan(f"repos/{REPO}/actions/artifacts/{x['id']}/zip",known) if not x["expired"] else {"indicators":["expired"]}
            emit({"id":x["id"],"name":x["name"],"digest":x.get("digest"),"protected":protected(x),**result})
        else:
            result=download_scan(f"repos/{REPO}/actions/runs/{x['id']}/logs",known)
            emit({"id":x["id"],"kind":"workflow-log",**result})
    emit({"inventory_total":len(rows),"processed":len(subset),"next_after":subset[-1]["id"] if subset else args.after,"remaining":sum(x["id"]>(subset[-1]["id"] if subset else args.after) for x in rows)})
if __name__=="__main__":main()
