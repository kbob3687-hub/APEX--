from ship import *
import guard,unittest
class Gate(unittest.TestCase):
    def test_candidate_provenance(self):
        from candidate import validate_run
        run=dict(repository=dict(full_name=REPO),head_repository=dict(full_name=REPO),
                 head_sha='a'*40,head_branch='main',path='.github/workflows/release.yml',
                 event='workflow_dispatch',conclusion='success')
        validate_run(run,'a'*40)
        for key,bad in [('head_sha','b'*40),('head_branch','other'),('path','other.yml'),
                        ('event','pull_request'),('conclusion','failure'),
                        ('head_repository',dict(full_name='someone/fork'))]:
            with self.subTest(key=key),self.assertRaises(RuntimeError):
                validate_run({**run,key:bad},'a'*40)
    def test_public_inputs(self):
        from preflight import check_source
        for path in ['x/Build.ZIP','demo/Fuji-HD.html','release-out/tag/capture.png',
                     'master.blend','history.bundle','sample.7z','dist/portable.js']:
            with self.subTest(path=path),self.assertRaises(ValueError):
                check_source(path,'100644',100)
        for path in ['src/index.html','travel/assets/terrain/plan.gz','assets/grass.webp']:
            check_source(path,'100644',50000)
        with self.assertRaises(ValueError):check_source('large.bin','100644',50*1024**2)
        with self.assertRaises(ValueError):check_source('redirect','120000',12)

    def test_catalog(self):
        catalog=json.loads(Path(__file__).with_name('catalog.json').read_bytes())
        self.assertTrue({'v4.0.0','coast-v5.0.0','v5.1.0','v5.1.1'} <= catalog.keys())
        with tempfile.TemporaryDirectory() as tmp:
            d=Path(tmp)
            for tag,m in catalog.items():
                (d/'manifest.json').write_text(json.dumps(m))
                self.assertEqual(metadata(d)['tag'],tag)
            for key,bad in [('ref','main'),('entry','../file'),('player','x'),('assets',{})]:
                (d/'manifest.json').write_text(json.dumps({**m,key:bad}))
                with self.assertRaises(RuntimeError):metadata(d)

    def test_no_resume_from_unrelated_file(self):
        from segments import ranged
        with tempfile.TemporaryDirectory() as tmp:
            ref=Path(tmp)/'source'
            ref.write_bytes(b'abc')
            with self.assertRaises(ValueError):
                ranged('https://github.com/test',ref,ref,sha(ref))
            dest=ref.with_name('out')
            dest.write_bytes(b'abcx')
            with self.assertRaises(ValueError):
                ranged('https://github.com/test',ref,dest,sha(ref))
            self.assertEqual(dest.read_bytes(),b'abcx')

    def test_no_traversal(self):
        for name in ['../game','a/../../x','C:/bad ','/abs','a\\bad','a/.env','foo/.git/config','node_modules/pkg/a','x.p12']:
            with self.assertRaises(ValueError):check_name(name)
    def test_synthetic_credentials(self):
        for body in (b'/home/' + b'tester/secret',b'ghp'+b'_'+b'0'*32,b'private_key' + b'="not-a-real-value"'):
            self.assertTrue(guard.check_stream(io.BytesIO(body),'code.js'))
    def test_tags(self):
        for name in ['now','HEAD','--delete','v1.2.3/other','v1.2.3\n','v1.2.3-..','v1.2.3-abc.']:
            with self.assertRaises(RuntimeError):verify_tag(name)
        for name in ['v4.0.0','coast-v5.0.0','v5.2.0-beta.1']:verify_tag(name)
    def test_no_unknown_stage(self):
        with tempfile.TemporaryDirectory() as tmp:
            d=Path(tmp)
            (d/'manifest.json').write_text('{"tag":"v5.0.1","assets":{}}')
            with self.assertRaises(RuntimeError):verify(d,d)
    @unittest.skipUnless(shutil.which('curl'),'curl unavailable')
    def test_range_retry(self):
        from segments import ranged
        import collections
        attempts=collections.Counter()
        data=b'abcdefghijklmnopq'
        def mock(cmd,capture_output):
            start,end=map(int,cmd[-2].split('-'))
            attempts[start]+=1
            bad=start==4 and attempts[start]==1
            return subprocess.CompletedProcess(cmd,0,b'xxxx' if bad else data[start:end+1])
        with tempfile.TemporaryDirectory() as tmp:
            src=Path(tmp)/'original'
            src.write_bytes(data)
            dest=Path(tmp)/'result'
            ranged('https://github.com/test',src,dest,sha(src),4,runner=mock)
            self.assertEqual(dest.read_bytes(),data)
            self.assertEqual(dict(attempts),{0:1,4:2,8:1,12:1,16:1})
    @unittest.skipUnless(shutil.which('curl'),'curl unavailable')
    def test_partial_range(self):
        from segments import ranged
        data=b'012345678'
        calls=[]
        def mock(cmd,capture_output):
            start,end=map(int,cmd[-2].split('-'))
            calls.append(start)
            if start==3:return subprocess.CompletedProcess(cmd,28,data[3:5])
            return subprocess.CompletedProcess(cmd,0,data[start:end+1])
        with tempfile.TemporaryDirectory() as tmp:
            src=Path(tmp)/'original'
            src.write_bytes(data)
            dest=Path(tmp)/'result'
            dest.write_bytes(data[:3])
            ranged('https://github.com/test',src,dest,sha(src),8,runner=mock)
            self.assertEqual(dest.read_bytes(),data)
            self.assertEqual(calls,[3,5])
            dest.write_bytes(b'wrong')
            with self.assertRaises(ValueError):ranged('https://github.com/test',src,dest,sha(src),8,runner=mock)
if __name__=='__main__':unittest.main()
