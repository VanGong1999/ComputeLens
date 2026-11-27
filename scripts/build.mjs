import {mkdir,copyFile,cp,rm} from 'node:fs/promises';
const root=new URL('../',import.meta.url),dist=new URL('../dist/',import.meta.url);
// Only the generated dist directory is replaced; no source or data files are removed.
await rm(dist,{recursive:true,force:true});await mkdir(dist,{recursive:true});
for(const path of ['index.html','app.js','dashboard.css','favicon.svg'])await copyFile(new URL(path,root),new URL(path,dist));
await mkdir(new URL('src/',dist));
await copyFile(new URL('src/decision.mjs',root),new URL('src/decision.mjs',dist));
await cp(new URL('data/',root),new URL('data/',dist),{recursive:true});
console.log('Static site packaged in dist/');
