import importlib.util,json,pathlib,subprocess,torch,torchaudio
spec=importlib.util.spec_from_file_location("gop","scripts/check-prak-gop.py")
g=importlib.util.module_from_spec(spec);spec.loader.exec_module(g)
out=pathlib.Path("prak-js-evidence");out.mkdir(exist_ok=True)
model=g.load_model();rows=[]
for text,target in [("Dobrý den","dobrýden"),("citrón","cytrón"),("rada","rada"),("řada","řada"),("pás","pás")]:
    src=out/"source.wav";wav=out/"fixture.wav"
    subprocess.run(["espeak-ng","-v","cs","-s","140","-w",str(src),text],check=True)
    subprocess.run(["ffmpeg","-v","error","-y","-i",str(src),"-ac","1","-ar","16000",str(wav)],check=True)
    wave,sr=torchaudio.load(str(wav));lp,x,fallback=g.audio_logits(model,wav)
    with torch.inference_mode(): logits=model(x).numpy()
    rows.append(dict(name=text,target=target,pcm=wave[0].tolist(),frames=x.reshape(len(x),-1).tolist(),logits=logits.tolist(),fallback=fallback,pathMean=g.alignment(lp,target)["pathMean"]))
(out/"fixture.json").write_text(json.dumps(rows))
