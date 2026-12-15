import variant from "@jitl/quickjs-wasmfile-release-sync";
import { newQuickJSWASMModuleFromVariant } from "quickjs-emscripten-core";

// This adapter and the plot both live in the guest. Treat every byte of their output as untrusted.
const adapter = `
import * as plot from 'index.js'
import world from 'world'
const root=plot.build(world)
const lights=[]
globalThis.advance=()=>JSON.stringify(typeof plot.advance==='function'?plot.advance(world):null)
const parts=[]
root.traverse(o=>{
 if(o.isMesh||o.isLine||o.isPoints)parts.push(o)
 else if(o.isPointLight)lights.push(o)
 else if(!o.isGroup&&!o.isScene&&o.type!=='Object3D')throw Error('Unsupported object: '+o.type)
})
function shape(o){
 const g=o.geometry,m=o.material
 if(!m||m.isShaderMaterial||Array.isArray(m)||o.isSkinnedMesh)throw Error('Use a single standard material per mesh')
 const tex=m.map
 if(tex&&!tex.isDataTexture)throw Error('Use DataTexture or import a PNG')
 const owner=o.name||o.parent?.name
 if(o.isMesh&&o.userData.collision!==undefined&&!['solid','passable'].includes(o.userData.collision))
   throw Error('Invalid collision on '+String(owner||g.type).slice(0,48)+' (#'+parts.indexOf(o)+'). Use "solid" or "passable", or omit collision.')
 return {
 label:((owner?String(owner).slice(0,48)+' / ':'')+g.type).slice(0,84),
 instances:o.isInstancedMesh?Array.from(o.instanceMatrix.array.slice(0,o.count*16)):null,
 instanceColors:o.instanceColor?Array.from(o.instanceColor.array.slice(0,o.count*3)):null,
 texture:tex?{rgba:Array.from(tex.image.data),width:tex.image.width,height:tex.image.height,flip:!!tex.flipY,uv:Array.from(g.attributes.uv.array)}:null,
 walkAction:o.userData.walkAction,
 dynamic:o.userData.dynamic===true,
 collision:o.isMesh?o.userData.collision:undefined,
 kind:o.isPoints?'points':o.isLineSegments?'segments':o.isLineLoop?'loop':o.isLine?'line':'mesh',
 positions:Array.from(g.attributes.position.array),indices:g.index?Array.from(g.index.array):null,
 normals:g.attributes.normal?Array.from(g.attributes.normal.array):null,
 colors:m.vertexColors&&g.attributes.color?Array.from(g.attributes.color.array):null,
 flat:!!m.flatShading,basic:!!m.isMeshBasicMaterial,wire:!!m.wireframe,
 roughness:m.roughness??1,metalness:m.metalness??0,size:m.size??1,
 emissive:m.emissive?.toArray()??[0,0,0]}
}
function frame(){
 root.updateMatrixWorld(true)
 return parts.map(o=>{
 let visible=true
 for(let p=o;p;p=p.parent)visible=visible&&p.visible
 return [ ...o.matrixWorld.elements,...o.material.color.toArray(),o.material.opacity,visible?1:0 ]
 })
}
globalThis.initial=()=>JSON.stringify({live:typeof plot.update==='function'||typeof plot.onVisit==='function',game:typeof plot.play==='function'||undefined,parts:parts.map(shape),frame:frame(),clickTone:plot.clickTone,persistent:typeof plot.advance==='function',
 lights:lights.map(o=>[...o.matrixWorld.elements.slice(12,15),...o.color.toArray(),o.intensity,o.distance])})
let previousVisit
globalThis.step=(t,d,click,keys,player,visiting)=>{
 if(typeof plot.onVisit==='function' && previousVisit!==visiting)plot.onVisit(visiting)
 previousVisit=visiting
 if(typeof plot.onKeys==='function')plot.onKeys(keys)
 if(click&&typeof plot.onClick==='function')plot.onClick(...click)
 if(typeof plot.update==='function')plot.update(t,d)
 const game=player ? plot.play(player,d) ?? {} : undefined
 if(game && typeof game.then==='function')throw Error('play() must be synchronous')
 const f=frame()
 const positions=parts.some(o=>o.userData.dynamic)?parts.map(o=>o.userData.dynamic?Array.from(o.geometry.attributes.position.array):null):undefined
 return JSON.stringify(player||positions?{frame:f,positions,game}:f)
}
`;

export async function sandbox(three, source) {
  const wasm = await newQuickJSWASMModuleFromVariant(variant);
  const vm = wasm.newContext();
  const rt = vm.runtime;
  rt.setMemoryLimit(48 * 1024 * 1024);
  rt.setMaxStackSize(512 * 1024);
  let until = performance.now() + 3500;
  rt.setInterruptHandler(() => performance.now() > until);
  rt.setModuleLoader((name) => {
    if (name === "three") return three;
    if (name === "world")
      return "export default " + JSON.stringify(source.world ?? {});
    if (typeof source === "string" && name === "index.js") return source;
    if (source.modules && Object.hasOwn(source.modules, name))
      return source.modules[name];
    throw Error("Import only three and files from your plot");
  });
  function evaluate(code, module = false) {
    const r = vm.evalCode(code, module ? "adapter.js" : "tick.js", {
      type: module ? "module" : "global",
    });
    if (r.error) {
      let reason = "Guest error";
      try {
        reason = vm.getString(r.error).slice(0, 300);
      } finally {
        r.error.dispose();
      }
      if (reason.includes("InternalError: interrupted")) {
        const phase = module
          ? "module loading and build()"
          : code === "initial()"
            ? "initial scene serialization"
            : code === "advance()"
              ? "advance()"
              : "update()";
        const limit =
          module || code === "initial()"
            ? "3500 ms total setup"
            : code === "advance()"
              ? "150 ms"
              : "60 ms";
        throw Error(
          "Sandbox timeout during " +
            phase +
            " (" +
            limit +
            "). Retry on an idle machine. If repeated, reduce work in this phase.",
        );
      }
      throw Error(reason);
    }
    const h = r.value;
    try {
      if (module) return;
      if (vm.typeof(h) !== "string") throw Error("Expected serialized scene");
      const s = vm.getString(h);
      if (s.length > (code === "initial()" ? 8_000_000 : 100000))
        throw Error("Output too large");
      return JSON.parse(s);
    } finally {
      h.dispose();
    }
  }
  try {
    evaluate(adapter, true);
    const initial = evaluate("initial()");
    return {
      initial,
      advance() {
        until = performance.now() + 150;
        return evaluate("advance()");
      },
      tick(t, d, click = null, keys = [], player = null, visiting = false) {
        until = performance.now() + 60;
        return evaluate(
          "step(..." +
            JSON.stringify([t, d, click, keys, player, !!visiting]) +
            ")",
        );
      },
      dispose: () => vm.dispose(),
    };
  } catch (e) {
    vm.dispose();
    throw e;
  }
}
