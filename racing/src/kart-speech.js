// 每次只收一个词。内置词在本机打分，导入的生词可单独选择浏览器识别。
(function(root){
'use strict';
const Context=root.AudioContext||root.webkitAudioContext;
const Recognition=root.SpeechRecognition||root.webkitSpeechRecognition;
function mode(word){
  if(!root.KartAcoustic)return null;
  if(root.KartAcoustic.has(word))return Context&&navigator.mediaDevices?.getUserMedia?'local':null;
  return Recognition&&root.isSecureContext&&normalize(word)?'browser':null;
}
const normalize=text=>String(text).toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim();
function ledit(a,b){
  const m=a.length,n=b.length;
  if(!m)return n;
  if(!n)return m;
  let prev=[],cur=[],i,j;
  for(j=0;j<=n;j++)prev[j]=j;
  for(i=1;i<=m;i++){
    cur[0]=i;
    for(j=1;j<=n;j++){
      const cost=a.charCodeAt(i-1)==b.charCodeAt(j-1)?0:1;
      cur[j]=Math.min(prev[j]+1,cur[j-1]+1,prev[j-1]+cost);
    }
    for(j=0;j<=n;j++)prev[j]=cur[j];
  }
  return prev[n];
}
function seme(a,b){
  if(!a||!b)return 0;
  if(a==b)return 1;
  return 1-ledit(a,b)/Math.max(a.length,b.length);
}
// 近似音形：让 excuse / excuse、handbag / handbag 这类拼写差能对上
function sound(text){
  return String(text).toLowerCase()
    .replace(/[\u2019\u2018']/g,'')
    .replace(/ph/g,'f').replace(/gh/g,'').replace(/kn/g,'n').replace(/wr/g,'r')
    .replace(/ck/g,'k').replace(/qu/g,'kw')
    .replace(/c(?=[eiy])/g,'s').replace(/c/g,'k')
    .replace(/x/g,'ks')
    .replace(/q/g,'k').replace(/z/g,'s')
    .replace(/[^a-z0-9]+/g,' ')
    .replace(/([a-z0-9])\1+/g,'$1')
    .replace(/([a-z0-9])e(?=\s|$)/g,'$1')
    .replace(/[aeiouy]+/g,'a')
    .replace(/\s+/g,' ').trim();
}
function recognitionScore(word,result){
  const best=result?.[0],confidence=best?.confidence;
  if(!best||!normalize(best.transcript)||!normalize(word))return null;
  const w=normalize(word),t=normalize(best.transcript);
  let sim=t==w?1:0;
  if(sim<1){
    const wt=w.split(' '),tt=t.split(' ');
    if(wt.every(x=>tt.indexOf(x)>=0))sim=.95;
    else if(w.length>=3&&t.indexOf(w)>=0)sim=Math.max(sim,.9);
    if(sim<.9){
      sim=Math.max(sim,seme(w,t));
      if(w.length>=4&&t.length>=3)sim=Math.max(sim,seme(sound(w),sound(t)));
      for(const n of [wt.length-1,wt.length,wt.length+1]){
        if(n<1||n>tt.length)continue;
        for(let k=0;k+n<=tt.length;k++){
          const piece=tt.slice(k,k+n).join(' ');
          sim=Math.max(sim,seme(w,piece));
          if(w.length>=4)sim=Math.max(sim,seme(sound(w),sound(piece)));
        }
      }
    }
  }
  if(sim<(w.replace(/ /g,'').length<=3?.82:.64))return 0;
  let sc=Math.round(sim*100)+5;
  if(Number.isFinite(confidence)&&confidence>0&&confidence<=1)sc=Math.round(sc*(.85+.15*confidence));
  return Math.max(0,Math.min(97,sc));
}
function listen(word,method,signal,ready){
  return new Promise(resolve=>{
    let finished=false,timer,ctx,source,stream,processor,recognizer,previous;
    const stopTracks=s=>s?.getTracks().forEach(track=>track.stop());
    const abort=()=>finish('cancel');
    function finish(status,score=null){
      if(finished)return;
      finished=true;
      clearTimeout(timer);
      signal.removeEventListener('abort',abort);
      if(recognizer){
        recognizer.onresult=recognizer.onerror=recognizer.onend=recognizer.onstart=null;
        try{recognizer.abort()}catch{}
      }
      if(processor){
        processor.onaudioprocess=null;
        processor.disconnect();
      }
      source?.disconnect();
      stopTracks(stream);
      if(ctx&&ctx.state!=='closed')ctx.close().catch(()=>{});
      if(previous!==undefined)try{navigator.audioSession.type=previous}catch{}
      resolve({status,score});
    }
    if(signal.aborted)return abort();
    if(!method||method!==mode(word))return finish('unsupported');
    signal.addEventListener('abort',abort,{once:true});
    timer=setTimeout(()=>finish('timeout'),15000);
    function report(score){finish(Number.isFinite(score)?'score':'unclear',score)}
    function fail(e){
      const code=e?.name||e?.error;
      if(['NotAllowedError','SecurityError','not-allowed','service-not-allowed'].includes(code))finish('denied');
      else finish(code==='no-speech'?'unclear':'unavailable');
    }
    try{
      if(navigator.audioSession){
        previous=navigator.audioSession.type;
        navigator.audioSession.type='play-and-record';
      }
    }catch{}
    try{
      if(method==='browser'){
        recognizer=new Recognition();
        recognizer.lang='en-US';
        recognizer.interimResults=recognizer.continuous=false;
        recognizer.maxAlternatives=1;
        recognizer.onstart=()=>{
          clearTimeout(timer);
          timer=setTimeout(()=>finish('unclear'),5500);
          ready();
        };
        recognizer.onerror=fail;
        recognizer.onend=()=>finish('unclear');
        recognizer.onresult=e=>report(recognitionScore(word,e.results[e.resultIndex||0]));
        recognizer.start();
        return;
      }
      // Start the context from the answer gesture, including on iOS. Drop any
      // trailing audio from the prompt before signalling the player to speak.
      const earliest=performance.now()+340;
      ctx=new Context();
      const resumed=ctx.resume();
      const input=navigator.mediaDevices.getUserMedia({audio:{
        channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true
      }}).then(s=>{
        if(finished)stopTracks(s);
        else stream=s;
      });
      Promise.all([resumed,input]).then(()=>{
        if(finished)return;
        clearTimeout(timer);
        timer=setTimeout(()=>finish('unclear'),5100);
        const hz=ctx.sampleRate,samples=new Float32Array(Math.ceil(4.3*hz));
        let n=0,voiced=0,lastVoice=0,started=false;
        source=ctx.createMediaStreamSource(stream);
        // Compatible with embedded browsers and file://. No microphone data
        // is copied to the output, a recording file, storage or the network.
        processor=ctx.createScriptProcessor(1024,1,1);
        processor.onaudioprocess=e=>{
          if(finished||performance.now()<earliest)return;
          if(!started){started=true;ready();if(finished)return}
          const block=e.inputBuffer.getChannelData(0);
          samples.set(block.subarray(0,samples.length-n),n);
          n=Math.min(samples.length,n+block.length);
          let energy=0;
          for(let i=0;i<block.length;i++)energy+=block[i]*block[i];
          if(energy>block.length*.000036){lastVoice=n;voiced+=block.length}
          if(n<samples.length&&(voiced<hz*.1||n-lastVoice<hz*.58))return;
          try{
            report(root.KartAcoustic.score(word,samples.subarray(0,n),hz));
          }catch{finish('unavailable')}
        };
        source.connect(processor);
        processor.connect(ctx.destination);
      }).catch(fail);
    }catch(e){fail(e)}
  });
}
root.KartSpeech={mode,listen};
})(globalThis);
