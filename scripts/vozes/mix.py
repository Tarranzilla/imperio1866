import json,subprocess,wave,numpy as np,sys,os
R=np.random.default_rng(1866); SR=22050; root=sys.argv[1]; out=sys.argv[2]
def ff(i,f): 
    p=subprocess.run(["ffmpeg","-v","error","-i",i,"-af",f,"-ac","1","-ar",str(SR),"-f","f32le","-"],capture_output=True,check=True); return np.frombuffer(p.stdout,np.float32).astype(float)
def trim(x,th=.02):
    m=np.abs(x).max()+1e-9; e=np.convolve(np.abs(x)/m,np.ones(220)/220,"same"); i=np.where(e>th)[0]; return x[max(0,i[0]-200):i[-1]+900] if len(i) else x
def tilt(x,lo,hi,g):
    X=np.fft.rfft(x); f=np.fft.rfftfreq(len(x),1/SR); X*=1+(g-1)*np.clip((f-lo)/(hi-lo),0,1)*(f<7800); X[f<90]*=.1; return np.fft.irfft(X,len(x))
def warp(x,pts):
    n=len(x); r=np.interp(np.linspace(0,1,n),*zip(*pts)); r=r*(1+.012*np.sin(2*np.pi*R.uniform(4.5,6.5)*np.arange(n)/SR)*np.linspace(0,1,n)); p=np.cumsum(r); p=p[p<n-1]; return np.interp(p,np.arange(n),x)
def rough(x,a):
    n=len(x); t=np.arange(n)/SR; w=np.cumsum(R.uniform(55,85)+np.interp(t,np.arange(0,t[-1]+.06,.05),R.normal(0,14,len(np.arange(0,t[-1]+.06,.05)))))/SR; m=1-a*(.5+.5*np.sign(np.sin(2*np.pi*w))*np.abs(np.sin(2*np.pi*w))**.5); e=np.convolve(np.abs(x),np.ones(300)/300,"same"); return x*m+R.normal(0,1,n)*e*a*.22
def done(x,drive,pk=.9):
    x=x/(np.sqrt(np.mean(x**2))+1e-9)*.16; x=np.tanh(x*drive)/np.tanh(drive); x=x-x.mean(); x*=pk/np.abs(x).max(); k=min(len(x)//6,700); x[-k:]*=np.linspace(1,0,k); x[:90]*=np.linspace(0,1,90); return x
L=json.load(open(root+"/list.json",encoding="utf8")); S=[.86,.91,.96,1.,1.04,1.09,1.14]; C=[]
for q in L:
    f=f"{root}/raw/{q['id']}.wav"; z=float(R.choice(S)); base=f"aresample=48000,asetrate={int(48000*z)},aresample=48000,rubberband=tempo={1/z:.4f}"
    if q["k"]=="fala": x=tilt(trim(ff(f,base)),1500,4000,1.5); C.append(("fala",q["s"],done(x,1.1)))
    elif q["k"]=="gemido": x=trim(ff(f,base)); n=len(x); x=warp(x,[(0,.92),(.5,1.02),(1,.84)]); x=x+R.normal(0,1,len(x))*np.convolve(np.abs(x),np.ones(400)/400,"same")*.35; C.append(("gemido",q["s"],done(x,1.1)))
    elif q["k"] in("ordem","carga","dor"):
        p=R.uniform(1.12,1.42); x=trim(ff(f,base+f",rubberband=pitch={p:.3f}:formant=preserved:tempo={R.uniform(.82,.98):.3f}")); x=warp(x,[(0,.94),(.3,R.uniform(1.04,1.12)),(.75,1.03),(1,.86)]); x=tilt(x,900,3200,3.2); x=rough(x,R.uniform(.12,.3) if q["k"]!="dor" else R.uniform(.25,.5)); C.append((q["k"],q["s"],done(x,2.6)))
    else:
        for _ in range(2):
            p=R.uniform(1.45,2.05); x=trim(ff(f,base+f",rubberband=pitch={p:.3f}:formant=preserved:tempo={R.uniform(.55,.95):.3f}")); x=warp(x,[(0,.8),(.12,1.06),(R.uniform(.3,.55),R.uniform(.98,1.12)),(.8,.92),(1,.72)]); x=rough(tilt(x,800,3000,3.4),R.uniform(.35,.75)); x=x*np.interp(np.linspace(0,1,len(x)),[0,.06,.6,1],[.5,1,.85,.2]); C.append(("grito",2,done(x[:int(2.1*SR)],3)))
        p=R.uniform(.95,1.35); x=trim(ff(f,base+f",rubberband=pitch={p:.3f}:formant=preserved:tempo=1.5")); m=int(R.uniform(.2,.42)*SR); a=int(R.uniform(0,.12)*SR); x=x[a:a+m]; x=rough(tilt(x,800,3000,2.4),.45)*np.exp(-np.linspace(0,R.uniform(1.6,3),len(x[:m]))); C.append(("golpe",2,done(x,2.4)))
idx=[];P=[];t=0;gap=np.zeros(int(.12*SR))
for k,s,x in C: idx.append([k,s,round(t/SR,4),round(len(x)/SR,4)]); P+= [x,gap]; t+=len(x)+len(gap)
y=(np.concatenate(P)*32000).astype("<i2").tobytes(); subprocess.run(["ffmpeg","-y","-v","error","-f","s16le","-ar",str(SR),"-ac","1","-i","-","-b:a","72k",out+"/vozes.mp3"],input=y,check=True)
json.dump(idx,open(out+"/vozes.json","w")); import collections; print(collections.Counter((a,b) for a,b,_,_ in idx), t/SR,"s",os.path.getsize(out+"/vozes.mp3")//1024,"KB"); bad=[i for i,(k,s,x) in enumerate(C) if not np.isfinite(x).all() or len(x)<.12*SR]; print("ruins",bad)
