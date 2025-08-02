// Whisper WASM Worker
let whisperModule = null;
let isInitialized = false;

// Mock Whisper implementation (replace with actual whisper.cpp WASM)
class WhisperWASM {
  constructor() {
    this.isReady = false;
    this.modelLoaded = false;
  }
  
  async initialize() {
    console.log('Initializing Whisper WASM...');
    // Simulate loading time
    await new Promise(resolve => setTimeout(resolve, 1000));
    this.isReady = true;
    console.log('Whisper WASM initialized');
  }
  
  async loadModel(modelPath) {
    console.log('Loading Whisper model:', modelPath);
    // Simulate model loading
    await new Promise(resolve => setTimeout(resolve, 2000));
    this.modelLoaded = true;
    console.log('Whisper model loaded');
  }
  
  async transcribe(audioData) {
    if (!this.isReady || !this.modelLoaded) {
      throw new Error('Whisper not ready');
    }
    
    console.log('Transcribing audio data:', audioData.length, 'samples');
    
    // Simulate transcription time
    await new Promise(resolve => setTimeout(resolve, 200 + Math.random() * 300));
    
    // Mock transcription results
    const mockResults = [
      "Hello, how can I help you today?",
      "What's the weather like?",
      "Can you tell me a joke?",
      "How do I cook pasta?",
      "What time is it?",
      "Tell me about artificial intelligence",
      "How do I learn programming?",
      "What's the meaning of life?"
    ];
    
    return {
      text: mockResults[Math.floor(Math.random() * mockResults.length)],
      confidence: 0.85 + Math.random() * 0.15
    };
  }
}

// Initialize Whisper on worker startup
async function initWhisper() {
  try {
    whisperModule = new WhisperWASM();
    await whisperModule.initialize();
    await whisperModule.loadModel('/models/whisper-base.bin');
    isInitialized = true;
    
    self.postMessage({
      type: 'whisper-ready',
      success: true
    });
  } catch (error) {
    console.error('Failed to initialize Whisper:', error);
    self.postMessage({
      type: 'whisper-ready',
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
          await initWhisper();
        }
        break;
        
      case 'transcribe':
        if (!isInitialized) {
          throw new Error('Whisper not initialized');
        }
        
        const startTime = performance.now();
        const result = await whisperModule.transcribe(data.audioData);
        const endTime = performance.now();
        
        self.postMessage({
          type: 'transcription-result',
          id,
          result: {
            ...result,
            processingTime: endTime - startTime
          }
        });
        break;
        
      case 'stream-audio':
        // Handle streaming audio for live transcription
        if (isInitialized && data.audioChunk) {
          // Process audio chunk for live transcription
          const partialResult = await whisperModule.transcribe(data.audioChunk);
          self.postMessage({
            type: 'partial-transcription',
            id,
            result: {
              ...partialResult,
              isPartial: true
            }
          });
        }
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
initWhisper();