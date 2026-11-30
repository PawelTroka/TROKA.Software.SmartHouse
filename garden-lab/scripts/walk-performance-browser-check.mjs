// Reproducible, real WebGL baseline/candidate walking traces on one CI browser.
// Camera entry, movement, labels and fullscreen use public UI/Share controls.
// RAF and Long Task observers are instrumentation only; no private app hooks.
// WALK_PERFORMANCE_ROUTE=living|garden selects one paired route (default all).
// BENCHMARK_GPU_DIAGNOSTICS=1 adds optional nonblocking public WebGL2 fences.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {frameTimeSummary} from '../src/frame-performance.js';

assert.notEqual(process.env.SITES_MANAGED_LINUX_CONTAINER,'1','Run real WebGL performance evidence in GitHub Actions; use the approved preview in the managed workspace.');
assert.ok(process.env.BASELINE_DIR,'BASELINE_DIR must name the built 66c096a garden-lab checkout.');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),baselineRoot=path.resolve(process.env.BASELINE_DIR);
const routeGroup=process.env.WALK_PERFORMANCE_ROUTE||'all';
assert.ok(['all','living','garden'].includes(routeGroup),'WALK_PERFORMANCE_ROUTE must be all, living or garden');
const selectedRoutes=routeGroup==='all'?['living','garden']:[routeGroup];
const gpuDiagnostics=process.env.BENCHMARK_GPU_DIAGNOSTICS==='1';
const output=path.join(root,'test-results','walk-performance',routeGroup);await mkdir(output,{recursive:true});
const baselineState=await import(pathToFileURL(path.join(baselineRoot,'src/state.js')).href);
const baselineVersion=JSON.parse(await readFile(path.join(baselineRoot,'package.json'),'utf8')).version;
const candidateVersion=JSON.parse(await readFile(path.join(root,'package.json'),'utf8')).version;
const fixture=baselineState.sanitizeState({...baselineState.DEFAULTS,designStyle:'scandinavian',styleHouseFinish:true,sceneMotion:false,renderQuality:'auto',
  showDimensions:true,showRays:false,showLabels:false,existingVegetation:true,sunEnabled:true,sunDate:'2026-06-21',sunMinutes:780,
  mode:'orbit',interiorEnabled:false,walkNavigation:'free'});
const hash=baselineState.encodeState(fixture),duration=Math.max(6000,Math.min(20000,Number(process.env.BENCHMARK_DURATION_MS)||8000));
const minimumSamples=32,warmupLimitMs=30000,captureLimitMs=60000,initializationLimitMs=60000,shuttleHalfWidthM=.35;
const report={status:'running',routeGroup,selectedRoutes,baseline:{commit:'66c096a',version:baselineVersion},candidate:{version:candidateVersion},
  method:'Same Chromium process and software GPU; public Share fixture, room entry, fullscreen and continuous public walking keys. A separately recorded public WebGL2 fence drains initialization work before walking. A lateral shuttle follows the same bounded strip using observed walking positions. Warmup begins before the first movement key and requires elapsed time, delivered frames and a stable observed buffer, subject to a recorded time cap. Each measured RAF/Long Task trace requires minimum elapsed time and delivered samples, with a 60-second cap. No mocked rendering or private app state.',
  limitations:['CI uses SwiftShader on a shared CPU host, not the user’s GPU; absolute FPS must not be generalized to user hardware.',
    'RAF delivery measures browser callback cadence, not isolated GPU time or presented-frame cadence. GPU pacing can defer draws while RAFs remain responsive; independent public frame counts and changing walking poses verify actual rendering.',
    'The candidate legacy comparison freezes the old living-room composition and disables equipment labels. The new kitchen remains present, so complete geometry equality is not claimed.',
    'Warmup may reach its time cap before the scene buffer settles; its actual completion and every measured scene target and canvas buffer are recorded separately. Buffer histograms count RAF observations; stable-buffer qualification counts actual published draws. Idle images restore the selected full detail.',
    'One trace per scenario and route is directional shared-host evidence. At the minimum sample count, the 1% low is the worst single delivered interval, not a statistically stable tail estimate.',
    'The shuttle reverses on public position feedback, so dispatch latency can overshoot its target bounds; observed route offsets are retained for comparison.',
    'A time-capped control below the minimum sample count is explicitly sample-limited: no percentile, 1% low or percentage speedup is inferred from it. Adequate candidates must exceed the control qualification rate for a directional throughput comparison.',
    'Renderer throughput uses the public published-frame counter over the complete observed window: a live per-draw canvas counter when provided, otherwise the unchanged baseline’s periodic diagnostic counter. This is an observed finite-window submission rate, not a confidence interval or input-to-photon measurement. Candidate trace poses use the last actual draw, separately from the live input pose.',
    'The 250 ms heartbeat and lifecycle events distinguish main-thread availability from delivered RAFs; timer delay alone does not identify a cause.',
    'Optional WebGL2 diagnostics insert and flush one fence at a time and poll without waiting. Fence latency bounds include timer scheduling and earlier queued work; they are not isolated GPU render durations.',
    'Initialization readiness is reported separately and must pass before walking starts. First-motion transitions remain in warmup; no GPU drain or input release separates warmup from capture, so a capped warmup can still leave walking work queued.',
    'Raw traces stay in the page until movement keys are released. Warmup and capture snapshots are frozen before transfer, and partial evidence is saved after release if driving or polling fails.'],
  instrumentation:{heartbeatIntervalMs:250,gpuDiagnostics,initializationFenceRequired:true,fencePollTimeoutNs:0,fenceMinimumSubmissionIntervalMs:1000,maxOutstandingFences:1,
    motionBufferSource:'Public sceneBufferWidth/sceneBufferHeight on the canvas, then render diagnostics; canvas backing dimensions when scene fields are absent (1.39). Actual canvas dimensions are recorded separately.'},
  fixture,viewport:{width:1280,height:800,deviceScaleFactor:1},durationMs:duration,
  capturePolicy:{minimumSamples,warmupMinimumMs:4000,warmupLimitMs,captureLimitMs,initializationLimitMs,stableBufferMinimumFrames:12,stableBufferFrameSource:'public-rendered-frame-counter',stableBufferMinimumMs:1500,shuttleHalfWidthM,discardedInitialIntervals:0,regressionEnforced:process.env.ENFORCE_PERFORMANCE_REGRESSION==='1'},
  host:{platform:os.platform(),release:os.release(),arch:os.arch(),cpuModel:os.cpus()[0]?.model,logicalCpus:os.cpus().length,totalMemoryGB:os.totalmem()/1024**3,node:process.version},
  runs:[],comparisons:[],errors:[],failures:[]};
const servers=[];let browser;
const save=()=>writeFile(path.join(output,'browser-report.json'),JSON.stringify(report,null,2));
async function serve(directory){
  const publicDir=path.join(directory,'public'),mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'};
  await readFile(path.join(publicDir,'index.html'));
  const server=createServer(async(req,res)=>{try{
    const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=path.resolve(publicDir,'.'+(name.endsWith('/')?name+'index.html':name));
    if(!file.startsWith(publicDir+path.sep))throw new Error('Invalid path');
    const content=await readFile(file);res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});res.end(content);
  }catch{res.writeHead(404);res.end();}});
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});servers.push(server);return 'http://127.0.0.1:'+server.address().port;
}
async function settled(page,floor){
  await page.locator('#scene-host').scrollIntoViewIfNeeded();
  await page.waitForFunction(floor=>{const d=document.querySelector('#render-diagnostics')?.dataset,c=document.querySelector('#scene-host canvas');
    return d?.renderer==='webgl'&&d.renderedStyle==='scandinavian'&&d.drawEnabled==='true'&&d.interacting==='false'&&d.renderPending==='false'&&
      Number(d.frames)>0&&Number(d.triangles)>0&&(!floor||c?.dataset.walkFloor===floor)&&
      Number(d.surfaceAssetsRequested)>0&&d.surfaceAssetsLoaded===d.surfaceAssetsRequested&&Number(d.surfaceAssetsFailed)===0;
  },floor,{timeout:120000});
}
async function info(page,{handle=false}={}){return page.locator('#render-diagnostics')[handle?'evaluateHandle':'evaluate'](node=>{const data={...node.dataset};
  for(const key of ['performanceTiming','gpuSubmission','adaptiveQuality','sceneOptimization','interiorDimensions','equipmentLabels','mirrors','livingCinema','luxuryKitchen'])try{data[key]=JSON.parse(data[key]||'null');}catch{}
  const c=document.querySelector('#scene-host canvas');data.pose={floor:c?.dataset.walkFloor,position:c?.dataset.walkPosition?.split(',').map(Number),yaw:Number(c?.dataset.walkYaw),pitch:Number(c?.dataset.walkPitch),fov:Number(c?.dataset.walkFov)};
  const live=c?.dataset||{};
  data.frames=live.renderedFrameCount??data.frames;
  data.rendererFrameCounterSource=live.renderedFrameCount===undefined?'periodic-render-diagnostics':'live-canvas-draw-counter';
  for(const [key,fallback]of [['sceneBufferWidth',c?.width],['sceneBufferHeight',c?.height],['scenePixelRatio',Number(data.pixelRatio)||c?.width/c?.clientWidth]])data[key]=Number(live[key]??data[key]??fallback);
  for(const key of ['motionSamples','canvasSamples']){const raw=live[key]??data[key];data[key]=raw===undefined?null:Number(raw);}
  const support=live.motionSupported??data.motionSupported;data.motionSupported=support==='true'?true:support==='false'?false:null;
  data.motionUnsupportedReason=(live.motionUnsupportedReason??data.motionUnsupportedReason)||null;
  data.renderPath=live.renderPath??data.renderPath??'legacy-canvas';data.canvasWidth=c?.width;data.canvasHeight=c?.height;
  data.viewport={width:c?.clientWidth,height:c?.clientHeight,bufferWidth:c?.width,bufferHeight:c?.height,
    canvasWidth:c?.width,canvasHeight:c?.height,sceneBufferWidth:data.sceneBufferWidth,sceneBufferHeight:data.sceneBufferHeight,
    scenePixelRatio:data.scenePixelRatio,renderPath:data.renderPath,motionSamples:data.motionSamples,canvasSamples:data.canvasSamples,
    motionSupported:data.motionSupported,motionUnsupportedReason:data.motionUnsupportedReason};return data;
});}
async function waitForInitializationGpu(page){
  return page.evaluate(maximumMs=>new Promise(resolve=>{
    const start=performance.now(),canvas=document.querySelector('#scene-host canvas'),gl=canvas?.getContext('webgl2');
    const result={status:'waiting',method:'public-webgl2-fence-after-idle-animation-callbacks',maximumMs,pollIntervalMs:250,
      pollTimeoutNs:0,rafCallbacks:0,polls:0,fences:[],errors:[]};
    const state=()=>{const d=document.querySelector('#render-diagnostics')?.dataset,live=canvas?.dataset||{};
      const samples=key=>{const raw=live[key]??d?.[key];return raw===undefined?null:Number(raw);},support=live.motionSupported??d?.motionSupported;return {
      renderedFrames:Number(canvas?.dataset.renderedFrameCount??d?.frames)||0,interacting:d?.interacting,renderPending:d?.renderPending,drawEnabled:d?.drawEnabled,
      bufferWidth:canvas?.width,bufferHeight:canvas?.height,position:canvas?.dataset.walkPosition,
      canvasWidth:canvas?.width,canvasHeight:canvas?.height,sceneBufferWidth:Number(live.sceneBufferWidth??d?.sceneBufferWidth??canvas?.width),
      sceneBufferHeight:Number(live.sceneBufferHeight??d?.sceneBufferHeight??canvas?.height),scenePixelRatio:Number(live.scenePixelRatio??d?.scenePixelRatio??d?.pixelRatio??canvas?.width/canvas?.clientWidth),
      renderPath:live.renderPath??d?.renderPath??'legacy-canvas',motionSamples:samples('motionSamples'),canvasSamples:samples('canvasSamples'),
      motionSupported:support==='true'?true:support==='false'?false:null,motionUnsupportedReason:(live.motionUnsupportedReason??d?.motionUnsupportedReason)||null,
      fullscreenPending:Boolean(document.body.dataset.fullscreenPending),fullscreenResizePending:Boolean(document.body.dataset.fullscreenResizePending)};};
    const idle=s=>s.drawEnabled==='true'&&s.interacting==='false'&&s.renderPending==='false'&&!s.fullscreenPending&&!s.fullscreenResizePending;
    result.initial=state();let timer=0,raf=0,pending=null;
    const finish=status=>{
      clearTimeout(timer);cancelAnimationFrame(raf);result.status=status;result.elapsedMs=performance.now()-start;result.final=state();
      if(pending){pending.record.status='not-completed-at-readiness-end';pending.record.finishedAtMs=result.elapsedMs;
        try{gl.deleteSync(pending.sync);}catch(error){result.errors.push(String(error));}pending=null;}
      resolve(result);
    };
    if(!gl||typeof gl.fenceSync!=='function'||typeof gl.clientWaitSync!=='function'){
      result.errors.push('The rendered canvas does not expose public WebGL2 fences.');finish('unavailable');return;
    }
    // Let already-scheduled scene/fullscreen callbacks submit their work before
    // inserting a fence. These callbacks and the drain belong to setup, while
    // the first movement key is dispatched only after the warmup recorder starts.
    const frame=()=>{result.rafCallbacks++;if(result.rafCallbacks<2)raf=requestAnimationFrame(frame);};
    raf=requestAnimationFrame(frame);
    const poll=()=>{
      try{
        let now=performance.now();const current=state();
        if(now-start>=maximumMs){finish('time-cap');return;}
        if(gl.isContextLost()){finish('context-lost');return;}
        if(pending){
          const status=gl.clientWaitSync(pending.sync,0,0);result.polls++;now=performance.now();pending.record.lastPolledAtMs=now-start;
          if(status===gl.WAIT_FAILED){finish('wait-failed');return;}
          if(status===gl.ALREADY_SIGNALED||status===gl.CONDITION_SATISFIED){
            pending.record.status='signaled';pending.record.finishedAtMs=now-start;pending.record.elapsedMs=now-pending.submitted;
            const unchanged=JSON.stringify(current)===pending.state;gl.deleteSync(pending.sync);pending=null;
            if(unchanged&&idle(current)){finish(now-start<maximumMs?'passed':'time-cap');return;}
          }else pending.record.lastUnsignaledAtMs=now-start;
        }
        if(!pending&&result.rafCallbacks>=2&&idle(current)){
          const sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
          if(!sync){finish('unavailable');return;}
          const record={id:result.fences.length+1,status:'pending',submittedAtMs:now-start,state:current};result.fences.push(record);
          pending={sync,record,submitted:now,state:JSON.stringify(current)};gl.flush();
        }
        timer=setTimeout(poll,250);
      }catch(error){result.errors.push(String(error));finish('error');}
    };
    timer=setTimeout(poll,0);
  }),initializationLimitMs);
}
async function enterLiving(page){
  await page.locator('#interior-open').click();const host=page.locator('#interior-host');await host.waitFor({state:'visible'});
  const field=id=>host.locator(`[data-iw="${id}"]`);
  await host.locator('[data-view="plan"]').click();await field('floor').selectOption('ground');await field('room').selectOption('lounge');
  await host.locator('[data-view="room"]').click();await settled(page,'ground');
}
function continuousShuttle(page,pose){
  const angle=Math.PI+pose.yaw*Math.PI/180,axis=[-Math.cos(angle),0,-Math.sin(angle)];let held=null;
  return {
    async step(position){
      const offset=position?.length===3?position.reduce((sum,value,i)=>sum+(value-pose.position[i])*axis[i],0):0;
      const next=!held?'a':held==='a'&&offset>=shuttleHalfWidthM?'d':held==='d'&&offset<=-shuttleHalfWidthM?'a':held;
      if(next!==held){
        // Press the new direction before releasing the old one: the app never
        // sees an empty held-key set and cannot restore its idle render target.
        await page.keyboard.down(next);if(held)await page.keyboard.up(held);held=next;
      }
    },
    async stop(){await page.keyboard.up('a');await page.keyboard.up('d');held=null;},
    offset(position){return position?.length===3?position.reduce((sum,value,i)=>sum+(value-pose.position[i])*axis[i],0):null;},
  };
}
async function snapshotTrace(page,{stop=false,handle=false}={}){
  return page[handle?'evaluateHandle':'evaluate'](stop=>{const t=window.__navigationTrace;if(!t)return null;
    const state=t.readState();
    if(stop){
      t.active=false;cancelAnimationFrame(t.handle);clearInterval(t.heartbeatHandle);
      for(const [target,type,listener,capture]of t.listeners)target.removeEventListener(type,listener,capture);
      for(const e of t.observer?.takeRecords()||[])t.longTasks.push({start:e.startTime,duration:e.duration});t.observer?.disconnect();
      t.pollFence(true);
    }
    const result={frames:t.frames,longTasks:t.longTasks,elapsedMs:performance.now()-t.start,initialRenderedFrames:t.initialRenderedFrames,
      firstRafAtMs:t.firstRafAtMs,firstRafTimestampMs:t.firstRafTimestampMs,initialKeyDownDispatch:t.initialKeyDownDispatch,inputEvents:t.inputEvents,
      finalRenderedFrames:t.readRenderedFrames(),
      heartbeat:{intervalMs:250,records:t.heartbeats},lifecycleEvents:t.lifecycleEvents,browserState:{initial:t.initialState,final:state},gpuDiagnostics:t.gpu};
    if(stop)delete window.__navigationTrace;return result;
  },stop);
}
async function traceNavigation(page,shuttle,{minimumMs,maximumMs,requireStableBuffer=false,startPosition}){
  await page.evaluate(gpuEnabled=>{
    const trace={frames:[],longTasks:[],active:true,handle:0,start:performance.now(),observer:null,
      initialRenderedFrames:Number(document.querySelector('#scene-host canvas')?.dataset.renderedFrameCount??document.querySelector('#render-diagnostics')?.dataset.frames)||0,bufferKey:'',bufferStart:0,bufferFrames:0,bufferRenderedFrames:0,
      heartbeatHandle:0,heartbeats:[],lifecycleEvents:[],listeners:[],pendingFence:null,lastFenceSubmitted:-Infinity,
      firstRafAtMs:null,firstRafTimestampMs:null,initialKeyDownDispatch:null,inputEvents:[],
      gpu:{enabled:gpuEnabled,available:false,method:'webgl2-nonblocking-fence',pollTimeoutNs:0,minimumSubmissionIntervalMs:1000,
        maxOutstandingFences:1,polls:0,fences:[],errors:[],latencyInterpretation:'Bounds on observed queue completion; includes polling delay and earlier queued GPU work.'}};
    window.__navigationTrace=trace;
    trace.readRenderedFrames=()=>Number(document.querySelector('#scene-host canvas')?.dataset.renderedFrameCount??document.querySelector('#render-diagnostics')?.dataset.frames)||0;
    const describeElement=element=>element?.tagName?{tag:element.tagName.toLowerCase(),id:element.id||null,
      walkCanvas:element.matches?.('#scene-host canvas')||false}:element===window?{tag:'window'}:element===document?{tag:'document'}:null;
    trace.readBuffers=()=>{
      const canvas=document.querySelector('#scene-host canvas'),d=document.querySelector('#render-diagnostics')?.dataset,live=canvas?.dataset||{};
      const sceneBufferWidth=Number(live.sceneBufferWidth??d?.sceneBufferWidth??canvas?.width),sceneBufferHeight=Number(live.sceneBufferHeight??d?.sceneBufferHeight??canvas?.height);
      const samples=key=>{const raw=live[key]??d?.[key];return raw===undefined?null:Number(raw);},support=live.motionSupported??d?.motionSupported;
      return {bufferWidth:sceneBufferWidth,bufferHeight:sceneBufferHeight,sceneBufferWidth,sceneBufferHeight,
        canvasWidth:canvas?.width,canvasHeight:canvas?.height,scenePixelRatio:Number(live.scenePixelRatio??d?.scenePixelRatio??d?.pixelRatio??canvas?.width/canvas?.clientWidth),
        renderPath:live.renderPath??d?.renderPath??'legacy-canvas',motionSamples:samples('motionSamples'),canvasSamples:samples('canvasSamples'),
        motionSupported:support==='true'?true:support==='false'?false:null,motionUnsupportedReason:(live.motionUnsupportedReason??d?.motionUnsupportedReason)||null};
    };
    trace.readState=()=>{
      const canvas=document.querySelector('#scene-host canvas'),d=document.querySelector('#render-diagnostics')?.dataset;
      return {t:performance.now()-trace.start,visibilityState:document.visibilityState,hidden:document.hidden,hasFocus:document.hasFocus(),
        activeElement:describeElement(document.activeElement),fullscreenElement:describeElement(document.fullscreenElement),
        fullscreenMode:document.body.dataset.modelFullscreen||null,fullscreenTarget:document.body.dataset.fullscreenTarget||null,
        fullscreenPending:Boolean(document.body.dataset.fullscreenPending),fullscreenResizePending:Boolean(document.body.dataset.fullscreenResizePending),
        rendering:{drawEnabled:d?.drawEnabled,canvasIntersecting:d?.canvasIntersecting,presentationVisible:d?.presentationVisible,
          renderPending:d?.renderPending,interacting:d?.interacting,renderedFrames:trace.readRenderedFrames(),
          ...trace.readBuffers()}};
    };
    trace.initialState=trace.readState();
    for(const [target,type,capture]of [[document,'visibilitychange',false],[document,'fullscreenchange',false],
      [window,'focus',true],[window,'blur',true],[window,'pagehide',false],[window,'pageshow',false]]){
      const listener=event=>{if(trace.active)trace.lifecycleEvents.push({type,target:describeElement(event.target),...trace.readState()});};
      target.addEventListener(type,listener,capture);trace.listeners.push([target,type,listener,capture]);
    }
    for(const type of ['keydown','keyup']){
      const listener=event=>{if(trace.active&&['a','d'].includes(event.key.toLowerCase()))
        trace.inputEvents.push({type,key:event.key,repeat:event.repeat,t:performance.now()-trace.start});};
      window.addEventListener(type,listener,true);trace.listeners.push([window,type,listener,true]);
    }
    let gl=null;
    if(gpuEnabled){
      try{
        // The ready scene already owns this public context. Reusing it does
        // not access private renderer state or create an additional canvas.
        gl=document.querySelector('#scene-host canvas')?.getContext('webgl2');
        trace.gpu.available=Boolean(gl&&typeof gl.fenceSync==='function'&&typeof gl.clientWaitSync==='function');
        if(!trace.gpu.available)trace.gpu.unavailableReason='The rendered canvas does not expose a WebGL2 fence context.';
      }catch(error){trace.gpu.errors.push({t:performance.now()-trace.start,stage:'context',message:String(error)});}
    }
    const finishFence=(status,now)=>{
      const pending=trace.pendingFence;if(!pending)return;
      pending.record.status=status;pending.record.finishedAtMs=now-trace.start;
      pending.record.elapsedMs=now-pending.submitted;
      if(status==='signaled')pending.record.completionLatencyBoundsMs={
        lower:Math.max(0,(pending.lastUnsignaled??pending.submitted)-pending.submitted),upper:now-pending.submitted};
      try{gl.deleteSync(pending.sync);}catch(error){trace.gpu.errors.push({t:now-trace.start,stage:'delete',message:String(error)});}
      trace.pendingFence=null;
    };
    trace.pollFence=(stopping=false)=>{
      if(!trace.gpu.available)return;
      let now=performance.now();
      try{
        if(gl.isContextLost()){finishFence('context-lost',now);trace.gpu.available=false;trace.gpu.unavailableReason='Context lost during the trace.';return;}
        if(trace.pendingFence){
          // A zero timeout never waits for GPU completion on the main thread.
          const status=gl.clientWaitSync(trace.pendingFence.sync,0,0);trace.gpu.polls++;now=performance.now();
          trace.pendingFence.record.lastPolledAtMs=now-trace.start;
          if(status===gl.ALREADY_SIGNALED||status===gl.CONDITION_SATISFIED)finishFence('signaled',now);
          else if(status===gl.WAIT_FAILED){finishFence('wait-failed',now);trace.gpu.available=false;trace.gpu.unavailableReason='WebGL fence wait failed.';}
          else{trace.pendingFence.lastUnsignaled=now;trace.pendingFence.record.lastUnsignaledAtMs=now-trace.start;}
        }
        if(stopping){finishFence('not-completed-at-trace-end',performance.now());return;}
        if(trace.active&&trace.gpu.available&&!trace.pendingFence&&now-trace.lastFenceSubmitted>=1000){
          const sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
          if(!sync){trace.gpu.available=false;trace.gpu.unavailableReason='WebGL did not allocate a fence.';return;}
          const record={id:trace.gpu.fences.length+1,status:'pending',submittedAtMs:now-trace.start};
          trace.gpu.fences.push(record);trace.pendingFence={sync,record,submitted:now};trace.lastFenceSubmitted=now;
          gl.flush();
        }
      }catch(error){
        trace.gpu.errors.push({t:performance.now()-trace.start,stage:'poll-or-submit',message:String(error)});
        finishFence('error',performance.now());trace.gpu.available=false;
      }
    };
    let lastHeartbeat=trace.start;
    trace.heartbeatHandle=setInterval(()=>{
      if(!trace.active)return;
      const now=performance.now(),intervalMs=now-lastHeartbeat;lastHeartbeat=now;
      trace.heartbeats.push({intervalMs,delayMs:Math.max(0,intervalMs-250),...trace.readState()});
      trace.pollFence();
    },250);
    try{trace.observer=new PerformanceObserver(list=>{for(const e of list.getEntries())trace.longTasks.push({start:e.startTime,duration:e.duration});});trace.observer.observe({type:'longtask',buffered:false});}catch{}
    let last=0;
    const frame=now=>{if(!trace.active)return;const c=document.querySelector('#scene-host canvas'),buffers=trace.readBuffers(),key=buffers.sceneBufferWidth+'×'+buffers.sceneBufferHeight,renderedFrames=trace.readRenderedFrames();
      if(trace.firstRafAtMs===null){trace.firstRafAtMs=performance.now()-trace.start;trace.firstRafTimestampMs=now-trace.start;}
      if(key!==trace.bufferKey){trace.bufferKey=key;trace.bufferStart=now;trace.bufferFrames=0;}
      else trace.bufferFrames+=Math.max(0,renderedFrames-trace.bufferRenderedFrames);
      trace.bufferRenderedFrames=renderedFrames;
      if(last)trace.frames.push({ms:now-last,t:now-trace.start,position:c?.dataset.renderedWalkPosition||c?.dataset.walkPosition,
        livePosition:c?.dataset.walkPosition,renderedFrames,...buffers});
      last=now;trace.handle=requestAnimationFrame(frame);
    };trace.handle=requestAnimationFrame(frame);
  },gpuDiagnostics);
  let progress=null,metMinimum=false;
  if(startPosition){
    await page.evaluate(()=>{const t=window.__navigationTrace;t.initialKeyDownDispatch={requestedAtMs:performance.now()-t.start,completedAtMs:null};});
    await shuttle.step(startPosition);
    await page.evaluate(()=>{const t=window.__navigationTrace;t.initialKeyDownDispatch.completedAtMs=performance.now()-t.start;});
  }
  while(true){
    await page.waitForTimeout(150);
    progress=await page.evaluate(()=>{const t=window.__navigationTrace,c=document.querySelector('#scene-host canvas'),now=performance.now();return {
      elapsedMs:now-t.start,samples:t.frames.length,renderedFrames:t.readRenderedFrames()-t.initialRenderedFrames,
      stableBufferFrames:t.bufferFrames,stableBufferMs:now-t.bufferStart,buffer:t.bufferKey,...t.readBuffers(),position:c?.dataset.walkPosition?.split(',').map(Number)};});
    await shuttle.step(progress.position);
    metMinimum=progress.elapsedMs>=minimumMs&&progress.samples>=minimumSamples&&progress.renderedFrames>=minimumSamples&&
      (!requireStableBuffer||(progress.stableBufferFrames>=12&&progress.stableBufferMs>=1500));
    if(metMinimum||progress.elapsedMs>=maximumMs)break;
  }
  // A handle freezes the evidence without transferring its large arrays while
  // the public movement key is still held. Warmup hands off directly to capture.
  const trace=await snapshotTrace(page,{stop:true,handle:true});
  return {handle:trace,completion:{metMinimum,reason:metMinimum?'minimums-met':'time-cap',minimumMs,maximumMs,minimumSamples,requireStableBuffer,...progress}};
}
function traceSummary(trace,shuttle){
  const summary=frameTimeSummary(trace.frames.map(f=>f.ms)),uniquePoses=new Set(trace.frames.map(f=>f.position).filter(Boolean)),buffers=new Map(),canvasBuffers=new Map();
  const renderedFrames=Math.max(0,(trace.finalRenderedFrames??trace.frames.at(-1)?.renderedFrames??trace.initialRenderedFrames)-trace.initialRenderedFrames);
  const sampleAdequate=summary.samples>=minimumSamples&&renderedFrames>=minimumSamples&&trace.completion?.metMinimum===true;
  // Keep every raw interval and stall, but do not turn a handful of completed
  // intervals into a percentile/1%-low performance claim.
  if(!sampleAdequate)for(const key of ['p50','p95','p99','onePercentLowFps'])summary[key]=null;
  const offsets=trace.frames.map(frame=>shuttle.offset(frame.position?.split(',').map(Number))).filter(Number.isFinite);
  for(const frame of trace.frames){
    const width=frame.sceneBufferWidth??frame.bufferWidth,height=frame.sceneBufferHeight??frame.bufferHeight;
    const key=[width,height,frame.renderPath,frame.scenePixelRatio,frame.motionSamples,frame.canvasSamples,frame.motionSupported].join(':');
    if(!buffers.has(key))buffers.set(key,{width,height,pixels:width*height,renderPath:frame.renderPath,scenePixelRatio:frame.scenePixelRatio,
      motionSamples:frame.motionSamples,canvasSamples:frame.canvasSamples,motionSupported:frame.motionSupported,
      motionUnsupportedReason:frame.motionUnsupportedReason,frames:0});buffers.get(key).frames++;
    const canvasWidth=frame.canvasWidth??frame.bufferWidth,canvasHeight=frame.canvasHeight??frame.bufferHeight,canvasKey=canvasWidth+'×'+canvasHeight;
    if(!canvasBuffers.has(canvasKey))canvasBuffers.set(canvasKey,{width:canvasWidth,height:canvasHeight,pixels:canvasWidth*canvasHeight,frames:0});canvasBuffers.get(canvasKey).frames++;
  }
  return {summary,sampleAdequate,motionBuffers:[...buffers.values()].sort((a,b)=>b.frames-a.frames),canvasBuffers:[...canvasBuffers.values()].sort((a,b)=>b.frames-a.frames),uniquePoses:uniquePoses.size,
    rendererThroughput:{frames:renderedFrames,elapsedMs:trace.elapsedMs,framesPerSecond:trace.elapsedMs>0?renderedFrames*1000/trace.elapsedMs:0,source:'public-rendered-frame-counter'},
    rafDeliveryHz:sampleAdequate&&summary.mean?1000/summary.mean:null,routeOffsetsM:offsets.length?{minimum:Math.min(...offsets),maximum:Math.max(...offsets)}:null,
    longTasks:{count:trace.longTasks.length,totalMs:trace.longTasks.reduce((s,e)=>s+e.duration,0),maxMs:Math.max(0,...trace.longTasks.map(e=>e.duration))}};
}
function checkCandidateMotionTarget(run){
  const prefix=run.case+'/'+run.route,checks=run.motionTargetChecks={status:'failed',supported:run.duringMotion.motionSupported,
    movingPath:run.duringMotion.renderPath,restingPath:run.after.renderPath,
    unsupportedReason:run.duringMotion.motionUnsupportedReason,sceneBuffers:run.motionBuffers,canvasBuffers:run.canvasBuffers};
  assert.equal(typeof checks.supported,'boolean',`${prefix}: public motionSupported capability is missing`);
  if(!checks.supported){
    assert.notEqual(checks.movingPath,'motion-target',`${prefix}: unsupported hardware reported an active motion target`);
    checks.status='unsupported-fallback';return checks;
  }
  assert.equal(checks.movingPath,'motion-target',`${prefix}: supported moving rendering did not use its scene target`);
  assert.ok(run.trace.frames.every(frame=>frame.motionSupported===true&&frame.renderPath==='motion-target'),`${prefix}: a measured moving frame bypassed the supported scene target`);
  const initial=run.before.viewport,canvas=[initial.canvasWidth,initial.canvasHeight];
  // A fast device need not change adaptive levels. Whenever levels do change,
  // all warmup/capture samples must still retain this same display backing.
  for(const sample of [...run.warmup.frames,...run.trace.frames,run.duringMotion.viewport,run.after.viewport])
    assert.deepEqual([sample.canvasWidth,sample.canvasHeight],canvas,`${prefix}: moving adaptation resized the display canvas`);
  assert.equal(run.after.renderPath,run.before.renderPath,`${prefix}: settling did not restore the original rendering path`);
  assert.notEqual(run.after.renderPath,'motion-target',`${prefix}: the motion target remained active after settling`);
  assert.deepEqual([run.after.sceneBufferWidth,run.after.sceneBufferHeight],[run.before.sceneBufferWidth,run.before.sceneBufferHeight],`${prefix}: settling did not restore the full scene buffer`);
  assert.equal(run.after.scenePixelRatio,run.before.scenePixelRatio,`${prefix}: settling did not restore the full scene scale`);
  assert.equal(run.after.sceneOptimization?.vegetation?.compacted,false,`${prefix}: settled scene retained moving vegetation compaction`);
  checks.status='passed';return checks;
}
async function capture(page,caseId,route){
  const before=await info(page);assert.equal(before.pose.fov,70);assert.equal(await page.locator('#showDimensions').isChecked(),true);
  await page.locator('#scene-host canvas').focus();
  const run={case:caseId,route,status:'running',before},captures={};let shuttle,activeTrace=null,movingInfo=null,partial=null;report.runs.push(run);await save();
  try{
    run.initialization=await waitForInitializationGpu(page);await save();
    assert.equal(run.initialization.status,'passed',`${caseId}/${route}: initialization GPU readiness ${run.initialization.status} after ${Math.round(run.initialization.elapsedMs)} ms`);
    run.before=await info(page);shuttle=continuousShuttle(page,run.before.pose);
    activeTrace='warmup';captures.warmup=await traceNavigation(page,shuttle,{minimumMs:4000,maximumMs:warmupLimitMs,requireStableBuffer:true,startPosition:run.before.pose.position});
    activeTrace='trace';captures.trace=await traceNavigation(page,shuttle,{minimumMs:duration,maximumMs:captureLimitMs});activeTrace=null;
    // Keep the moving diagnostics from before keyup; do not read them after
    // restoring the idle target or transfer the raw traces before stopping.
    movingInfo=await info(page,{handle:true});
  }catch(error){run.status='failed';run.failure=error.message;throw error;}
  finally{
    try{
      if(activeTrace)partial=await snapshotTrace(page,{stop:true,handle:true});
    }finally{await shuttle?.stop();}
    try{
      for(const [key,capture]of Object.entries(captures))run[key]={...await capture.handle.jsonValue(),completion:capture.completion};
      if(partial){const trace=await partial.jsonValue();if(trace)run[activeTrace]=trace;}
      if(movingInfo)run.duringMotion=await movingInfo.jsonValue();
      if(run.trace)Object.assign(run,traceSummary(run.trace,shuttle));
    }finally{
      try{await Promise.all([...Object.values(captures).map(c=>c.handle),movingInfo,partial].filter(Boolean).map(handle=>handle.dispose()));}
      finally{await save();}
    }
  }
  try{
    const control=caseId==='baseline-1.39';
    const activePoses=new Set([...run.warmup.frames,...run.trace.frames].map(frame=>frame.position).filter(Boolean));
    run.navigationVerified=(control?activePoses.size:run.uniquePoses)>=3&&run.rendererThroughput.frames>0;
    assert.ok(run.navigationVerified,`${caseId}/${route}: real rendered navigation could not be verified`);
    if(!run.sampleAdequate){
      run.sampleLimitation=`${captureLimitMs} ms cap reached before ${minimumSamples} RAF and rendered frames (${run.summary.samples} RAF / ${run.rendererThroughput.frames} rendered)`;
      if(control)run.status='sample-limited-control';
      else{run.status='failed';run.failure=run.sampleLimitation;report.failures.push({case:caseId,route,stage:'sample-adequacy',message:run.failure});}
    }else run.status='passed';
    await settled(page,route==='living'?'ground':'garden');run.after=await info(page);await save();
    if(!control){checkCandidateMotionTarget(run);await save();}
    const name=caseId+'-'+route+'.png';await page.locator('#scene-host').screenshot({path:path.join(output,name),scale:'css',animations:'disabled'});run.screenshot=name;
  }catch(error){run.status='failed';run.failure=error.message;throw error;}
  finally{await save();}
  console.log('WALK_PERFORMANCE '+JSON.stringify({case:caseId,route,status:run.status,sampleAdequate:run.sampleAdequate,...run.summary,rendererThroughput:run.rendererThroughput,motionBuffers:run.motionBuffers,canvasBuffers:run.canvasBuffers,motionTargetChecks:run.motionTargetChecks,routeOffsetsM:run.routeOffsetsM,warmup:run.warmup.completion,capture:run.trace.completion,idleBuffer:run.after.viewport,adaptive:run.after.adaptiveQuality}));
}
function compareRuns(route,baseline,candidate,current){
  const complete=[baseline,candidate,current].every(run=>run?.summary&&run.before?.pose&&run.rendererThroughput);
  if(!complete)return {route,status:'incomplete',regression:{enforced:report.capturePolicy.regressionEnforced,legacyPass:false,currentPass:false},reason:'One or more routes failed before usable navigation evidence was captured.'};
  const adequateControl=baseline.sampleAdequate&&baseline.navigationVerified;
  const limitedControl=baseline.status==='sample-limited-control'&&baseline.navigationVerified&&
    baseline.trace.completion.reason==='time-cap'&&baseline.rendererThroughput.frames<minimumSamples;
  const candidates=[candidate,current],adequateCandidates=candidates.map(run=>run.sampleAdequate&&run.navigationVerified);
  const pacedCandidates=candidates.some(run=>run.duringMotion?.gpuSubmission?.enabled||run.duringMotion?.gpuSubmission?.deferredAttempts>0);
  const comparableTails=adequateControl&&adequateCandidates.every(Boolean)&&!pacedCandidates;
  const p95LimitMs=adequateControl?baseline.summary.p95*1.15+5:null;
  // When the old control cannot deliver even 32 renderer frames in a minute,
  // its four-or-five intervals cannot define a useful p95 gate. Require each
  // adequately sampled candidate to beat the higher rate the control would
  // have needed to qualify, rather than comparing against its sparse p95.
  // This establishes observed direction only, not a statistical speedup bound.
  const throughputFloorFps=limitedControl?minimumSamples*1000/baseline.rendererThroughput.elapsedMs:null;
  // Responsive deferred RAFs must not manufacture a performance pass. Retain
  // the existing RAF p95 gate and additionally bound actual renderer throughput
  // with the same 15% + 5 ms allowance expressed as a mean-frame period.
  const pairedRendererFloorFps=adequateControl?1000/(1000/baseline.rendererThroughput.framesPerSecond*1.15+5):null;
  const passes=candidates.map((run,i)=>Boolean(adequateCandidates[i]&&(adequateControl?run.summary.p95<=p95LimitMs&&run.rendererThroughput.framesPerSecond>=pairedRendererFloorFps:
    limitedControl?run.rendererThroughput.framesPerSecond>throughputFloorFps:false)));
  return {route,status:adequateControl?'sample-adequate-comparison':limitedControl?'sample-limited-control-directional-comparison':'unusable-control',
    baseline:baseline.summary,candidateLegacy:candidate.summary,candidateCurrent:current.summary,
    sampleAdequacy:{baseline:baseline.sampleAdequate,candidateLegacy:candidate.sampleAdequate,candidateCurrent:current.sampleAdequate},
    meanFrameTimeReductionPercent:comparableTails?100*(1-candidate.summary.mean/baseline.summary.mean):null,
    p95ReductionPercent:comparableTails?100*(1-candidate.summary.p95/baseline.summary.p95):null,
    onePercentLowFpsChangePercent:comparableTails?100*(candidate.summary.onePercentLowFps/baseline.summary.onePercentLowFps-1):null,
    initialPoseDeltaM:Math.hypot(...candidate.before.pose.position.map((v,i)=>v-baseline.before.pose.position[i])),
    initialYawDelta:Math.abs(candidate.before.pose.yaw-baseline.before.pose.yaw),
    baselineMotionBuffers:baseline.motionBuffers,candidateMotionBuffers:candidate.motionBuffers,currentMotionBuffers:current.motionBuffers,
    baselineCanvasBuffers:baseline.canvasBuffers,candidateCanvasBuffers:candidate.canvasBuffers,currentCanvasBuffers:current.canvasBuffers,
    routeOffsetsM:{baseline:baseline.routeOffsetsM,candidateLegacy:candidate.routeOffsetsM,candidateCurrent:current.routeOffsetsM},
    observedRendererThroughput:{baseline:baseline.rendererThroughput,candidateLegacy:candidate.rendererThroughput,candidateCurrent:current.rendererThroughput},
    rafInterpretation:pacedCandidates?'Deferred callbacks remain in RAF statistics; renderer throughput is reported separately and RAF percentage reductions are withheld.':null,
    regression:{enforced:report.capturePolicy.regressionEnforced,method:adequateControl?'paired-raf-p95-and-renderer-throughput':limitedControl?'control-qualification-throughput':'unavailable',
      p95LimitMs,pairedRendererFloorFps,throughputFloorFps,legacyPass:passes[0],currentPass:passes[1],
      interpretation:limitedControl?'Adequate candidates exceed the renderer rate needed for the time-capped control to qualify; directional evidence only.':null}};
}
try{
  const baseline=await serve(baselineRoot),candidate=await serve(root);
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-dev-shm-usage']});
  report.host.chromium=browser.version();
  for(const scenario of [{id:'baseline-1.39',url:baseline,layout:'legacy',equipment:false},{id:'candidate-legacy',url:candidate,layout:'legacy',equipment:false},{id:'candidate-current',url:candidate,layout:'right-media',equipment:true}]){
    const context=await browser.newContext({viewport:{width:report.viewport.width,height:report.viewport.height},deviceScaleFactor:1,reducedMotion:'reduce'}),page=await context.newPage();page.setDefaultTimeout(120000);
    page.on('pageerror',error=>report.errors.push({case:scenario.id,message:error.message}));
    const params=new URLSearchParams(hash);params.set('livingCinemaLayout',scenario.layout);params.set('showEquipmentLabels',String(scenario.equipment));
    let ready=false;
    try{
      for(const route of selectedRoutes){
        try{
          if(!ready){
            await page.goto(scenario.url+'/?site=sternicza-11#'+params,{waitUntil:'domcontentloaded'});await page.locator('#loading').waitFor({state:'hidden'});await settled(page);ready=true;
            if(!report.host.webgl)report.host.webgl=await page.locator('#scene-host canvas').evaluate((canvas,caseId)=>{const gl=canvas.getContext('webgl2')||canvas.getContext('webgl'),ext=gl?.getExtension('WEBGL_debug_renderer_info');return {renderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl?.getParameter(gl.RENDERER),vendor:ext?gl.getParameter(ext.UNMASKED_VENDOR_WEBGL):gl?.getParameter(gl.VENDOR),canvasSamples:gl?.getParameter(gl.SAMPLES),sampleCountContext:caseId+'-idle-default-framebuffer'};},scenario.id);
          }
          if(route==='living')await enterLiving(page);
          else{
            // The combined sequence keeps the living-room heading when it
            // enters the garden. Reproduce that public camera setup in a
            // garden-only job instead of silently changing the measured view.
            if(!selectedRoutes.includes('living'))await enterLiving(page);
            await page.locator('#walk-location').selectOption('garden');await page.locator('#walk-start').click();await settled(page,'garden');
          }
          if(await page.locator('#viewer-fullscreen').getAttribute('aria-pressed')!=='true')await page.locator('#viewer-fullscreen').click();await settled(page,route==='living'?'ground':'garden');
          await capture(page,scenario.id,route);
        }catch(error){
          let run=report.runs.find(run=>run.case===scenario.id&&run.route===route);
          if(!run){run={case:scenario.id,route};report.runs.push(run);}run.status='failed';run.failure=error.message;
          report.failures.push({case:scenario.id,route,stage:run.initialization&&run.initialization.status!=='passed'?'initialization-gpu-readiness':run.trace?'capture-or-review':'setup',message:error.message});
          await save();console.error('WALK_ROUTE_FAILED '+JSON.stringify({case:scenario.id,route,message:error.message}));
          // A failed route must not prevent independent evidence from being
          // collected. Reload before the next route if navigation/setup broke.
          ready=false;
        }
      }
    }finally{await context.close();}
  }
  for(const route of selectedRoutes){
    const baseline=report.runs.find(r=>r.case==='baseline-1.39'&&r.route===route),candidate=report.runs.find(r=>r.case==='candidate-legacy'&&r.route===route),current=report.runs.find(r=>r.case==='candidate-current'&&r.route===route);
    const comparison=compareRuns(route,baseline,candidate,current);
    report.comparisons.push(comparison);await save();
    if(!(comparison.initialPoseDeltaM<.03&&comparison.initialYawDelta<.1))report.failures.push({case:'comparison',route,stage:'fixture',message:'Legacy baseline/candidate camera fixtures are missing or do not match.'});
    if(comparison.regression.enforced&&!(comparison.regression.legacyPass&&comparison.regression.currentPass))report.failures.push({case:'comparison',route,stage:'regression',message:`Candidate legacy/current failed ${comparison.regression.method||'unavailable'} acceptance; inspect sample adequacy and observed rates.`});
  }
  report.controlStatus=report.runs.filter(run=>run.case==='baseline-1.39').every(run=>run.status==='passed')?'sample-adequate':
    report.runs.some(run=>run.case==='baseline-1.39'&&run.status==='failed')?'failed':'sample-limited';
  await save();
  assert.deepEqual(report.errors,[]);assert.equal(report.failures.length,0,`${report.failures.length} walking acceptance failures; all scenario/routes were attempted and retained in browser-report.json`);report.status='passed';
}catch(error){report.status='failed';report.failure={message:error.message,stack:error.stack};process.exitCode=1;console.error(error);}
finally{await save();await browser?.close();await Promise.all(servers.map(server=>new Promise(resolve=>server.close(resolve))));}
