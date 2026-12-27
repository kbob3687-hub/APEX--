from ship import *
import guard,unittest
class Gate(unittest.TestCase):
    def test_no_traversal(self):
        for name in ['../game','a/../../x','C:/bad ','/abs','a\\bad','a/.env','foo/.git/config','node_modules/pkg/a','x.p12']:
            with self.assertRaises(ValueError):check_name(name)
    def test_synthetic_credentials(self):
        for body in (b'/home/' + b'tester/secret',b'ghp'+b'_'+b'0'*32,b'private_key' + b'="not-a-real-value"'):
            self.assertTrue(guard.check_stream(io.BytesIO(body),'code.js'))
    def test_tags(self):
        for name in ['now','HEAD','--delete','v1.2.3/other','v1.2.3\n']:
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
