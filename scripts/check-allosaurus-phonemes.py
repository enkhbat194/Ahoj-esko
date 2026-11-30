"""Research-only synthetic Czech phoneme baseline. Not a pronunciation grade."""
import json, pathlib, subprocess, time, unicodedata, wave
import torch
from allosaurus.app import read_recognizer

out=pathlib.Path("allosaurus-evidence")
out.mkdir(exist_ok=True)
torch.set_num_threads(2)
t=time.perf_counter()
model=read_recognizer("latest")
report={"model":"uni2005/latest","synthetic":True,"iphone":False,
        "loadSeconds":time.perf_counter()-t,"czechInventory":model.is_available("ces"),
        "cases":[],"pairs":[]}
cases={"rada":"rada","rada_caron":"řada","byt":"byt","byt_long":"být",
       "pas":"pas","pas_long":"pás","cena":"cena","cena_caron":"čena",
       "sila":"sila","sila_caron":"šila","hora":"hora","chora":"chora",
       "greeting":"Dobrý den. Jak se máte?","name":"Eba"}
pairs=[("rada","rada_caron"),("byt","byt_long"),("pas","pas_long"),
       ("cena","cena_caron"),("sila","sila_caron"),("hora","chora")]
results={}
for key,text in cases.items():
    wav=out/(key+".wav")
    subprocess.run(["espeak-ng","-v","cs","-s","140","-w",str(wav),text],check=True)
    with wave.open(str(wav)) as w: duration=w.getnframes()/w.getframerate()
    row={"id":key,"text":text,"audioSeconds":duration}
    for lang in ["ipa"]+(["ces"] if report["czechInventory"] else []):
        t=time.perf_counter()
        phones=model.recognize(str(wav),lang_id=lang)
        row[lang]={"phones":phones,"elapsedSeconds":time.perf_counter()-t,
                   "timed":model.recognize(str(wav),lang_id=lang,timestamp=True)}
    report["cases"].append(row);results[key]=row
    print(json.dumps(row,ensure_ascii=False),flush=True)
for a,b in pairs:
    # Different outputs are necessary, not sufficient, for correct phonetic discrimination.
    row={"pair":[a,b],"different":{}}
    for lang in ["ipa"]+(["ces"] if report["czechInventory"] else []):
        row["different"][lang]=unicodedata.normalize("NFC",results[a][lang]["phones"])!=unicodedata.normalize("NFC",results[b][lang]["phones"])
    report["pairs"].append(row)
    print("PAIR",json.dumps(row,ensure_ascii=False),flush=True)
(out/"report.json").write_text(json.dumps(report,ensure_ascii=False,indent=2))
assert all(r["ipa"]["phones"].strip() for r in report["cases"]),"Empty phone transcription"
print("BASELINE_COMPLETE; synthetic test only; no production quality or device pass")
