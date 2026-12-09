import io,zipfile,unittest,sys,pathlib
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/"scripts"))
from residual_audit import Scan,protected
class Tests(unittest.TestCase):
    def test_nested(self):
        inner=io.BytesIO()
        with zipfile.ZipFile(inner,"w") as z:z.writestr("data/protected.json",'{"question":"synthetic"}')
        outer=io.BytesIO()
        with zipfile.ZipFile(outer,"w") as z:z.writestr("nested.apk",inner.getvalue())
        s=Scan({"protected.json"});s.archive(outer)
        self.assertEqual(s.result()["known_named_files"],1)
        self.assertIn("question-structure",s.flags)
    def test_protection(self):
        self.assertTrue(protected({"id":16236972159,"name":"github-pages"}))
        self.assertTrue(protected({"id":1,"name":"CompChemie-Studio-signed-release"}))
        self.assertTrue(protected({"id":1,"name":"unknown"}))
        self.assertFalse(protected({"id":1,"name":"github-pages"}))
if __name__=="__main__":unittest.main()
