"""Remove only this optional layout; dry-run by default. Never touches a game directory."""
from pathlib import Path
import argparse, hashlib, json, re, subprocess, sys

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply',action='store_true',help='apply the verified removal')
    parser.add_argument('--root',type=Path,default=Path(__file__).resolve().parents[1])
    args=parser.parse_args()
    root=args.root.resolve()
    manifest_path=root/'tools/settings-layout-removal.json'
    if not manifest_path.exists():
        print('整理版移除清单不存在；没有改动文件。')
        return
    manifest=json.loads(manifest_path.read_text(encoding='utf-8'))
    def target(relative):
        path=(root/relative).resolve()
        path.relative_to(root)
        return path
    writes={}
    for relative,count in manifest['integration'].items():
        path=target(relative)
        source=path.read_bytes().decode('utf-8')
        if relative.endswith('.html'):
            pattern=r'<!-- BEGIN optional-settings-layout -->\r?\n[\s\S]*?<!-- END optional-settings-layout -->\r?\n'
        else:
            pattern=r'        // BEGIN optional-settings-layout\r?\n[\s\S]*?        // END optional-settings-layout\r?\n'
        result,found=re.subn(pattern,'',source)
        if found!=count: raise ValueError(relative+' 接入标记已改变，停止移除以保护其他修改')
        writes[path]=result.encode('utf-8')
    for relative,entries in manifest['translations'].items():
        path=target(relative);content=json.loads(path.read_text(encoding='utf-8'))
        for key,value in entries.items():
            if content.get(key)!=value: raise ValueError(relative+' 的 '+key+' 已改变，停止移除')
            del content[key]
        writes[path]=(json.dumps(content,ensure_ascii=False,indent=2)+'\n').encode('utf-8')
    deletions=[]
    for relative,expected in manifest['files'].items():
        path=target(relative)
        if not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest()!=expected:
            raise ValueError(relative+' 已改变，停止移除以保护本地修改')
        deletions.append(path)
    module=target(manifest['module'])
    for path in module.rglob('*'):
        if path.is_file() and path.resolve() not in deletions:
            raise ValueError(str(path)+' 不在移除清单中，停止移除')
    print('将移除整理版模块、开关、专用翻译和检查文件；保留原版及其他修改。')
    print('接入与翻译文件：'+str(len(writes))+'；独立文件：'+str(len(deletions)))
    if not args.apply:
        print('当前为预览，没有修改文件。确认移除时使用 --apply。')
        return
    for path,content in writes.items(): path.write_bytes(content)
    for path in deletions: path.unlink()
    for directory in sorted([p for p in module.rglob('*') if p.is_dir()],key=lambda p:len(p.parts),reverse=True): directory.rmdir()
    module.rmdir()
    if not any(module.parent.iterdir()): module.parent.rmdir()
    # Regenerate only the shared translation catalog, preserving unrelated strings.
    subprocess.run(['node','tools/i18n-sync.cjs'],cwd=root,check=True)
    manifest_path.unlink()
    print('整理版已完整移除。未修改任何游戏文件或玩家数据。')

if __name__=='__main__':
    try: main()
    except (OSError,ValueError,subprocess.CalledProcessError) as error:
        print('移除未完成：'+str(error),file=sys.stderr)
        sys.exit(1)
