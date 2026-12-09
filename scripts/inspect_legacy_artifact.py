import sys,zipfile,tarfile,posixpath,json
def inspect(path,names):
    hits=set()
    def record(name):
        leaf=posixpath.basename(name.rstrip('/'))
        if leaf in names: hits.add(leaf)
    with zipfile.ZipFile(path) as z:
        for entry in z.infolist():
            record(entry.filename)
            if entry.filename.endswith(('.tar','.tar.gz','.tgz')):
                with z.open(entry) as f,tarfile.open(fileobj=f,mode='r|*') as t:
                    for m in t: record(m.name)
    return len(hits)
if __name__=='__main__':
    count=inspect(sys.argv[1],set(json.load(open(sys.argv[2]))))
    print(count)
