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
if __name__=='__main__':unittest.main()
