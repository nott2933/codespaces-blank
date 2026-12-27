const MODEL_ID = "Qwen2.5-1.5B-Instruct-q4f16_1-MLC";

let engine = null;
let loadingPromise = null;

export async function checkWebGpu() {
  if (!("gpu" in navigator)) {
    return {
      compatible: false,
      message: "WebGPU is unavailable in this browser. Open GELD in a recent Chrome, Edge, or Safari version with WebGPU enabled.",
    };
  }

  try {
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) {
      return {
        compatible: false,
        message: "No compatible WebGPU adapter was found. Enable hardware acceleration or try a WebGPU-capable browser and device.",
      };
    }

    await adapter.requestDevice();
    return { compatible: true, message: "WebGPU is available. The local model can run on this device." };
  } catch (error) {
    return {
      compatible: false,
      message: `WebGPU could not be initialized: ${error.message}`,
    };
  }
}

export function isModelReady() {
  return engine !== null;
}

export async function loadLocalModel(onProgress) {
  if (engine) return engine;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    try {
      const webllm = await import("@mlc-ai/web-llm");
      let cached = false;
      try {
        cached = await webllm.hasModelInCache(MODEL_ID);
      } catch {
        cached = false;
      }

      engine = await webllm.CreateMLCEngine(MODEL_ID, {
        initProgressCallback: (report) => {
          onProgress({
            progress: report.progress,
            text: report.text,
            cached,
          });
        },
      });
      return engine;
    } finally {
      loadingPromise = null;
    }
  })();

  return loadingPromise;
}

export async function streamChat(messages, onToken) {
  if (!engine) {
    throw new Error("The local model is not loaded yet.");
  }

  const completion = await engine.chat.completions.create({
    messages,
    temperature: 0.7,
    top_p: 0.9,
    max_tokens: 1024,
    stream: true,
  });

  let fullText = "";
  for await (const chunk of completion) {
    const token = chunk.choices?.[0]?.delta?.content ?? "";
    if (token) {
      fullText += token;
      onToken(token, fullText);
    }
  }
  return fullText;
}

export { MODEL_ID };
