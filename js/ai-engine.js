/* CWP Auto Caption Studio — chunked browser-based Whisper speech-to-text */
(() => {
  const MODEL_ID="onnx-community/whisper-tiny",RATE=16000,CHUNK_SECONDS=12,OVERLAP_SECONDS=1.2;
  const LANG={Hindi:"hindi",English:"english",Bengali:"bengali",Hinglish:null,Bhojpuri:null};
  let task=null,pipe=null,device="wasm",state="not-loaded",cancelRequested=false;
  function emit(type,detail={}){state=type==="error"?"error":type==="loading"?"loading":type==="transcribing"?"transcribing":type==="ready"||type==="complete"?"ready":state;window.dispatchEvent(new CustomEvent("cwp-ai-status",{detail:{type,status:state,...detail}}));}
  function capabilities(){return{supported:typeof WebAssembly!=="undefined"&&typeof fetch==="function",webGPU:Boolean(navigator.gpu),model:MODEL_ID,sampleRate:RATE,maxVideoSeconds:300,chunkSeconds:CHUNK_SECONDS};}
  async function loadModel(opts={}){
    if(pipe)return pipe;if(task)return task;if(!capabilities().supported)throw Error("This browser does not support the AI runtime.");
    emit("loading",{message:"Preparing the AI model. First-time download may take a few minutes."});
    task=(async()=>{try{
      const {pipeline,env}=await import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1");
      env.allowLocalModels=false;env.useBrowserCache=true;
      // Keep WASM inference conservative on low-memory mobile devices.\n      if(env.backends?.onnx?.wasm){env.backends.onnx.wasm.numThreads=1;}
      const gpu=opts.preferGPU!==false&&Boolean(navigator.gpu);
      const onProgress=p=>emit("download-progress",{progress:p});
      const config={dtype:"q8",progress_callback:onProgress};if(gpu)config.device="webgpu";
      try{device=gpu?"webgpu":"wasm";pipe=await pipeline("automatic-speech-recognition",MODEL_ID,config);}
      catch(e){if(!gpu)throw e;console.warn("WebGPU failed; falling back to WASM.",e);device="wasm";pipe=await pipeline("automatic-speech-recognition",MODEL_ID,{dtype:"q8",progress_callback:onProgress});}
      emit("ready",{device,model:MODEL_ID});return pipe;
    }catch(e){task=null;emit("error",{message:e.message||"Could not load the speech model."});throw e;}})();return task;
  }
  function normalizeChunks(result,offset,duration){
    const raw=Array.isArray(result?.chunks)?result.chunks:[];
    if(!raw.length&&result?.text?.trim())return[{text:result.text.trim(),start:offset,end:offset+duration}];
    return raw.map((chunk,i)=>{const t=Array.isArray(chunk.timestamp)?chunk.timestamp:[null,null];const start=Number.isFinite(t[0])?t[0]:0;const end=Number.isFinite(t[1])?t[1]:start+1;return{text:chunk.text||"",start:offset+start,end:offset+Math.max(start+.15,end)};}).filter(x=>x.text.trim());
  }
  async function transcribeAudio(audio,opts={}){
    if(!(audio instanceof Float32Array)||!audio.length)throw new TypeError("Expected non-empty 16 kHz mono audio.");
    const model=await loadModel(opts),lang=Object.prototype.hasOwnProperty.call(LANG,opts.language)?LANG[opts.language]:(opts.language||null);
    const total=audio.length/RATE,step=CHUNK_SECONDS-OVERLAP_SECONDS,count=Math.ceil(Math.max(0,total-OVERLAP_SECONDS)/step);
    const energy=(()=>{let sum=0,peak=0;for(let n=0;n<audio.length;n++){const v=Math.abs(audio[n]);sum+=v*v;if(v>peak)peak=v;}return{rms:Number(Math.sqrt(sum/Math.max(1,audio.length)).toFixed(6)),peak:Number(peak.toFixed(6)),sampleCount:audio.length,durationSeconds:Number(total.toFixed(2)),languageRequested:opts.language||"Auto",languageSentToModel:lang||"auto",device,model:MODEL_ID};})();
    console.info("[CWP Transcription Diagnostics]",energy);emit("transcription-diagnostics",energy);
    if(energy.peak<0.0005||energy.rms<0.00005)throw Error("Extracted audio is almost silent. Check that the video has audible speech, then try again. Audio diagnostics: peak "+energy.peak+", RMS "+energy.rms+".");
    const all=[],rawOutputs=[];emit("transcribing",{duration:total,totalChunks:count,chunk:0});
    try{
      for(let i=0,offset=0;offset<total;i++,offset=i*step){
        if(cancelRequested)throw Error("Caption generation cancelled. Captions generated so far are saved.");
        const end=Math.min(total,offset+CHUNK_SECONDS),part=audio.subarray(Math.floor(offset*RATE),Math.floor(end*RATE));
        emit("chunk-start",{completed:i,total:count,chunkSeconds:end-offset,message:"Running speech recognition on audio chunk "+(i+1)+" of "+count+"…"});
        let slowNotice=setTimeout(()=>emit("chunk-slow",{completed:i,total:count}),35000);
        let result;
        try{
          result=await model(part,{sampling_rate:RATE,task:"transcribe",return_timestamps:true,num_beams:1,max_new_tokens:96,...(lang?{language:lang}:{})});
        }finally{clearTimeout(slowNotice);}
        if(cancelRequested)throw Error("Caption generation cancelled. Captions generated so far are saved.");
        const rawText=String(result?.text||"").trim();if(rawText)rawOutputs.push(rawText);
        const fresh=normalizeChunks(result,offset,end-offset);
        // Skip most overlap duplicates by retaining segments that begin in this chunk's new region.
        const cutoff=i===0?0:offset+OVERLAP_SECONDS;
        const accepted=fresh.filter(x=>x.start<cutoff?false:true);
        all.push(...accepted);
        opts.onChunk?.(accepted,{completed:i+1,total:count});
        emit("chunk-progress",{completed:i+1,total:count,percent:Math.round((i+1)/count*100)});
        if(end>=total)break;
      }
      const result={text:all.map(x=>x.text).join(" ").trim(),chunks:all};
      if(opts.language==="Hindi"&&!/[\u0900-\u097F]/.test(result.text)){const sample=rawOutputs.join(" ").slice(0,180)||"(empty model text)";const report="Audio: "+total.toFixed(1)+" sec; RMS "+energy.rms+"; peak "+energy.peak+". Model: "+MODEL_ID+" ("+device+"). Raw output: "+sample;console.warn("[CWP Hindi validation failed]",report);throw Error("Hindi was selected, but the model did not return Devanagari Hindi text. No captions were saved. "+report+" This helps identify whether the audio or model language recognition is failing.");}
      emit("complete",{result});return result;
    }catch(e){if(!String(e.message).includes("cancelled"))emit("error",{message:e.message||"Transcription failed."});throw e;}
    finally{audio.fill(0);}
  }
  async function transcribeVideo(video,opts={}){
    if(!window.CWPAudioEngine)throw Error("Audio extraction engine is not ready.");
    emit("audio-start",{message:"Capturing audio at normal 1× playback speed…"});
    const audio=await window.CWPAudioEngine.extractFromVideo(video,p=>emit("audio-progress",{percent:p}),{onDiagnostics:stats=>{emit("audio-diagnostics",stats);console.info("[CWP Audio Diagnostics]",stats);}});
    return transcribeAudio(audio,opts);
  }
  function cancel(){cancelRequested=true;emit("cancel-requested",{message:"Stopping after the current audio chunk…"});}
  function reset(){pipe=null;task=null;cancelRequested=false;state="not-loaded";emit("reset");}
  const generateButton=document.querySelector("#generateCaptionsBtn"),cancelButton=document.querySelector("#cancelCaptionsBtn");
  const progressBox=document.querySelector("#aiProgress"),progressFill=document.querySelector("#aiProgressFill"),progressText=document.querySelector("#aiProgressText"),progressLabel=document.querySelector("#aiProgressLabel"),progressPercent=document.querySelector("#aiProgressPercent"),statusBox=document.querySelector("#aiCaptionStatus"),modelStep=document.querySelector("#modelStep"),audioStep=document.querySelector("#audioStep"),transcribeStep=document.querySelector("#transcribeStep");
  function showStatus(message,isError=false){statusBox.textContent=message;statusBox.hidden=false;statusBox.classList.toggle("is-error",isError);}
  function progress(percent,label,detail,{indeterminate=false}={}){progressBox.hidden=false;progressLabel.textContent=label;progressText.textContent=detail||"";progressFill.classList.toggle("is-indeterminate",indeterminate);if(Number.isFinite(percent)){const v=Math.max(0,Math.min(100,percent));progressFill.style.width=v+"%";progressPercent.textContent=Math.round(v)+"%";}else{progressFill.style.width=indeterminate?"38%":"0%";progressPercent.textContent=indeterminate?"Working":"—";}}
  function markSteps(active){const order=["model","audio","transcribe","done"],index=order.indexOf(active);[[modelStep,0],[audioStep,1],[transcribeStep,2]].forEach(([el,i])=>{if(!el)return;el.classList.toggle("is-active",i===index);el.classList.toggle("is-done",i<index||active==="done");});}
  window.addEventListener("cwp-ai-status",event=>{
    const d=event.detail||{};
    if(d.type==="loading"){markSteps("model");progress(null,"Loading AI model","First-time model download can take a few minutes.",{indeterminate:true});}
    if(d.type==="download-progress"){const p=d.progress||{};if((p.status==="progress_total"||p.status==="progress")&&Number.isFinite(p.progress))progress(p.progress,"Downloading AI model",p.file||"Downloading model files…");else if(p.status==="initiate"||p.status==="download"||p.status==="done")progress(null,"Preparing AI model",p.file||"Loading model files…",{indeterminate:true});}
    if(d.type==="ready"&&d.device){markSteps("audio");progress(100,"AI model ready","Model loaded. Extracting video audio…");}
    if(d.type==="audio-start"){markSteps("audio");progress(0,"Extracting audio","Capturing audio at normal 1× playback speed.");}
    if(d.type==="audio-progress")progress(d.percent,"Extracting audio","Captured "+Math.round(d.percent)+"% of the video at normal 1× speed.");
    if(d.type==="audio-diagnostics"){showStatus("Audio check passed: "+d.durationSeconds+" sec, "+d.sampleCount+" samples at "+d.sampleRate+" Hz, RMS "+d.rms+", peak "+d.peak+".");}
    if(d.type==="transcription-diagnostics"){console.info("[CWP Model Input]",d);if(d.languageRequested==="Hindi")showStatus("Audio received. Hindi selected; sending Hindi language instruction to the AI model. Extracted audio RMS: "+d.rms+", peak: "+d.peak+".");}
    if(d.type==="transcribing"){markSteps("transcribe");progress(null,"Starting speech recognition","Preparing the first short audio chunk…",{indeterminate:true});}
    if(d.type==="chunk-start"){markSteps("transcribe");progress(null,"Generating captions","Processing chunk "+(d.completed+1)+" of "+d.total+" ("+Math.round(d.chunkSeconds)+" sec of audio). This can take a little while on mobile.",{indeterminate:true});}
    if(d.type==="chunk-slow"){markSteps("transcribe");progress(null,"Still processing audio","The phone is taking longer on chunk "+(d.completed+1)+". Keep this tab open; no new result has arrived yet.",{indeterminate:true});}
    if(d.type==="chunk-progress"){markSteps("transcribe");progress(d.percent,"Generating captions","Completed audio chunk "+d.completed+" of "+d.total+".");}
    if(d.type==="cancel-requested")showStatus("Cancel requested. Waiting for the current chunk to finish…");
    if(d.type==="complete"){markSteps("done");progress(100,"Captions ready","Speech recognition finished.");}
    if(d.type==="error"){progress(null,"Could not finish","Check the message below and try again.");showStatus(d.message||"Something went wrong.",true);}
  });
  generateButton?.addEventListener("click",async()=>{
    const video=document.querySelector("#projectVideo"),language=document.querySelector("#captionLanguage").value;
    generateButton.disabled=true;cancelRequested=false;if(cancelButton)cancelButton.hidden=false;progressBox.hidden=false;progress(0,"Preparing video","Checking video and audio…");markSteps("audio");statusBox.hidden=true;
    try{
      if(!video||video.hidden||!video.src)throw Error("Open a project video first.");
      if(!window.CWPCaptionEditor)throw Error("Caption editor is not ready. Refresh the page and try again.");
      showStatus("Your video and audio are processed locally in this browser.");
      let firstChunk=true;
      const result=await transcribeVideo(video,{language:language||undefined,onChunk:(items)=>{
        if(firstChunk){window.CWPCaptionEditor.setSegments(items,window.CWPStudio.state.currentProjectId);firstChunk=false;}
        else window.CWPCaptionEditor.appendSegments(items,window.CWPStudio.state.currentProjectId);
      }});
      const segments=Array.isArray(result?.chunks)?result.chunks:[];
      if(!segments.length)throw Error("No speech was recognized. Try selecting the spoken language or use a clearer video.");
      showStatus("Success! "+segments.length+" caption segments generated. Edit them below or download SRT.");
    }catch(error){console.error("Caption generation failed:",error);const cancelled=String(error?.message||"").toLowerCase().includes("cancelled");showStatus(error?.message||"Caption generation failed. Please try again.",!cancelled);progress(null,cancelled?"Generation cancelled":"Generation stopped","Any completed caption chunks remain saved.");}
    finally{generateButton.disabled=false;if(cancelButton)cancelButton.hidden=true;}
  });
  cancelButton?.addEventListener("click",cancel);
  window.CWPAIEngine={status:state,supportedLanguages:Object.keys(LANG),model:MODEL_ID,sampleRate:RATE,getCapabilities:capabilities,loadModel,transcribeAudio,transcribeVideo,cancel,reset,getState:()=>({status:state,device,modelLoaded:Boolean(pipe)})};
})();