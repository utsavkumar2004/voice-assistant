# 🎤 Offline Voice Assistant

A high-performance, offline-capable AI voice assistant built with Next.js that processes speech locally and integrates with OpenAI's API. Designed for sub-1.2 second response times with comprehensive performance monitoring.

## ✨ Features

### 🚀 **Core Functionality**
- **Local Speech-to-Text** using Whisper WASM in Web Workers
- **OpenAI Chat Integration** with conversation memory
- **Local Text-to-Speech** synthesis for offline audio playback
- **Voice Activity Detection** for automatic recording control
- **Real-time Performance Monitoring** with detailed metrics

### 🌐 **Offline-First Architecture**
- **Progressive Web App** with full offline support
- **Service Worker** caching for models and static assets
- **Web App Manifest** for native app-like experience
- Works completely offline after initial load (except AI API calls)

### ⚡ **Performance Optimized**
- **Target Response Time:** < 1.2 seconds
- **Web Workers** for non-blocking audio processing
- **Streaming Audio** processing for live transcription
- **Intelligent Caching** strategies for optimal loading

### 🎨 **Modern UI/UX**
- **Glassmorphism Design** with Tailwind CSS
- **Responsive Mobile-First** layout
- **Real-time Status Indicators** (Recording/Processing/Speaking)
- **Performance Dashboard** with color-coded metrics
- **Accessibility Features** and keyboard navigation

## 🏗️ Architecture

```
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│   Main Thread   │    │   Whisper Worker │    │   TTS Worker    │
│                 │    │                  │    │                 │
│ • UI Management │───▶│ • Audio Processing│    │ • Audio Synthesis│
│ • Audio I/O     │    │ • Whisper WASM   │    │ • TTS Models    │
│ • OpenAI API    │    │ • Live Transcripts│    │ • Audio Buffers │
│ • Orchestration │◀───│ • Voice Activity │◀───│ • Format Convert│
└─────────────────┘    └──────────────────┘    └─────────────────┘
         │                       │                       │
         ▼                       ▼                       ▼
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│ Service Worker  │    │   Audio Context  │    │  Performance    │
│                 │    │                  │    │    Monitor      │
│ • Asset Caching │    │ • Mic Input      │    │                 │
│ • Model Storage │    │ • Audio Playback │    │ • Latency Track │
│ • Offline Mode  │    │ • Audio Processing│    │ • Metrics Log   │
└─────────────────┘    └──────────────────┘    └─────────────────┘
```

## 🚀 Quick Start

### Prerequisites
- Node.js 18+ 
- OpenAI API Key
- Modern browser with Web Audio API support

### Installation

1. **Clone and setup:**
```bash
npx create-next-app@latest voice-assistant --typescript --tailwind --app
cd voice-assistant
npm install openai
```

2. **Copy the project files** into your directory structure:
```
voice-assistant/
├── public/
│   ├── manifest.json
│   ├── sw.js
│   ├── models/          # Add your model files here
│   └── workers/
├── src/
│   ├── app/
│   ├── components/
│   ├── lib/
│   └── types/
└── package.json
```

3. **Install dependencies:**
```bash
npm install
```

4. **Start development server:**
```bash
npm run dev
```

5. **Open http://localhost:3000** and enter your OpenAI API key

### Production Build

```bash
npm run build
npm start
```

## 🔧 Configuration

### Environment Variables
Create a `.env.local` file (optional - API key can be entered in UI):
```env
OPENAI_API_KEY=your_openai_api_key_here
```

### Model Setup
For production, add these files to `public/models/`:
- `whisper-base.wasm` - Whisper WASM binary
- `whisper-base.bin` - Whisper model weights  
- `tts-model.onnx` - TTS model for local synthesis

## 📊 Performance Metrics

The app tracks and displays real-time performance metrics:

| Metric | Target | Description |
|--------|--------|-------------|
| **STT Time** | <500ms | Local speech-to-text processing |
| **API Time** | <800ms | OpenAI response time |
| **TTS Time** | <400ms | Local text-to-speech synthesis |
| **Total Time** | **<1.2s** | End-to-end response time |

### Performance Indicators
- 🚀 **Green (<1.2s):** Excellent performance
- ⚡ **Yellow (1.2-2s):** Good performance  
- 🐌 **Red (>2s):** Needs optimization

## 🛠️ Development

### Project Structure
```
src/
├── app/
│   ├── layout.tsx           # App layout with PWA setup
│   ├── page.tsx             # Main page component
│   └── globals.css          # Global styles
├── components/
│   └── VoiceAssistant.tsx   # Main voice assistant component
├── lib/
│   ├── audio-utils.ts       # Audio processing utilities
│   ├── openai-client.ts     # OpenAI API client
│   └── performance-logger.ts # Performance monitoring
└── types/
    └── index.ts             # TypeScript type definitions
```

### Key Components

#### VoiceAssistant.tsx
Main React component handling:
- Audio recording and playback
- Worker communication
- State management
- UI rendering

#### Audio Processing Pipeline
1. **Mic Input** → Audio chunks via Web Audio API
2. **Voice Activity Detection** → Auto-stop on silence
3. **Whisper Worker** → Local speech transcription
4. **OpenAI API** → Generate AI response
5. **TTS Worker** → Local audio synthesis
6. **Audio Playback** → Play synthesized speech

#### Web Workers
- **Whisper Worker:** Handles speech-to-text processing
- **TTS Worker:** Handles text-to-speech synthesis
- Both workers include mock implementations for development

### Adding Real Models

#### Whisper Integration
Replace mock in `public/workers/whisper-worker.js`:
```javascript
// Replace WhisperWASM class with real whisper.cpp integration
import { WhisperModule } from 'whisper-wasm';
```

#### TTS Integration  
Replace mock in `public/workers/tts-worker.js`:
```javascript
// Replace TTSEngine with real implementation
import * as ort from 'onnxruntime-web';
```

## 🌐 Deployment

### Vercel (Recommended)
```bash
npm install -g vercel
vercel --prod
```

### Manual Deployment
1. Build the application: `npm run build`
2. Serve static files from `out/` directory
3. Ensure HTTPS for microphone access
4. Configure CORS headers for model files

### Docker Deployment
```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY . .
RUN npm ci --only=production && npm run build
EXPOSE 3000
CMD ["npm", "start"]
```

## 🔒 Security Considerations

### API Key Management
- **Development:** Enter API key in UI
- **Production:** Use backend proxy to hide API keys
- Never expose API keys in client-side code

### Permissions
- Microphone access required for speech input
- HTTPS required for microphone in production
- Service Worker requires HTTPS for caching

### Privacy
- Speech processing happens locally (privacy-first)
- Only transcribed text sent to OpenAI
- No audio data transmitted to external servers

## 🧪 Testing

### Manual Testing
1. Test microphone access and recording
2. Verify speech transcription accuracy
3. Check OpenAI API responses
4. Test audio playback quality
5. Validate offline functionality

### Performance Testing
Monitor these metrics during testing:
- Initial load time
- Model loading time
- End-to-end response latency
- Memory usage during operation

### Browser Compatibility
Tested on:
- ✅ Chrome 90+
- ✅ Firefox 88+
- ✅ Safari 14+
- ✅ Edge 90+

## 🐛 Troubleshooting

### Common Issues

#### Microphone Not Working
- Ensure HTTPS connection
- Check browser permissions
- Verify Web Audio API support

#### Models Not Loading
- Check Service Worker registration
- Verify model file paths
- Check browser console for errors

#### Poor Performance
- Monitor performance metrics
- Check network conditions
- Verify Web Worker functionality

#### OpenAI API Errors
- Verify API key validity
- Check rate limits and usage
- Monitor network connectivity


