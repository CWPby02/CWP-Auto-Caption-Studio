/* CWP Auto Caption Studio — browser-based Whisper speech-to-text */
(() => {
  const MODEL_ID="onnx-community/whisper-tiny",RATE=16000;
  const LANG={Hindi:"hindi",English:"english",Bengali:"bengali",Hinglish:null,Bhojpuri:null};
  let task=null,pipe=null,device="wasm",state="not-loaded";
  function emit(type,detail={}){state=type==="error"?"error":type==="loading"?"loading":type==="transcribing"?"transcribing":type==="ready"||type==="complete"?"ready":state;window.dispatchEvent(new CustomEvent("cwp-ai-status",{detail:{type,status:state,...detail}}));}
  function capabilities(){return{supported:typeof WebAssembly!=="undefined"&&typeof fetch==="function",webGPU:Boolean(navigator.gpu),model:MODEL_ID,sampleRate:RATE,maxVideoSeconds:600};}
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
    try{const lang=LANG[opts.language]??opts.language??null;const result=await model(audio,{sampling_rate:RATE,chunk_length_s:20,stride_length_s:3,return_timestamps:true,...(lang?{language:lang}:{})});emit("complete",{result});return result;}
    catch(e){emit("error",{message:e.message||"Transcription failed."});throw e;}
  }
  async function transcribeVideo(video,opts={}){
    if(!window.CWPAudioEngine)throw Error("Audio extraction engine is not ready.");
    const audio=await window.CWPAudioEngine.extractFromVideo(video,p=>emit("audio-progress",{percent:p}));
    try{return await transcribeAudio(audio,opts);}finally{audio.fill(0);}
  }
  function reset(){pipe=null;task=null;state="not-loaded";emit("reset");}
  window.CWPAIEngine={status:state,supportedLanguages:Object.keys(LANG),model:MODEL_ID,sampleRate:RATE,getCapabilities:capabilities,loadModel,transcribeAudio,transcribeVideo,reset,getState:()=>({status:state,device,modelLoaded:Boolean(pipe)})};
})();