import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { spriteFrames } from './src/content/sprites.ts';

export default defineConfig({
  base: './',

  plugins: [{
    name: 'digilog-sprites',
    apply: 'build',
    buildStart() {
      const {species}: {species:{id:string}[]} = JSON.parse(readFileSync('data/game.json','utf8'));
      for (const {id} of species) {
        for (const frame of spriteFrames) {
          const fileName = `assets/digimon/${id}/${frame}.png`;
          this.emitFile({type:'asset', fileName, source:readFileSync(resolve(fileName))});
        }
      }
    },
  }],

  server: {
    port: 5173,
    strictPort: true,
    watch: { ignored: ['**/assets/reference/**'] },
  },

  optimizeDeps: { entries: ['index.html'] },

  build: {
    outDir: 'dist',
    target: 'es2022',
  },
});
