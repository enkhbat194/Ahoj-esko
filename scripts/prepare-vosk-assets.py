"""Prepare the pinned public Czech model; no private audio or credentials."""
import gzip, hashlib, io, json, pathlib, shutil, subprocess, tarfile, tempfile, urllib.request, zipfile
ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / "public/cesky-reading-uiux/vosk-assets"
URL = "https://huggingface.co/rhasspy/vosk-models/resolve/e7ac2109d134b5f2404ba95389b2fb51916d4cab/cs/vosk-model-small-cs-0.4-rhasspy.zip"
SHA = "287c3bbefc8ad67b4ab9636eecef3d62acc3719990777d03e226db5a7f19fbda"
def pack(source, target):
    with zipfile.ZipFile(source) as z:
        files = [i for i in z.infolist() if not i.is_dir() and not i.filename.startswith("__MACOSX/")]
        roots = {pathlib.PurePosixPath(i.filename).parts[0] for i in files}
        if len(roots) != 1: raise ValueError("Unexpected model archive structure")
        names = {"/".join(pathlib.PurePosixPath(i.filename).parts[1:]) for i in files}
        if not {"am/final.mdl", "conf/mfcc.conf", "conf/model.conf"}.issubset(names): raise ValueError("Missing Vosk model files")
        if not ("graph/HCLG.fst" in names or {"graph/HCLr.fst","graph/Gr.fst"}.issubset(names)): raise ValueError("Missing decoding graph")
        with tarfile.open(target, "w:gz") as tar:
            for item in sorted(files, key=lambda i:i.filename):
                parts = pathlib.PurePosixPath(item.filename).parts
                if len(parts)<2 or ".." in parts or item.filename.startswith("/") or "\\" in item.filename: raise ValueError("Unsafe archive path")
                info=tarfile.TarInfo("model/"+"/".join(parts[1:])); info.size=item.file_size; info.mode=0o644
                with z.open(item) as f: tar.addfile(info,f)
def prepare_direct_files(source):
    folder=OUT/"cs-direct-v1"
    folder.mkdir(parents=True,exist_ok=True)
    entries=[]
    with zipfile.ZipFile(source) as z:
        for item in sorted(z.infolist(),key=lambda i:i.filename):
            if item.is_dir() or item.filename.startswith("__MACOSX/"): continue
            parts=pathlib.PurePosixPath(item.filename).parts
            if len(parts)<2 or ".." in parts or item.filename.startswith("/") or "\\" in item.filename: raise ValueError("Unsafe archive path")
            name="/".join(parts[1:])
            data=z.read(item)
            if not data: continue
            asset=f"{len(entries):03d}.gz"
            compressed=gzip.compress(data,compresslevel=6,mtime=0)
            (folder/asset).write_bytes(compressed)
            entries.append({"path":name,"asset":asset,"bytes":len(data),"sha256":hashlib.sha256(data).hexdigest(),"compressedBytes":len(compressed)})
    names={e["path"] for e in entries}
    if not {"am/final.mdl","conf/model.conf","graph/HCLr.fst","graph/Gr.fst"}.issubset(names): raise ValueError("Missing model components")
    manifest={"schema":1,"sourceSHA256":SHA,"files":entries,"compressedBytes":sum(e["compressedBytes"] for e in entries),"bytes":sum(e["bytes"] for e in entries)}
    (folder/"manifest.json").write_text(json.dumps(manifest,indent=2))
    print("VOSK DIRECT FILES READY",len(entries),manifest["bytes"],manifest["compressedBytes"])
def main():
    OUT.mkdir(parents=True,exist_ok=True)
    js = ROOT / "node_modules/vosk-browser/dist/vosk.js"
    if not js.is_file(): raise RuntimeError("vosk-browser installation missing")
    with tempfile.TemporaryDirectory() as d:
        src=pathlib.Path(d)/"model.zip"
        with urllib.request.urlopen(URL, timeout=120) as r, src.open("wb") as f: shutil.copyfileobj(r,f)
        if hashlib.sha256(src.read_bytes()).hexdigest()!=SHA: raise ValueError("Czech model SHA256 mismatch")
        tmp=pathlib.Path(d)/"model.tar.gz";pack(src,tmp)
        shutil.copyfile(tmp,OUT/"cs-0.4-rhasspy.tar.gz")
        prepare_direct_files(src)
        # Build a separate worker using the exact public upstream WASM glue; do not
        # depend on the npm package worker's mandatory IDBFS synchronization.
        upstream="4b8eb257503108d96819854d3984372903c2259e"
        glue=pathlib.Path(d)/"vosk-wasm.js"
        with urllib.request.urlopen(f"https://raw.githubusercontent.com/ccoreilly/vosk-browser/{upstream}/lib/src/vosk-wasm.js", timeout=120) as r:
            data=r.read()
        if hashlib.sha1(b"blob "+str(len(data)).encode()+b"\0"+data).hexdigest()!="b20aa715dba08a1abf1414861df70f3a37c02de0": raise ValueError("Upstream WASM glue mismatch")
        glue.write_bytes(data)
        shutil.copyfile(ROOT/"infra/vosk-mem/worker.mjs",pathlib.Path(d)/"worker.mjs")
        subprocess.run([str(ROOT/"node_modules/.bin/esbuild"),str(pathlib.Path(d)/"worker.mjs"),"--bundle","--platform=browser","--format=iife","--target=es2020","--outfile="+str(OUT/"vosk-mem-worker.js")],check=True)
        if not (OUT/"vosk-mem-worker.js").is_file(): raise RuntimeError("MEMFS worker not built")
        shutil.copyfile(js,OUT/"vosk.js")
        for name in ("LICENSE","LICENSE.md","LICENSE.txt"):
            p=js.parent.parent/name
            if p.exists(): shutil.copyfile(p,OUT/"LICENSE.vosk-browser");break
        (OUT/"source.json").write_text(json.dumps({"model":"vosk-model-small-cs-0.4-rhasspy","modelLicense":"MIT","source":URL,"sourceSHA256":SHA,"runtime":"vosk-browser@0.0.8","runtimeLicense":"Apache-2.0","archiveBytes":tmp.stat().st_size,"archiveSHA256":hashlib.sha256(tmp.read_bytes()).hexdigest()},indent=2))
        print("VOSK ASSETS READY",tmp.stat().st_size)
if __name__=="__main__":main()
