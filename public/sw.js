const CACHE_NAME = 'voice-assistant-v1';
const STATIC_CACHE = 'static-v1';
const MODELS_CACHE = 'models-v1';

// Files to cache immediately
const STATIC_ASSETS = [
  '/',
  '/manifest.json',
  '/_next/static/css/app/layout.css',
  '/_next/static/chunks/webpack.js',
  '/_next/static/chunks/main-app.js',
];

// Model files to cache
const MODEL_FILES = [
  '/models/whisper-base.wasm',
  '/models/whisper-base.bin',
  '/models/tts-model.onnx',
  '/workers/whisper-worker.js',
  '/workers/tts-worker.js',
];

self.addEventListener('install', (event) => {
  console.log('Service Worker installing...');
  
  event.waitUntil(
    Promise.all([
      // Cache static assets
      caches.open(STATIC_CACHE).then((cache) => {
        console.log('Caching static assets...');
        return cache.addAll(STATIC_ASSETS);
      }),
      // Cache model files
      caches.open(MODELS_CACHE).then((cache) => {
        console.log('Caching model files...');
        return cache.addAll(MODEL_FILES);
      })
    ]).then(() => {
      console.log('All assets cached successfully');
      self.skipWaiting();
    }).catch((error) => {
      console.error('Failed to cache assets:', error);
    })
  );
});

self.addEventListener('activate', (event) => {
  console.log('Service Worker activating...');
  
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== STATIC_CACHE && 
              cacheName !== MODELS_CACHE && 
              cacheName !== CACHE_NAME) {
            console.log('Deleting old cache:', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    }).then(() => {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  
  // Skip OpenAI API calls - let them go to network
  if (url.hostname.includes('api.openai.com')) {
    return;
  }
  
  // Handle model files and workers
  if (url.pathname.startsWith('/models/') || 
      url.pathname.startsWith('/workers/')) {
    event.respondWith(
      caches.open(MODELS_CACHE).then((cache) => {
        return cache.match(request).then((response) => {
          if (response) {
            console.log('Serving from models cache:', url.pathname);
            return response;
          }
          return fetch(request).then((fetchResponse) => {
            cache.put(request, fetchResponse.clone());
            return fetchResponse;
          });
        });
      })
    );
    return;
  }
  
  // Handle static assets
  event.respondWith(
    caches.open(STATIC_CACHE).then((cache) => {
      return cache.match(request).then((response) => {
        if (response) {
          console.log('Serving from static cache:', url.pathname);
          return response;
        }
        
        return fetch(request).then((fetchResponse) => {
          // Cache successful responses
          if (fetchResponse.status === 200) {
            cache.put(request, fetchResponse.clone());
          }
          return fetchResponse;
        }).catch(() => {
          // Fallback for offline
          if (request.destination === 'document') {
            return cache.match('/') || new Response('Offline', { status: 503 });
          }
          return new Response('Offline', { status: 503 });
        });
      });
    })
  );
});