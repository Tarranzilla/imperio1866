# Faz da voz Daniel do Windows vários homens adultos: tom abaixo do original, peito maior (formantes mais baixos),
# entonação que oscila como a de gente, ar e rouquidão por ruído na envoltória (sem zumbido periódico, que soa robótico).
import json,subprocess,numpy as np,sys,os
R=np.random.default_rng(1866); SR=22050; root=sys.argv[1]; out=sys.argv[2]
def ff(i,f):
    p=subprocess.run(["ffmpeg","-v","error","-i",i,"-af",f,"-ac","1","-ar",str(SR),"-f","f32le","-"],capture_output=True,check=True); return np.frombuffer(p.stdout,np.float32).astype(float)
def trim(x,th=.02):
    m=np.abs(x).max()+1e-9; e=np.convolve(np.abs(x)/m,np.ones(220)/220,"same"); i=np.where(e>th)[0]; return x[max(0,i[0]-200):i[-1]+900] if len(i) else x
def eq(x,lo,hi,g,low=1.):
    # g: brilho acima de lo..hi (esforço da voz); low: corpo em 120-350 Hz
    X=np.fft.rfft(x); f=np.fft.rfftfreq(len(x),1/SR); X*=1+(g-1)*np.clip((f-lo)/(hi-lo),0,1)*(f<6500); X*=1+(low-1)*np.exp(-((f-220)/130)**2); X[f>6500]*=.35; X[f<70]*=.1; return np.fft.irfft(X,len(x))
def drift(x,pts,amt):
    # entonação: curva dada + deriva lenta aleatória (a TTS antiga é monótona) + tremor leve
    n=len(x); t=np.linspace(0,1,n); r=np.interp(t,*zip(*pts)); k=max(3,int(n/SR*3)); r*=1+np.interp(t,np.linspace(0,1,k),R.normal(0,amt,k)); r*=1+.008*np.sin(2*np.pi*R.uniform(4.5,6)*np.arange(n)/SR)
    p=np.cumsum(r); p=p[p<n-1]; return np.interp(p,np.arange(n),x)
def air(x,a,sm=260):
    # sopro e rouquidão: ruído que segue a voz, mais forte nos agudos
    e=np.convolve(np.abs(x),np.ones(sm)/sm,"same"); w=R.normal(0,1,len(x)); w=np.diff(w,prepend=0)*.7+w*.3; return x+w*e*a
def done(x,drive,pk=.9):
    x=x/(np.sqrt(np.mean(x**2))+1e-9)*.16; x=np.tanh(x*drive)/np.tanh(drive); x=x-x.mean(); x*=pk/np.abs(x).max(); k=min(len(x)//6,700); x[-k:]*=np.linspace(1,0,k); x[:90]*=np.linspace(0,1,90); return x
def man(f,pitch,tempo):
    # z<1: trato vocal maior (homem mais corpulento); pitch: altura da voz sem mexer nos formantes
    z=float(R.choice([.84,.87,.9,.93,.96])); return trim(ff(f,f"aresample=48000,asetrate={int(48000*z)},aresample=48000,rubberband=tempo={tempo/z:.4f}:pitch={pitch:.3f}:formant=preserved"))
L=json.load(open(root+"/list.json",encoding="utf8")); C=[]
for q in L:
    f=f"{root}/raw/{q['id']}.wav"; k=q["k"]
    if k=="fala": x=man(f,R.uniform(.86,1.0),R.uniform(.94,1.04)); x=drift(x,[(0,1),(1,.96)],.035); x=air(eq(x,1800,4000,1.15,1.35),.06); C.append(("fala",q["s"],done(x,1.1)))
    elif k=="gemido": x=man(f,R.uniform(.88,1.0),R.uniform(.9,1)); x=drift(x,[(0,.96),(.5,1.02),(1,.88)],.04); x=air(eq(x,1500,3500,.9,1.3),.4,400); C.append(("gemido",q["s"],done(x,1.1)))
    elif k in("ordem","carga","dor"):
        p=R.uniform(1.0,1.14) if k!="dor" else R.uniform(1.04,1.2); x=man(f,p,R.uniform(.86,.98)); x=drift(x,[(0,.96),(.3,R.uniform(1.03,1.08)),(.75,1.01),(1,.9)],.03)
        x=air(eq(x,900,3000,2.2,1.4),R.uniform(.12,.22) if k!="dor" else R.uniform(.25,.4)); C.append((k,q["s"],done(x,2.2)))
    else:
        for _ in range(2):
            p=R.uniform(1.05,1.35); x=man(f,p,R.uniform(.6,.95)); x=drift(x,[(0,.85),(.12,1.04),(R.uniform(.3,.55),R.uniform(.98,1.08)),(.8,.93),(1,.78)],.04); x=air(eq(x,800,3000,2.6,1.3),R.uniform(.3,.55)); x=x*np.interp(np.linspace(0,1,len(x)),[0,.06,.6,1],[.5,1,.85,.2]); C.append(("grito",2,done(x[:int(2.1*SR)],2.6)))
        p=R.uniform(.82,1.0); x=man(f,p,1.5); m=int(R.uniform(.2,.42)*SR); a=int(R.uniform(0,.12)*SR); x=x[a:a+m]; x=air(eq(x,800,3000,1.8,1.5),.5)*np.exp(-np.linspace(0,R.uniform(1.6,3),len(x[:m]))); C.append(("golpe",2,done(x,2.2)))
idx=[];P=[];t=0;gap=np.zeros(int(.12*SR))
for k,s,x in C: idx.append([k,s,round(t/SR,4),round(len(x)/SR,4)]); P+= [x,gap]; t+=len(x)+len(gap)
y=(np.concatenate(P)*32000).astype("<i2").tobytes(); subprocess.run(["ffmpeg","-y","-v","error","-f","s16le","-ar",str(SR),"-ac","1","-i","-","-b:a","72k",out+"/vozes.mp3"],input=y,check=True)
json.dump(idx,open(out+"/vozes.json","w")); import collections; print(collections.Counter((a,b) for a,b,_,_ in idx), t/SR,"s",os.path.getsize(out+"/vozes.mp3")//1024,"KB"); bad=[i for i,(k,s,x) in enumerate(C) if not np.isfinite(x).all() or len(x)<.12*SR]; print("ruins",bad)
