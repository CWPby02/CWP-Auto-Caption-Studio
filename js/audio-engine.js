/* CWP Auto Caption Studio — local video audio extraction */
(() => {
  const RATE=16000,MAX_SECONDS=300,CAPTURE_RATE=1;
  function mime(){if(!window.MediaRecorder)throw new Error("This browser does not support local audio recording. Try a recent Chrome browser.");return ["audio/webm;codecs=opus","audio/webm","audio/mp4"].find(x=>MediaRecorder.isTypeSupported?.(x))||"";}
  function mono16k(buffer){
    const length=Math.ceil(buffer.duration*RATE),ratio=buffer.sampleRate/RATE,out=new Float32Array(length);
    const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i));
    for(let i=0;i<length;i++){const p=i*ratio,l=Math.floor(p),r=Math.min(l+1,buffer.length-1),f=p-l;let v=0;for(const c of channels)v+=c[l]*(1-f)+c[r]*f;out[i]=v/channels.length;}
    return out;
  }
  async function extractFromVideo(video,onProgress=()=>{},opts={}){
    if(!video?.src||!Number.isFinite(video.duration)||video.duration<=0)throw new Error("Open a saved video before generating captions.");
    if(video.duration>MAX_SECONDS)throw new Error("For this mobile-friendly version, videos must be 5 minutes or shorter.");
    const capture=video.captureStream||video.mozCaptureStream;
    if(!capture)throw new Error("This browser cannot extract video audio locally. Try an updated Chrome browser.");
    const type=mime(),time=video.currentTime,rate=video.playbackRate,paused=video.paused,muted=video.muted,volume=video.volume;
    let stream,capturedStream,recorder,chunks=[],progressHandler,endedHandler;
    try{
      video.pause();video.muted=false;video.volume=1;video.currentTime=0;
      if(video.readyState<2)await new Promise((resolve,reject)=>{video.addEventListener("loadeddata",resolve,{once:true});video.addEventListener("error",()=>reject(new Error("Could not prepare video audio.")),{once:true});});
      capturedStream=capture.call(video);const tracks=capturedStream.getAudioTracks();
      if(!tracks.length){capturedStream.getTracks().forEach(t=>t.stop());throw new Error("No audio track was found in this video.");}
      stream=new MediaStream(tracks);recorder=type?new MediaRecorder(stream,{mimeType:type}):new MediaRecorder(stream);
      const blob=await new Promise((resolve,reject)=>{
        recorder.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data);};
        recorder.onerror=()=>reject(new Error("Audio recording failed. Please try again."));
        recorder.onstop=()=>resolve(new Blob(chunks,{type:recorder.mimeType||"audio/webm"}));
        endedHandler=()=>{if(recorder.state!=="inactive")recorder.stop();};
        progressHandler=()=>onProgress(Math.min(100,Math.round(video.currentTime/video.duration*100)));
        video.addEventListener("ended",endedHandler,{once:true});video.addEventListener("timeupdate",progressHandler);
        recorder.start(1000);video.playbackRate=CAPTURE_RATE;
        video.play().catch(()=>reject(new Error("Video playback could not start. Tap play and retry.")));
      });
      if(!blob.size)throw new Error("No audio data was captured.");
      const Ctx=window.AudioContext||window.webkitAudioContext;if(!Ctx)throw new Error("Web Audio is not supported.");
      const ctx=new Ctx();try{const audio=mono16k(await ctx.decodeAudioData(await blob.arrayBuffer()));let sum=0,peak=0;for(let n=0;n<audio.length;n++){const v=Math.abs(audio[n]);sum+=v*v;if(v>peak)peak=v;}const rms=Math.sqrt(sum/Math.max(1,audio.length));opts.onDiagnostics?.({durationSeconds:audio.length/RATE,sampleCount:audio.length,sampleRate:RATE,rms:Number(rms.toFixed(6)),peak:Number(peak.toFixed(6)),capturedBytes:blob.size,mimeType:blob.type||recorder.mimeType||"unknown"});return audio;}finally{await ctx.close().catch(()=>{});}
    }finally{
      if(recorder&&recorder.state!=="inactive")try{recorder.stop();}catch{}
      capturedStream?.getTracks().forEach(t=>t.stop());stream?.getTracks().forEach(t=>t.stop());
      if(endedHandler)video.removeEventListener("ended",endedHandler);if(progressHandler)video.removeEventListener("timeupdate",progressHandler);
      video.pause();video.currentTime=Math.min(time,video.duration||0);video.playbackRate=rate;video.muted=muted;video.volume=volume;if(!paused)video.play().catch(()=>{});
    }
  }
  window.CWPAudioEngine={status:"ready",sampleRate:RATE,maxDurationSeconds:MAX_SECONDS,captureRate:CAPTURE_RATE,extractFromVideo};
})();