/* CWP Auto Caption Studio — Phase 3 AI caption engine foundation
 * Runs Whisper in the browser. Model files are downloaded on first use and cached by the browser.
 * No paid API key or app server is required. A compatible browser and sufficient device memory are required.
 */
(() => {
  const MODEL_ID = "onnx-community/whisper-tiny";
  const SAMPLE_RATE = 16000;
  const CHUNK_LENGTH_SECONDS = 20;
  const LANGUAGE_CODES = {
    Hindi: "hindi",
    English: "english",
    Bengali: "bengali",
    Hinglish: null,
    Bhojpuri: null
  };

  let pipelinePromise = null;
  let transcriber = null;
  let activeDevice = "wasm";
  let currentStatus = "not-loaded";

  function emit(type, detail = {}) {
    window.dispatchEvent(new CustomEvent("cwp-ai-status", { detail: { type, status: currentStatus, ...detail } }));
  }

  function getCapabilities() {
    return {
      supported: typeof WebAssembly !== "undefined" && typeof fetch === "function",
      webGPU: Boolean(navigator.gpu),
      webAssembly: typeof WebAssembly !== "undefined",
      model: MODEL_ID,
      sampleRate: SAMPLE_RATE,
      note: "The model is downloaded on first use. Performance depends on browser, network, and available device memory."
    };
  }

  async function loadModel(options = {}) {
    if (transcriber) return transcriber;
    if (pipelinePromise) return pipelinePromise;
    if (!getCapabilities().supported) throw new Error("This browser does not support the required AI runtime.");

    currentStatus = "loading";
    emit("loading", { message: "Loading the speech model. The first download may take time." });

    pipelinePromise = (async () => {
      try {
        const moduleUrl = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1";
        const { pipeline, env } = await import(moduleUrl);
        env.allowLocalModels = false;
        env.useBrowserCache = true;

        // WebGPU can be faster, but is optional and may be unstable on some mobile devices.
        const preferGPU = options.preferGPU !== false && Boolean(navigator.gpu);
        const config = preferGPU
          ? { device: "webgpu", dtype: "q8" }
          : { dtype: "q8" };

        try {
          activeDevice = preferGPU ? "webgpu" : "wasm";
          transcriber = await pipeline("automatic-speech-recognition", MODEL_ID, {
            ...config,
            progress_callback: progress => emit("download-progress", { progress })
          });
        } catch (gpuError) {
          if (!preferGPU) throw gpuError;
          console.warn("WebGPU model initialization failed; trying WASM.", gpuError);
          activeDevice = "wasm";
          transcriber = await pipeline("automatic-speech-recognition", MODEL_ID, {
            dtype: "q8",
            progress_callback: progress => emit("download-progress", { progress })
          });
        }

        currentStatus = "ready";
        emit("ready", { device: activeDevice, model: MODEL_ID });
        return transcriber;
      } catch (error) {
        currentStatus = "error";
        pipelinePromise = null;
        emit("error", { message: error?.message || "Could not load the speech model." });
        throw error;
      }
    })();

    return pipelinePromise;
  }

  async function transcribeAudio(audio, options = {}) {
    if (!(audio instanceof Float32Array) || audio.length === 0) {
      throw new TypeError("Audio must be a non-empty Float32Array sampled at 16 kHz.");
    }
    const model = await loadModel(options);
    currentStatus = "transcribing";
    emit("transcribing", { duration: audio.length / SAMPLE_RATE });

    try {
      const language = LANGUAGE_CODES[options.language] ?? options.language ?? null;
      const result = await model(audio, {
        sampling_rate: SAMPLE_RATE,
        chunk_length_s: CHUNK_LENGTH_SECONDS,
        stride_length_s: 3,
        return_timestamps: true,
        ...(language ? { language } : {})
      });
      currentStatus = "ready";
      emit("complete", { result });
      return result;
    } catch (error) {
      currentStatus = "error";
      emit("error", { message: error?.message || "Transcription failed." });
      throw error;
    }
  }

  function reset() {
    // Transformers.js does not expose a universally supported pipeline disposal API.
    // Clear our references; the browser may reclaim memory when no longer in use.
    transcriber = null;
    pipelinePromise = null;
    currentStatus = "not-loaded";
    emit("reset");
  }

  window.CWPAIEngine = {
    status: currentStatus,
    supportedLanguages: Object.keys(LANGUAGE_CODES),
    model: MODEL_ID,
    sampleRate: SAMPLE_RATE,
    getCapabilities,
    loadModel,
    transcribeAudio,
    reset,
    getState: () => ({ status: currentStatus, device: activeDevice, modelLoaded: Boolean(transcriber) })
  };
})();