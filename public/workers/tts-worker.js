// TTS Worker using Web Speech API fallback and ONNX model simulation
let ttsModel = null;
let isInitialized = false;

// Mock TTS Engine (replace with actual ONNX.js implementation)
class TTSEngine {
  constructor() {
    this.isReady = false;
    this.modelLoaded = false;
    this.sampleRate = 22050;
  }
  
  async initialize() {
    console.log('Initializing TTS Engine...');
    await new Promise(resolve => setTimeout(resolve, 800));
    this.isReady = true;
    console.log('TTS Engine initialized');
  }
  
  async loadModel(modelPath) {
    console.log('Loading TTS model:', modelPath);
    await new Promise(resolve => setTimeout(resolve, 1500));
    this.modelLoaded = true;
    console.log('TTS model loaded');
  }
  
  async synthesize(text, options = {}) {
    if (!this.isReady || !this.modelLoaded) {
      throw new Error('TTS Engine not ready');
    }
    
    console.log('Synthesizing text:', text);
    
    const {
      voice = 'default',
      speed = 1.0,
      pitch = 1.0
    } = options;
    
    // Simulate synthesis time based on text length
    const synthesisTime = Math.max(200, text.length * 10);
    await new Promise(resolve => setTimeout(resolve, synthesisTime));
    
    // Generate mock audio data
    const duration = Math.max(1, text.length * 0.08); // ~80ms per character
    const sampleCount = Math.floor(duration * this.sampleRate);
    const audioData = new Float32Array(sampleCount);
    
    // Generate simple sine wave pattern (mock speech)
    for (let i = 0; i < sampleCount; i++) {
      const t = i / this.sampleRate;
      // Mix multiple frequencies to simulate speech
      audioData[i] = 
        0.3 * Math.sin(2 * Math.PI * 200 * t) * Math.exp(-t * 2) +
        0.2 * Math.sin(2 * Math.PI * 400 * t) * Math.exp(-t * 1.5) +
        0.1 * Math.sin(2 * Math.PI * 800 * t) * Math.exp(-t * 3) +
        0.05 * (Math.random() - 0.5); // Add some noise
    }
    
    return {
      audioData,
      sampleRate: this.sampleRate,
      duration,
      format: 'float32'
    };
  }
}

async function initTTS() {
  try {
    ttsModel = new TTSEngine();
    await ttsModel.initialize();
    await ttsModel.loadModel('/models/tts-model.onnx');
    isInitialized = true;
    
    self.postMessage({
      type: 'tts-ready',
      success: true
    });
  } catch (error) {
    console.error('Failed to initialize TTS:', error);
    self.postMessage({
      type: 'tts-ready',
      success: false,
      error: error.message
    });
  }
}

self.addEventListener('message', async (event) => {
  const { type, data, id } = event.data;
  
  try {
    switch (type) {
      case 'init':
        if (!isInitialized) {
          await initTTS();
        }
        break;
        
      case 'synthesize':
        if (!isInitialized) {
          throw new Error('TTS not initialized');
        }
        
        const startTime = performance.now();
        const result = await ttsModel.synthesize(data.text, data.options);
        const endTime = performance.now();
        
        // Convert to AudioBuffer format
        const audioBuffer = {
          ...result,
          processingTime: endTime - startTime
        };
        
        self.postMessage({
          type: 'synthesis-result',
          id,
          result: audioBuffer
        }, [result.audioData.buffer]); // Transfer ownership
        break;
    }
  } catch (error) {
    self.postMessage({
      type: 'error',
      id,
      error: error.message
    });
  }
});

// Auto-initialize
initTTS();