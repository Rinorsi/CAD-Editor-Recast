"""Offline regression tests for the combined Modrinth upload."""
import importlib.util
from pathlib import Path
import unittest


def load(name):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).with_name(name + '.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


batch = load('modrinth-batch')
FakeAPI = load('modrinth-publish-reviewed-test').FakeAPI


class BatchTest(unittest.TestCase):
    def setUp(self):
        self.packages = [dict(version_number=f'{batch.VERSION}+{loader}-{mc}', sha256='a'*64, sha512='b'*128)
                         for loader, mc in batch.TARGETS]
        self.items = [dict(item, id=f'{i:08d}', status='draft') for i, item in enumerate(self.packages)]
        self.record = dict(project_id=batch.draft.PROJECT_ID, project_slug=batch.draft.PROJECT_SLUG,
                           mode='apply', versions=self.items)

    def test_checks_all_twelve_before_publication(self):
        self.assertEqual(len(batch.verify_receipt(self.record, self.packages)), 12)
        client = FakeAPI(self.items)
        for v in client.versions.values():
            v['name'] = v['name'].replace('0.101.1', batch.VERSION)
            for key in ('url', 'filename'):
                v['files'][0][key] = v['files'][0][key].replace('0.101.1', batch.VERSION)
        payload = dict(status='listed', version_type='release', changelog='中文 / English')
        def run():
            batch.reviewed.publish(client, self.items, payload, {'versions': []}, lambda: None,
                                   lambda f, item: None, version=batch.VERSION)
        last = client.versions[self.items[-1]['id']]
        last['game_versions'] = ['26.3']
        with self.assertRaises(batch.draft.DraftError):
            run()
        self.assertEqual(client.writes, [])
        last['game_versions'] = ['26.4']
        run()
        run()
        self.assertEqual(len(client.writes), 12)

    def test_rejects_wrong_file_and_duplicate_id(self):
        for key, bad in [('sha256', 'c'*64), ('id', self.items[0]['id'])]:
            original = self.items[-1][key]
            self.items[-1][key] = bad
            with self.assertRaises(batch.draft.DraftError):
                batch.verify_receipt(self.record, self.packages)
            self.items[-1][key] = original


if __name__ == '__main__':
    unittest.main()
