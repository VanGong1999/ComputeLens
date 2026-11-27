import {readFile} from 'node:fs/promises';
// The private, local plan is optional in a clean GitHub checkout.
export async function readPlatformPlan(root=new URL('../',import.meta.url)){
 try{return await readFile(new URL('plan.md',root),'utf8');}
 catch(error){if(error.code!=='ENOENT')throw error;return readFile(new URL('data/platform-plan.txt',root),'utf8');}
}
