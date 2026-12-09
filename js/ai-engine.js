/* CWP Auto Caption Studio — browser-based Whisper speech-to-text */
(() => {
  const MODEL_ID="onnx-community/whisper-tiny",RATE=16000;
  const LANG={Hindi:"hindi",English:"english",Bengali:"bengali",Hinglish:null,Bhojpuri:null};
  let task=null,pipe=null,device="wasm",state="not-loaded";
  function emit(type,detail={}){state=type==="error"?"error":type==="loading"?"loading":type==="transcribing"?"transcribing":type==="ready"||type==="complete"?"ready":state;window.dispatchEvent(new CustomEvent("cwp-ai-status",{detail:{type,status:state,...detail}}));}
  function capabilities(){return{supported:typeof WebAssembly!=="undefined"&&typeof fetch==="function",webGPU:Boolean(navigator.gpu),model:MODEL_ID,sampleRate:RATE,maxVideoSeconds:300};}
  async function loadModel(opts={}){
    if(pipe)return pipe;if(task)return task;if(!capabilities().supported)throw Error("This browser does not support the AI runtime.");
    emit("loading",{message:"Preparing the AI model. First-time download may take a few minutes."});
    task=(async()=>{try{
      const {pipeline,env}=await import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1");
      env.allowLocalModels=false;env.useBrowserCache=true;
      const gpu=opts.preferGPU!==false&&Boolean(navigator.gpu);
      const onProgress=p=>emit("download-progress",{progress:p});
      const config={dtype:"q8",progress_callback:onProgress};if(gpu)config.device="webgpu";
      try{device=gpu?"webgpu":"wasm";pipe=await pipeline("automatic-speech-recognition",MODEL_ID,config);}
      catch(e){if(!gpu)throw e;console.warn("WebGPU failed; falling back to WASM.",e);device="wasm";pipe=await pipeline("automatic-speech-recognition",MODEL_ID,{dtype:"q8",progress_callback:onProgress});}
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
    emit("audio-start",{message:"Extracting audio from your video…"});
    const audio=await window.CWPAudioEngine.extractFromVideo(video,p=>emit("audio-progress",{percent:p}));
    try{return await transcribeAudio(audio,opts);}finally{audio.fill(0);}
  }
  function reset(){pipe=null;task=null;state="not-loaded";emit("reset");}

  const generateButton=document.querySelector("#generateCaptionsBtn");
  const progressBox=document.querySelector("#aiProgress");
  const progressFill=document.querySelector("#aiProgressFill");
  const progressText=document.querySelector("#aiProgressText");
  const progressLabel=document.querySelector("#aiProgressLabel");
  const progressPercent=document.querySelector("#aiProgressPercent");
  const statusBox=document.querySelector("#aiCaptionStatus");
  const modelStep=document.querySelector("#modelStep"),audioStep=document.querySelector("#audioStep"),transcribeStep=document.querySelector("#transcribeStep");
  function showStatus(message,isError=false){statusBox.textContent=message;statusBox.hidden=false;statusBox.classList.toggle("is-error",isError);}
  function progress(percent,label,detail,{indeterminate=false}={}){
    progressBox.hidden=false;progressLabel.textContent=label;progressText.textContent=detail||"";
    progressFill.classList.toggle("is-indeterminate",indeterminate);
    if(Number.isFinite(percent)){const value=Math.max(0,Math.min(100,percent));progressFill.style.width=value+"%";progressPercent.textContent=Math.round(value)+"%";}
    else{progressFill.style.width=indeterminate?"38%":"0%";progressPercent.textContent=indeterminate?"Working":"—";}
  }
  function markSteps(active){
    const order=["model","audio","transcribe","done"],index=order.indexOf(active);
    [[modelStep,0],[audioStep,1],[transcribeStep,2]].forEach(([el,i])=>{if(!el)return;el.classList.toggle("is-active",i===index);el.classList.toggle("is-done",i<index||active==="done");});
  }
  window.addEventListener("cwp-ai-status",event=>{
    const d=event.detail||{};
    if(d.type==="loading"){markSteps("model");progress(null,"Loading AI model","Connecting to the model files. This is usually needed only on first use.",{indeterminate:true});}
    if(d.type==="download-progress"){
      const p=d.progress||{};
      if(p.status==="progress_total"&&Number.isFinite(p.progress)){progress(p.progress,"Downloading AI model",p.file||"Downloading model files…");}
      else if(p.status==="progress"&&Number.isFinite(p.progress)){progress(p.progress,"Downloading AI model",p.file||"Downloading a model file…");}
      else if(p.status==="initiate"||p.status==="download"){progress(null,"Downloading AI model",p.file||"Preparing a model file…",{indeterminate:true});}
      else if(p.status==="done"){progress(null,"Loading AI model",p.file||"A model file is ready…",{indeterminate:true});}
    }
    if(d.type==="ready"){markSteps("audio");progress(100,"AI model ready","Model loaded successfully. Preparing speech recognition…");}
    if(d.type==="audio-start"){markSteps("audio");progress(0,"Extracting audio","The video is playing once to capture its audio locally.");}
    if(d.type==="audio-progress"){const p=Number(d.percent)||0;progress(p,"Extracting audio","Capturing video audio… "+Math.round(p)+"%");}
    if(d.type==="transcribing"){markSteps("transcribe");progress(null,"Generating captions","Speech recognition is running. On some phones this step can take a while.",{indeterminate:true});}
    if(d.type==="complete"){markSteps("done");progress(100,"Captions ready","Speech recognition finished.");}
    if(d.type==="error"){progress(null,"Could not finish","Check the message below and try again.",{indeterminate:false});showStatus(d.message||"Something went wrong.",true);}
  });
  generateButton?.addEventListener("click",async()=>{
    const video=document.querySelector("#projectVideo");
    const language=document.querySelector("#captionLanguage").value;
    generateButton.disabled=true;progressBox.hidden=false;progress(0,"Preparing video","Checking video and audio…");markSteps("audio");statusBox.hidden=true;
    try{
      if(!video||video.hidden||!video.src)throw Error("Open a project video first.");
      if(!window.CWPCaptionEditor)throw Error("Caption editor is not ready. Refresh the page and try again.");
      showStatus("Your video and audio are processed locally in this browser.");
      const result=await transcribeVideo(video,{language:language||undefined});
      const raw=Array.isArray(result?.chunks)?result.chunks:[];
      let previous=0;
      const segments=raw.map(chunk=>{const times=Array.isArray(chunk.timestamp)?chunk.timestamp:[null,null];const start=Number.isFinite(times[0])?times[0]:previous;const end=Number.isFinite(times[1])?times[1]:Math.max(start+1,previous+1);previous=end;return{text:chunk.text||"",start,end};}).filter(x=>x.text.trim());
      if(!segments.length&&result?.text?.trim())segments.push({text:result.text.trim(),start:0,end:Number.isFinite(video.duration)?video.duration:5});
      if(!segments.length)throw Error("No speech was recognized. Try selecting the spoken language or use a clearer video.");
      window.CWPCaptionEditor.setSegments(segments,window.CWPStudio.state.currentProjectId);
      markSteps("done");progress(100,"Captions ready","Generated "+segments.length+" caption segments.");
      showStatus("Success! "+segments.length+" caption segments generated. Edit the text and timing below, then download the SRT file.");
    }catch(error){
      console.error("Caption generation failed:",error);showStatus(error?.message||"Caption generation failed. Please try again.",true);
      progress(null,"Generation stopped","Review the message above and try again.");
    }finally{generateButton.disabled=false;}
  });
  window.CWPAIEngine={status:state,supportedLanguages:Object.keys(LANG),model:MODEL_ID,sampleRate:RATE,getCapabilities:capabilities,loadModel,transcribeAudio,transcribeVideo,reset,getState:()=>({status:state,device,modelLoaded:Boolean(pipe)})};
})();