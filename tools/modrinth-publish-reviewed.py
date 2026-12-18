"""Publish reviewed 0.101.1 drafts using their original upload receipt.

No changes by default. --apply sets only changelog, version_type and status.
Never creates versions, uploads new jars or edits the project page.
"""
import argparse
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import sys
import urllib.request

spec = importlib.util.spec_from_file_location('draft', Path(__file__).with_name('modrinth-draft.py'))
draft = importlib.util.module_from_spec(spec)
spec.loader.exec_module(draft)
VERSION = '0.101.1'
FABRIC_API_ID = 'P7dR8mSH'
CLIENT_IDS = dict(zip(draft.TARGETS,
                      ('Wge9stuj', 'E2w3iE0G', 'JQtDPd0G', 'K73gy1pm', '8rDUqndj', 'StbscyG8', 'BUhma4B9', 'g26ewReF'),
                      strict=True))
IDS = set(CLIENT_IDS.values())
RECEIPT_SHA256 = '4638ac05d8a47af770d739245453121fb8b74cc57abfa711859d1364124f0810'


def read_receipt(manifest_path, expected_hash, targets):
    raw = manifest_path.read_bytes()
    if hashlib.sha256(raw).hexdigest() != expected_hash:
        raise draft.DraftError(f'上传回执的 SHA-256 与已核对的 CI 回执不一致：{manifest_path.name}')
    manifest = json.loads(raw)
    items = manifest['versions']
    expected = {(version_id, f'{VERSION}+{loader}-{mc}') for (loader, mc), version_id in targets.items()}
    if (manifest.get('project_id') != draft.PROJECT_ID
            or manifest.get('project_slug') != draft.PROJECT_SLUG or manifest.get('mode') != 'apply'
            or len(items) != len(expected)
            or {(item['id'], item['version_number']) for item in items} != expected):
        raise draft.DraftError(f'回执与原项目的固定 {VERSION} 草稿不匹配：{manifest_path.name}')
    for item in items:
        if (item.get('status') != 'draft' or not re.fullmatch(r'[0-9a-f]{128}', item['sha512'])
                or not re.fullmatch(r'[0-9a-f]{64}', item['sha256'])):
            raise draft.DraftError('原上传回执的草稿状态或哈希无效。')
    return items


def prepare(manifest_path, paper=False, update_changelog=False):
    modrinth_notes_path = draft.ROOT / 'docs/releases' / f'{VERSION}-modrinth.md'
    if paper:
        notes = modrinth_notes_path.read_text(encoding='utf-8').strip()
        items = read_paper_receipt(manifest_path)
    else:
        items = read_receipt(manifest_path, RECEIPT_SHA256, CLIENT_IDS)
        notes = (modrinth_notes_path.read_text(encoding='utf-8').strip()
                 if modrinth_notes_path.is_file() else draft.release_notes(VERSION))
    if not notes:
        raise draft.DraftError('版本日志不能为空。')
    if update_changelog:
        return items, {'changelog': notes}
    return items, {'changelog': notes, 'version_type': 'release', 'status': 'listed'}


def read_paper_receipt(manifest_path):
    manifest = json.loads(manifest_path.read_bytes())
    items = manifest['versions']
    targets = {f'{VERSION}+{loader}-{mc}' for loader, mc in draft.PAPER_TARGETS}
    if (manifest.get('project_id') != draft.PROJECT_ID or manifest.get('project_slug') != draft.PROJECT_SLUG
            or manifest.get('mode') != 'apply' or len(items) != len(targets)
            or {item['version_number'] for item in items} != targets):
        raise draft.DraftError('Paper 回执与原项目的三个目标版本不匹配。')
    seen_ids = set(IDS)
    for item in items:
        version_id = item['id']
        if (not re.fullmatch(r'[A-Za-z0-9]{8}', version_id) or version_id in seen_ids
                or item.get('status') != 'draft' or not re.fullmatch(r'[0-9a-f]{128}', item['sha512'])
                or not re.fullmatch(r'[0-9a-f]{64}', item['sha256'])):
            raise draft.DraftError('Paper 回执的草稿身份或哈希无效。')
        seen_ids.add(version_id)
    return items


class Publisher(draft.Client):
    def __init__(self, token, payload, ids=IDS):
        super().__init__(token)
        self.payload = payload
        self.version_paths = {'/version/' + version_id for version_id in ids}

    def request(self, method, path, payload=None, content_type='application/json'):
        if method != 'GET':
            if method != 'PATCH' or path not in self.version_paths or payload != self.payload:
                raise draft.DraftError('禁止修改已检查版本以外的内容。')
        return super().request(method, path, payload, content_type)


def verify_file(file, item):
    request = urllib.request.Request(file['url'], headers={'User-Agent': 'Rinorsi/CAD-Editor-release-verifier'})
    sha256 = hashlib.sha256()
    sha512 = hashlib.sha512()
    size = 0
    with urllib.request.build_opener(draft.NoRedirect).open(request, timeout=30) as response:
        while chunk := response.read(1024 * 1024):
            size += len(chunk)
            if size > file['size']:
                raise draft.DraftError('JAR 下载大小超过远端声明：' + item['version_number'])
            sha256.update(chunk)
            sha512.update(chunk)
    if (size != file['size'] or sha512.hexdigest() != item['sha512']
            or sha256.hexdigest() != item['sha256']):
        raise draft.DraftError('JAR 实际下载内容与构建回执不一致：' + item['version_number'])


def validate(remote, item, payload, published=False, update_changelog=False, version=VERSION):
    loader, mc = item['version_number'].split('+', 1)[1].split('-', 1)
    filename = f'cadeditor-{loader}-{mc}-{version}.jar'
    url = f'https://cdn.modrinth.com/data/{draft.PROJECT_ID}/versions/{item["id"]}/{filename}'
    files = remote.get('files', [])
    file = files[0] if len(files) == 1 else {}
    dependencies = [(dep.get('project_id'), dep.get('version_id'), dep.get('dependency_type'))
                    for dep in remote.get('dependencies', [])]
    expected_dependencies = [(FABRIC_API_ID, None, 'required')] if loader == 'fabric' else []
    allowed_statuses = ('listed',) if update_changelog else ('draft', 'listed')
    if (remote.get('id') != item['id'] or remote.get('project_id') != draft.PROJECT_ID
            or remote.get('version_number') != item['version_number']
            or remote.get('loaders') != [loader] or remote.get('game_versions') != [mc]
            or dependencies != expected_dependencies
            or remote.get('status') not in allowed_statuses
            or (update_changelog and remote.get('version_type') != 'release')
            or remote.get('name') != f'CAD Editor Recast {version} ({loader} {mc})'
            or file.get('filename') != filename or file.get('url') != url
            or file.get('primary') is not True or not isinstance(file.get('size'), int)
            or file['size'] <= 0 or file.get('hashes', {}).get('sha512') != item['sha512']):
        raise draft.DraftError('远端身份、文件或状态与已检查的包不一致：' + item['version_number'])
    if update_changelog:
        if published and any(remote.get(key) != value for key, value in payload.items()):
            raise draft.DraftError('更新日志后的版本内容不一致，请核对：' + item['version_number'])
    elif published or remote['status'] == 'listed':
        if any(remote.get(key) != value for key, value in payload.items()):
            raise draft.DraftError('已公开版本的发布内容不一致，请核对：' + item['version_number'])
    return file


def publish(client, items, payload, record, save, check_file=verify_file, *,
            protected_ids=(), update_changelog=False, version=VERSION):
    target_ids = {item['id'] for item in items}
    allowed_ids = target_ids.union(protected_ids)
    if client.request('GET', '/user').get('username') != draft.OWNER:
        raise draft.DraftError('当前 Modrinth 账号不是 Rinorsi，已停止。')
    project = client.request('GET', '/project/' + draft.PROJECT_ID)
    if project.get('id') != draft.PROJECT_ID or project.get('slug') != draft.PROJECT_SLUG:
        raise draft.DraftError('原项目身份不匹配。')
    record['project_before'] = project
    before_list = client.request('GET', '/project/' + draft.PROJECT_ID + '/version')
    if not set(protected_ids) <= {version['id'] for version in before_list if version['status'] == 'listed'}:
        raise draft.DraftError('未找到应保留的原有公开版本，已停止。')
    if any(v['id'] not in allowed_ids and v['version_number'].startswith(version + '+') for v in before_list):
        raise draft.DraftError('存在额外的同版本公开条目，请人工核对。')
    remotes = {}
    # Read drafts by exact ID: project version listings intentionally omit drafts.
    # Check every target before the first public write.
    for item in items:
        remote = client.request('GET', '/version/' + item['id'])
        file = validate(remote, item, payload, update_changelog=update_changelog, version=version)
        check_file(file, item)
        remotes[item['id']] = remote
        print(f'已核对版本及 JAR：{item["version_number"]} ({file["size"]} bytes)', flush=True)
    record['preflight_verified'] = list(remotes)
    save()
    for item in items:
        remote = remotes[item['id']]
        if update_changelog:
            if remote.get('changelog') != payload['changelog']:
                client.request('PATCH', '/version/' + item['id'], payload)
        elif remote['status'] == 'draft':
            client.request('PATCH', '/version/' + item['id'], payload)
        confirmed = client.request('GET', '/version/' + item['id'])
        file = validate(confirmed, item, payload, published=True, update_changelog=update_changelog, version=version)
        record['versions'].append({'id': confirmed['id'], 'version_number': confirmed['version_number'],
                                   'status': confirmed['status'], 'version_type': confirmed['version_type'],
                                   'changelog': confirmed['changelog'], 'sha512': item['sha512'],
                                   'sha256': item['sha256'], 'filename': file['filename'], 'size': file['size'],
                                   'url': f'https://modrinth.com/mod/cad-editor/version/{confirmed["id"]}'})
        save()
        action = '已更新日志并核对：' if update_changelog else '已正式发布并核对：'
        print(action + item['version_number'], flush=True)
    after = client.request('GET', '/project/' + draft.PROJECT_ID)
    protected = ('id', 'slug', 'title', 'description', 'body', 'license', 'source_url',
                 'issues_url', 'wiki_url', 'discord_url', 'gallery', 'icon_url', 'status')
    if any(project.get(key) != after.get(key) for key in protected):
        raise draft.DraftError('项目页面发生变化，请核对；本脚本未修改项目。')
    after_list = client.request('GET', '/project/' + draft.PROJECT_ID + '/version')
    stable_keys = ('status', 'version_number', 'version_type', 'name', 'changelog',
                   'files', 'loaders', 'game_versions', 'featured', 'dependencies')
    before_other = {v['id']: {k: v.get(k) for k in stable_keys} for v in before_list if v['id'] not in target_ids}
    after_other = {v['id']: {k: v.get(k) for k in stable_keys} for v in after_list if v['id'] not in target_ids}
    if before_other != after_other or not target_ids <= {v['id'] for v in after_list}:
        raise draft.DraftError('版本列表未包含本轮发布的全部版本，或其他版本发生变化，请核对。')
    record['complete'] = True
    record['listed_version_count'] = len(after_list)
    save()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--manifest', type=Path, required=True)
    parser.add_argument('--paper', action='store_true', help='Publish only the Paper CI draft receipt')
    parser.add_argument('--update-changelog', action='store_true',
                        help='Update changelog only on already-listed reviewed versions')
    parser.add_argument('--apply', action='store_true')
    parser.add_argument('--output', type=Path, default=draft.ROOT / f'logs/modrinth/published-{VERSION}.json')
    args = parser.parse_args()
    token = os.environ.get('MODRINTH_TOKEN') or os.environ.get('MODRINTH') or ''
    record = {'project_id': draft.PROJECT_ID, 'complete': False, 'versions': []}
    def save():
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(record, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    try:
        items, payload = prepare(args.manifest, paper=args.paper, update_changelog=args.update_changelog)
        print(f'原项目 MJW1h2CF：核对 {len(items)} 个 {VERSION} 包。', flush=True)
        print(payload['changelog'], flush=True)
        if not args.apply:
            print('本地预检通过，未执行发布。')
            return 0
        if not token:
            raise draft.DraftError('缺少 MODRINTH_TOKEN / MODRINTH。')
        publish(Publisher(token, payload, {item['id'] for item in items}), items, payload, record, save,
                protected_ids=IDS if args.paper else (), update_changelog=args.update_changelog)
        print('完成：https://modrinth.com/mod/cad-editor/versions')
        return 0
    except (draft.DraftError, OSError, ValueError, KeyError) as error:
        message = str(error).replace(token, '[REDACTED]') if token else str(error)
        record['error'] = message
        save()
        print('发布未完成：' + message, file=sys.stderr)
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
