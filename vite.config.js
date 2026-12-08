import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [vue(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  build: {
    // Three.js's WebGL renderer is one upstream module. The scene imports it
    // lazily and the resulting chunk is about 132 KB gzipped.
    chunkSizeWarningLimit: 550,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'three-vendor',
              test: /node_modules[\\/]three[\\/]/,
              priority: 25
            },
            {
              name: 'firebase-firestore',
              test: /node_modules[\\/](@firebase[\\/]firestore|firebase[\\/]firestore)/,
              priority: 30,
              maxSize: 400 * 1024
            },
            {
              name: 'firebase-auth',
              test: /node_modules[\\/](@firebase[\\/]auth|firebase[\\/]auth)/,
              priority: 30
            },
            {
              name: 'firebase-analytics',
              test: /node_modules[\\/](@firebase[\\/]analytics|firebase[\\/]analytics)/,
              priority: 30
            },
            {
              name: 'firebase',
              test: /node_modules[\\/](@firebase|firebase)[\\/]/,
              priority: 20
            },
            {
              name: 'vue-vendor',
              test: /node_modules[\\/](vue|@vue|vue-router|pinia)[\\/]/,
              priority: 20
            },
            {
              name: 'vendor',
              test: /node_modules[\\/]/,
              priority: 10
            }
          ]
        }
      }
    }
  }
})
