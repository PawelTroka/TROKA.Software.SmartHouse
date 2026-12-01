import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),publicDir=path.join(root,'public');
const git=args=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
const sourceCommit=git(['rev-parse','HEAD']),sourceTree=git(['rev-parse','HEAD^{tree}']);
if(process.env.GARDEN_LAB_SOURCE_SHA&&sourceCommit!==process.env.GARDEN_LAB_SOURCE_SHA)throw new Error('The build checkout differs from the intended PR head.');
const files=[];
async function visit(directory){for(const entry of await readdir(directory,{withFileTypes:true})){const file=path.join(directory,entry.name);if(entry.isDirectory())await visit(file);else if(entry.isFile()&&path.relative(publicDir,file)!=='release-provenance.json'){const content=await readFile(file);files.push({path:path.relative(publicDir,file).replaceAll(path.sep,'/'),bytes:content.length,sha256:createHash('sha256').update(content).digest('hex')});}}}
await visit(publicDir);files.sort((a,b)=>a.path.localeCompare(b.path));
const version=JSON.parse(await readFile(path.join(root,'package.json'),'utf8')).version;
await writeFile(path.join(publicDir,'release-provenance.json'),JSON.stringify({version,sourceCommit,sourceTree,buildSystem:'GitHub Actions',workflowRun:process.env.GITHUB_RUN_ID||null,manifestScope:'Every build file except this manifest',fileCount:files.length,files},null,2)+'\n');
console.log(`Recorded ${files.length} build files for ${sourceCommit}`);
