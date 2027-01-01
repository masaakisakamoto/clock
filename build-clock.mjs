import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {Script} from 'node:vm';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const read=p=>readFileSync(p,'utf8');
const page=read('clock/shell.html');
const ids=[...page.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
if(ids.length!==new Set(ids).size)throw Error('Duplicate id');
for(const m of page.matchAll(/<use href="#([^"]+)"/g)){
  if(!ids.includes(m[1]))throw Error('Missing icon '+m[1])
}
const font=readFileSync('clock/Inter-Regular.ttf').toString('base64');
const css='/* '+read('clock/Inter-OFL.txt')+' */\n@font-face{font-family:FilmInter;font-weight:400;font-style:normal;src:url(/clock.ttf) format("truetype");font-display:swap}\n'+read('clock/studio.css');
const lib='node_modules/@simplewebauthn/browser/';
const script='/* '+read(lib+'LICENSE.md')+' */\n'+read(lib+'dist/bundle/index.umd.min.js').replace(/^\/\/# sourceMappingURL=.*$/gm,'')+'\n;'+['core','qr','motion','engine','continuity','studio'].map(k=>read('clock/'+k+'.js')).join('\n;');
new Script(script);
const bundled=Object.entries({page,css,script,font}).map(([k,v])=>'export const '+k+'='+JSON.stringify(v)+';').join('\n');
mkdirSync('worker',{recursive:true});
writeFileSync('worker/document.mjs',bundled);
console.log('CLOCK assets',Buffer.byteLength(bundled));
