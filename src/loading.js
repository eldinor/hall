// The Sandbox loading-screen rhythm, driven by the Hall's startup milestones.
let progress=0;
export function nextFrame(){
 return new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
}
export async function loadingPhase(text,to){
 progress=Math.max(progress,Math.min(1,to));
 document.querySelector('#boot-phase').textContent=text;
 document.querySelector('#boot-bar').style.width=(progress*100).toFixed(1)+'%';
 document.querySelector('#loading [role="progressbar"]').setAttribute('aria-valuenow',String(Math.round(progress*100)));
 await nextFrame();
}
export async function finishLoading(){
 await loadingPhase('ready',1);
 await new Promise(resolve=>setTimeout(resolve,360));
}

// Resolve after endFrame, when the engine has submitted the first scene frame.
// An exception must stop the loop and reject startup, rather than strand the
// loader waiting for an onAfterRender notification that will never arrive.
export function startSceneRendering(scene,engine,onError){
 return new Promise((resolve,reject)=>{
  let submitted=false,failed=false;
  const completed=engine.onEndFrameObservable.addOnce(()=>{
   if(!failed){submitted=true;resolve()}
  });
  const render=()=>{
   try{scene.render()}
   catch(error){
    failed=true;
    engine.stopRenderLoop(render);
    engine.onEndFrameObservable.remove(completed);
    if(submitted)onError(error);else reject(error);
   }
  };
  engine.runRenderLoop(render);
 });
}
