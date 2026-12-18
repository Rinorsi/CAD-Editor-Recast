"""Prepare 0.101.2, then verify all twelve drafts before publishing any of them."""
import argparse
import importlib.util
import json
import os
from pathlib import Path
import re
import sys

spec = importlib.util.spec_from_file_location('reviewed', Path(__file__).with_name('modrinth-publish-reviewed.py'))
reviewed = importlib.util.module_from_spec(spec)
spec.loader.exec_module(reviewed)
draft = reviewed.draft
VERSION = '0.101.2'
TARGETS = draft.TARGETS + draft.PAPER_TARGETS + [('paper', '26.4')]


def prepare(directory):
    props = draft.properties()
    if props['version'] != VERSION or props['modrinth_id'] != draft.PROJECT_ID:
        raise draft.DraftError('Wrong project or release version')
    notes = (draft.ROOT / 'docs/releases' / f'{VERSION}-modrinth.md').read_text(encoding='utf-8').strip()
    chinese, _, english = notes.partition('### English')
    if not re.search('[一-龥]', chinese) or not english.strip():
        raise draft.DraftError('Missing bilingual release notes')
    return draft.prepare(directory, VERSION, TARGETS), notes


def verify_receipt(record, packages):
    versions = record['versions']
    ids = {v['id'] for v in versions}
    if (record['project_id'] != draft.PROJECT_ID or record['project_slug'] != draft.PROJECT_SLUG
            or record['mode'] != 'apply' or len(versions) != len(packages) or len(ids) != len(packages)
            or not all(re.fullmatch('[A-Za-z0-9]{8}', key) for key in ids)
            or not all(v['status'] == 'draft' for v in versions)):
        raise draft.DraftError('Invalid draft receipt')
    def fingerprints(rows):
        return {(r['version_number'], r['sha256'], r['sha512']) for r in rows}
    if fingerprints(versions) != fingerprints(packages):
        raise draft.DraftError('Drafts do not match the checked build')
    return ids


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory', type=Path)
    parser.add_argument('--apply', action='store_true')
    parser.add_argument('--resume', type=Path, help='Verified complete draft receipt from the same build')
    args = parser.parse_args()
    packages, notes = prepare(args.directory)
    print(f'Checked {len(packages)} packages for {VERSION}, project {draft.PROJECT_ID}', flush=True)
    if not args.apply:
        return
    token = os.environ.get('MODRINTH_TOKEN') or os.environ.get('MODRINTH')
    if not token:
        raise draft.DraftError('No Modrinth token configured')
    folder = draft.ROOT / 'logs/modrinth'
    folder.mkdir(parents=True, exist_ok=True)
    receipt = folder / f'drafts-{VERSION}.json'
    if args.resume:
        record = json.loads(args.resume.read_bytes())
    else:
        if receipt.exists():
            raise draft.DraftError('Existing receipt found. Check it before resuming.')
        record = {'project_id': draft.PROJECT_ID, 'project_slug': draft.PROJECT_SLUG,
                  'receipt_path': str(receipt), 'mode': 'apply', 'versions': []}
        draft.upload(draft.Client(token), packages, VERSION, notes, record)
    ids = verify_receipt(record, packages)
    payload = {'changelog': notes, 'version_type': 'release', 'status': 'listed'}
    published = {'project_id': draft.PROJECT_ID, 'complete': False, 'versions': []}

    def save():
        (folder / f'published-{VERSION}.json').write_text(
            json.dumps(published, ensure_ascii=False, indent=2), encoding='utf-8')

    reviewed.publish(reviewed.Publisher(token, payload, ids), record['versions'], payload,
                     published, save, version=VERSION)


if __name__ == '__main__':
    try:
        main()
    except (draft.DraftError, OSError, ValueError, KeyError) as error:
        sys.exit(str(error))
