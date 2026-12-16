"""Execute the exact disabled template's shell guard in disposable Git repositories."""
import os,pathlib,subprocess,tempfile,unittest,re
ROOT=pathlib.Path(__file__).resolve().parents[2]
TEMPLATE=ROOT/'android/releases/android-179-protected-signing.yml.disabled'
class ExecutionGuard(unittest.TestCase):
    def test_guard(self):
        text=TEMPLATE.read_text()
        self.assertIn('false && github.event_name',text)
        block=text.split('      - name: Require exact independently approved execution commit\n',1)[1].split('      - uses:',1)[0]
        script=block.split('        run: |\n',1)[1]
        script='\n'.join(line[10:] for line in script.splitlines())
        with tempfile.TemporaryDirectory() as tmp:
            def git(*args):
                return subprocess.check_output(['git','-C',tmp,*args],stderr=subprocess.DEVNULL,text=True).strip()
            git('init','-q');git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','--allow-empty','-qm','first')
            first=git('rev-parse','HEAD')
            git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','--allow-empty','-qm','second')
            head=git('rev-parse','HEAD')
            good={'CC_APPROVED_EXECUTION_SHA':head,'GITHUB_SHA':head,'CC_WORKFLOW_SHA':head,'GITHUB_REF':'refs/heads/main','GITHUB_RUN_ATTEMPT':'1','CC_APPROVED_RUN_ID':'12345','GITHUB_RUN_ID':'12345','CC_WORKFLOW_REF':'Subhasischem/CompChemie/.github/workflows/android-179-protected-signing.yml@refs/heads/main'}
            cases=[('matching',{},True),('missing approval',{'CC_APPROVED_EXECUTION_SHA':None},False),('empty approval',{'CC_APPROVED_EXECUTION_SHA':''},False),('malformed approval',{'CC_APPROVED_EXECUTION_SHA':'xyz'},False),('uppercase approval',{'CC_APPROVED_EXECUTION_SHA':'A'*40},False),('event mismatch',{'GITHUB_SHA':first},False),('workflow mismatch',{'CC_WORKFLOW_SHA':first},False),('checkout mismatch',{'CC_APPROVED_EXECUTION_SHA':first,'GITHUB_SHA':first,'CC_WORKFLOW_SHA':first},False),('wrong branch',{'GITHUB_REF':'refs/heads/test'},False),('missing workflow SHA',{'CC_WORKFLOW_SHA':None},False),('missing event SHA',{'GITHUB_SHA':None},False),('missing ref',{'GITHUB_REF':None},False),('rerun',{'GITHUB_RUN_ATTEMPT':'2'},False),('missing attempt',{'GITHUB_RUN_ATTEMPT':None},False),('wrong approved run',{'CC_APPROVED_RUN_ID':'12346'},False),('missing approved run',{'CC_APPROVED_RUN_ID':None},False),('malformed approved run',{'CC_APPROVED_RUN_ID':'abc'},False),('missing actual run',{'GITHUB_RUN_ID':None},False),('wrong workflow ref',{'CC_WORKFLOW_REF':'Subhasischem/CompChemie/.github/workflows/other.yml@refs/heads/main'},False),('missing workflow ref',{'CC_WORKFLOW_REF':None},False)]
            for name,changes,expected in cases:
                with self.subTest(name=name):
                    env={'PATH':os.environ['PATH'],'HOME':tmp,**good,**changes}
                    env={k:v for k,v in env.items() if v is not None}
                    result=subprocess.run(['bash','-c',script],cwd=tmp,env=env,capture_output=True)
                    self.assertEqual(result.returncode==0,expected,(name,result.stderr))
                    print('PASS execution guard:',name,flush=True)
if __name__=='__main__':unittest.main()
