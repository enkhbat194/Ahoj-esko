"""Prepare the pinned public Czech model; no private audio or credentials."""
import hashlib, io, json, pathlib, shutil, tarfile, tempfile, urllib.request, zipfile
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
        shutil.copyfile(js,OUT/"vosk.js")
        for name in ("LICENSE","LICENSE.md","LICENSE.txt"):
            p=js.parent.parent/name
            if p.exists(): shutil.copyfile(p,OUT/"LICENSE.vosk-browser");break
        (OUT/"source.json").write_text(json.dumps({"model":"vosk-model-small-cs-0.4-rhasspy","modelLicense":"MIT","source":URL,"sourceSHA256":SHA,"runtime":"vosk-browser@0.0.8","runtimeLicense":"Apache-2.0","archiveBytes":tmp.stat().st_size,"archiveSHA256":hashlib.sha256(tmp.read_bytes()).hexdigest()},indent=2))
        print("VOSK ASSETS READY",tmp.stat().st_size)
if __name__=="__main__":main()
