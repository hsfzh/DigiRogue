import { defineConfig } from 'vite';
import { icons,defaultGear,defaultItem } from './src/content/items.ts';
import { createHash } from 'node:crypto';
import { writeFileSync, copyFileSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { spriteFrames } from './src/content/sprites.ts';

export default defineConfig({
  base: './',

  plugins: [{
    name: 'digilog-assets',
    apply: 'build',
    generateBundle(_,bundle){
      const main=Object.values(bundle).find(chunk=>chunk.type==='chunk'&&chunk.isEntry&&chunk.name==='index');
      if(!main)throw new Error('게임 시작 파일을 찾을 수 없습니다.');
      this.emitFile({type:'asset',fileName:'version.json',source:JSON.stringify({file:main.fileName})});
    },
    writeBundle(options,bundle) {
      const root=options.dir!;
      const reference='assets/reference/pokerogue-assets';
      const files=new Set(['assets/backgrounds/night.png','assets/effects/playback.json',
        'assets/reference/NOTICE.txt','assets/effects/README.md','assets/effects/REUSE.toml',
        reference+'/REUSE.toml']);
      for(const art of ['grass','volcano','lake','factory','abyss','jungle','temple'])for(const layer of ['bg','a','b'])files.add(reference+'/images/arenas/'+art+'_'+layer+'.png');
      for(const name of [...Object.values(icons),defaultGear,defaultItem])files.add(reference+'/images/items/'+name+'.png');
      for(const sound of ['stat_up','hit'])files.add(reference+'/audio/se/'+sound+'.wav');
      for(const folder of ['assets/effects',reference]){
        for(const file of readdirSync(folder,{recursive:true,encoding:'utf8'})){
          const key=file.replaceAll('\\','/');
          if(key.endsWith('REUSE.toml')||key.startsWith('LICENSES/')||
            folder==='assets/effects'&&/^(battle-anims|images|audio)\/.*\.(json|png|wav|m4a)$/i.test(key)){
            files.add(folder+'/'+key);
          }
        }
      }
      const playback=JSON.parse(readFileSync('assets/effects/playback.json','utf8'));
      for(const path of Object.values<string>(playback.paths)){
        if(!/^\/assets\/(effects|reference)\//.test(path)||path.includes('..'))throw new Error(path);
        files.add(path.slice(1));
      }
      for(const file of files){
        const target=resolve(root,file);
        mkdirSync(dirname(target),{recursive:true});
        copyFileSync(file,target);
      }
      // 첫 설치 때 수천 개의 작은 PNG를 개별 요청하지 않는다.
      const images:Record<string,string>={};
      const shell=['./','manifest.webmanifest','assets/backgrounds/night.png','assets/effects/playback.json',...readdirSync('public/icons').map(file=>'icons/'+file)];
      for(const file of [...Object.keys(bundle),...files]){
        if(file.endsWith('.png')&&(file.startsWith('assets/digimon/')||file.startsWith(reference+'/images/'))){
          images[file]=readFileSync(resolve(root,file)).toString('base64');
        }else if(file in bundle&&/\.(js|css|woff2|png)$/.test(file))shell.push(file);
      }
      const pack=JSON.stringify(images);
      const worker=readFileSync('public/sw.js','utf8');
      const version=createHash('sha256').update(worker).update(JSON.stringify(shell)).update(pack)
        .update(readFileSync(resolve(root,'index.html'))).digest('hex').slice(0,16);
      const sprites='assets/offline-'+version+'.json';
      writeFileSync(resolve(root,sprites),pack);
      writeFileSync(resolve(root,'sw.js'),'const build='+JSON.stringify({version,shell,sprites})+';\n'+worker);
    },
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
