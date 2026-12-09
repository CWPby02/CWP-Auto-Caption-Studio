/* CWP Auto Caption Studio — browser-based Whisper speech-to-text */
(() => {
  const MODEL_ID="onnx-community/whisper-tiny",RATE=16000;
  const LANG={Hindi:"hindi",English:"english",Bengali:"bengali",Hinglish:null,Bhojpuri:null};
  let task=null,pipe=null,device="wasm",state="not-loaded";
  function emit(type,detail={}){state=type==="error"?"error":type==="loading"?"loading":type==="transcribing"?"transcribing":type==="ready"||type==="complete"?"ready":state;window.dispatchEvent(new CustomEvent("cwp-ai-status",{detail:{type,status:state,...detail}}));}
  function capabilities(){return{supported:typeof WebAssembly!=="undefined"&&typeof fetch==="function",webGPU:Boolean(navigator.gpu),model:MODEL_ID,sampleRate:RATE,maxVideoSeconds:300};}
  async function loadModel(opts={}){
    if(pipe)return pipe;if(task)return task;if(!capabilities().supported)throw Error("This browser does not support the AI runtime.");
    emit("loading",{message:"Loading Whisper Tiny. The first download needs internet and may take several minutes."});
    task=(async()=>{try{
      const {pipeline,env}=await import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1");
      env.allowLocalModels=false;env.useBrowserCache=true;
      const gpu=opts.preferGPU!==false&&Boolean(navigator.gpu);
      const config={dtype:"q8",progress_callback:p=>emit("download-progress",{progress:p})};if(gpu)config.device="webgpu";
      try{device=gpu?"webgpu":"wasm";pipe=await pipeline("automatic-speech-recognition",MODEL_ID,config);}
      catch(e){if(!gpu)throw e;console.warn("WebGPU failed; falling back to WASM.",e);device="wasm";pipe=await pipeline("automatic-speech-recognition",MODEL_ID,{dtype:"q8",progress_callback:p=>emit("download-progress",{progress:p})});}
      emit("ready",{device,model:MODEL_ID});return pipe;
    }catch(e){task=null;emit("error",{message:e.message||"Could not load the speech model."});throw e;}})();return task;
  }
  async function transcribeAudio(audio,opts={}){
    if(!(audio instanceof Float32Array)||!audio.length)throw new TypeError("Expected non-empty 16 kHz mono audio.");
    const model=await loadModel(opts);emit("transcribing",{duration:audio.length/RATE});
    try{const lang=Object.prototype.hasOwnProperty.call(LANG,opts.language)?LANG[opts.language]:(opts.language||null);const result=await model(audio,{sampling_rate:RATE,chunk_length_s:20,stride_length_s:3,return_timestamps:true,...(lang?{language:lang}:{})});emit("complete",{result});return result;}
    catch(e){emit("error",{message:e.message||"Transcription failed."});throw e;}
  }
  async function transcribeVideo(video,opts={}){
    if(!window.CWPAudioEngine)throw Error("Audio extraction engine is not ready.");
    const audio=await window.CWPAudioEngine.extractFromVideo(video,p=>emit("audio-progress",{percent:p}));
    try{return await transcribeAudio(audio,opts);}finally{audio.fill(0);}
  }
  function reset(){pipe=null;task=null;state="not-loaded";emit("reset");}

  const generateButton=document.querySelector("#generateCaptionsBtn");
  const progressBox=document.querySelector("#aiProgress");
  const progressFill=document.querySelector("#aiProgressFill");
  const progressText=document.querySelector("#aiProgressText");
  const statusBox=document.querySelector("#aiCaptionStatus");
  function showStatus(message,isError=false){statusBox.textContent=message;statusBox.hidden=false;statusBox.style.borderColor=isError?"#c65b5b":"";}
  window.addEventListener("cwp-ai-status",event=>{
    const d=event.detail||{};
    if(d.type==="loading"){progressBox.hidden=false;progressText.textContent=d.message||"Loading AI model…";}
    if(d.type==="download-progress"&&d.progress){const p=Number(d.progress.progress??d.progress);if(Number.isFinite(p)){progressFill.style.width=Math.max(0,Math.min(100,p))+"%";progressText.textContent="Downloading AI model… "+Math.round(p)+"%";}}
    if(d.type==="audio-progress"){progressBox.hidden=false;progressFill.style.width=(d.percent||0)+"%";progressText.textContent="Extracting audio… "+(d.percent||0)+"%";}
    if(d.type==="transcribing"){progressFill.style.width="100%";progressText.textContent="AI is recognizing speech. Please keep this tab open…";}
    if(d.type==="error")showStatus(d.message||"Something went wrong.",true);
  });
  generateButton?.addEventListener("click",async()=>{
    const video=document.querySelector("#projectVideo");
    const language=document.querySelector("#captionLanguage").value;
    generateButton.disabled=true;progressBox.hidden=false;progressFill.style.width="0%";statusBox.hidden=true;
    try{
      if(!video||video.hidden||!video.src)throw Error("Open a project video first.");
      if(!window.CWPCaptionEditor)throw Error("Caption editor is not ready. Refresh the page and try again.");
      showStatus("Preparing your video. Audio is processed locally in this browser.");
      const result=await transcribeVideo(video,{language:language||undefined});
      const raw=Array.isArray(result?.chunks)?result.chunks:[];
      let previous=0;
      const segments=raw.map(chunk=>{
        const times=Array.isArray(chunk.timestamp)?chunk.timestamp:[null,null];
        const start=Number.isFinite(times[0])?times[0]:previous;
        const end=Number.isFinite(times[1])?times[1]:Math.max(start+1,previous+1);
        previous=end;
        return{text:chunk.text||"",start,end};
      }).filter(x=>x.text.trim());
      if(!segments.length&&result?.text?.trim())segments.push({text:result.text.trim(),start:0,end:Number.isFinite(video.duration)?video.duration:5});
      if(!segments.length)throw Error("No speech was recognized. Try selecting the spoken language or use a clearer video.");
      window.CWPCaptionEditor.setSegments(segments,window.CWPStudio.state.currentProjectId);
      progressText.textContent="Captions generated.";
      showStatus("Success! "+segments.length+" caption segments generated. You can edit the text and timing below, then download the SRT file.");
    }catch(error){
      console.error("Caption generation failed:",error);
      showStatus(error?.message||"Caption generation failed. Please try again.",true);
      progressText.textContent="Could not complete.";
    }finally{generateButton.disabled=false;}
  });

  window.CWPAIEngine={status:state,supportedLanguages:Object.keys(LANG),model:MODEL_ID,sampleRate:RATE,getCapabilities:capabilities,loadModel,transcribeAudio,transcribeVideo,reset,getState:()=>({status:state,device,modelLoaded:Boolean(pipe)})};
})();