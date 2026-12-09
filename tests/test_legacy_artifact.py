import unittest,tempfile,zipfile,tarfile,io,os,sys
sys.path.insert(0,os.path.join(os.path.dirname(__file__),'../scripts'))
from inspect_legacy_artifact import inspect
class Test(unittest.TestCase):
    def test_nested(self):
        with tempfile.TemporaryDirectory() as d:
            p=os.path.join(d,'a.zip')
            b=io.BytesIO()
            with tarfile.open(fileobj=b,mode='w') as t:
                for name in ['data/secret.json','index.html']:
                    i=tarfile.TarInfo(name); i.size=1;t.addfile(i,io.BytesIO(b'x'))
            with zipfile.ZipFile(p,'w') as z:z.writestr('artifact.tar',b.getvalue())
            self.assertEqual(inspect(p,{'secret.json'}),1)
            self.assertEqual(inspect(p,{'other.json'}),0)
    def test_direct(self):
        with tempfile.TemporaryDirectory() as d:
            p=os.path.join(d,'a.zip')
            with zipfile.ZipFile(p,'w') as z:z.writestr('old/secret.json','x')
            self.assertEqual(inspect(p,{'secret.json'}),1)
if __name__=='__main__':unittest.main()
