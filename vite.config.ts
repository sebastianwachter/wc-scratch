import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    lib: {
      name: 'Scratch',
      entry: 'src/scratch/scratch.ts',
      formats: ['es', 'umd'],
      fileName: 'wc-scratch'
    },
    emptyOutDir: true
  }
})
