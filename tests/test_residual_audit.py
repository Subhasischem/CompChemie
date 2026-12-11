import io,zipfile,unittest,sys,pathlib
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/"scripts"))
from residual_audit import Scan,protected,select_rows,classify_download,download_scan,DownloadError,inspect_log
from unittest.mock import patch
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
    def test_fixed_cutoff_and_self(self):
        rows=[{"id":i} for i in (1,2,3,4)]
        bounded,selected,cutoff,remaining=select_rows(rows,"logs",0,2,current_run=4)
        self.assertEqual(([x["id"] for x in selected],cutoff,remaining),([1,2],3,1))
        bounded,selected,cutoff,remaining=select_rows(rows+[{"id":5}],"logs",2,2,cutoff,current_run=5)
        self.assertEqual(([x["id"] for x in selected],cutoff,remaining),([3],3,0))
        with self.assertRaises(ValueError):select_rows(rows,"logs",2,2)
    def test_targets(self):
        rows=[{"id":i} for i in (1,2,3)]
        _,selected,_,_=select_rows(rows,"logs",0,2,3,(2,),3)
        self.assertEqual([x["id"] for x in selected],[2])
        for targets in ((3,),(4,),(2,2)):
            with self.assertRaises(ValueError):select_rows(rows,"logs",0,2,3,targets,3)
    def test_error_classification(self):
        for status,reason,retry in [(404,"unavailable-http-404",False),(410,"unavailable-http-410",False),(403,"authorization-http-403",False),(503,"transient-http-503",True),(429,"rate-limited",True)]:
            e=classify_download(("gh: error (HTTP %s)"%status).encode())
            self.assertEqual((e.reason,e.retryable),(reason,retry))
    def test_retry_and_no_retry(self):
        with patch("residual_audit.download_archive",side_effect=[DownloadError("transient-http-503",True),DownloadError("unavailable-http-404")]) as download,patch("residual_audit.time.sleep"):
            result=download_scan("test",set())
            self.assertEqual(download.call_count,2)
            self.assertEqual(result["failure_reason"],"unavailable-http-404")
            self.assertIn("inspection-incomplete",result["indicators"])
        with patch("residual_audit.download_archive",side_effect=DownloadError("authorization-http-403")) as download:
            self.assertEqual(download_scan("test",set())["attempts"],1)
            self.assertEqual(download.call_count,1)
    def test_pending_log(self):
        with patch("residual_audit.download_scan") as download:
            self.assertEqual(inspect_log({"id":1,"status":"in_progress"},set())["failure_reason"],"run-not-completed")
            download.assert_not_called()
    def test_invalid_archive(self):
        with patch("residual_audit.download_archive",side_effect=lambda endpoint,f:(f.write(b"invalid"),f.seek(0))):
            result=download_scan("test",set())
            self.assertIn("inspection-incomplete",result["indicators"])
            self.assertEqual(result["attempts"],1)
if __name__=="__main__":unittest.main()
