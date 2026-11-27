import {readFile,writeFile} from 'node:fs/promises';
import {appendHistory} from '../src/market.mjs';
const path=new URL('../data/history.json',import.meta.url);
const history=await readFile(path,'utf8').then(JSON.parse).catch(e=>{if(e.code==='ENOENT')return {version:1,snapshots:[]};throw e;});
const catalog=JSON.parse(await readFile(new URL('../data/catalog.json',import.meta.url),'utf8'));
const next=appendHistory(history,catalog);await writeFile(path,JSON.stringify(next)+'\n');
console.log('Recorded '+next.snapshots.length+' real hourly snapshots.');
