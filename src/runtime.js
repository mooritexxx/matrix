import variant from "@jitl/quickjs-wasmfile-release-sync";
import { newQuickJSWASMModuleFromVariant } from "quickjs-emscripten-core";

// This adapter and the plot both live in the guest. Treat every byte of their output as untrusted.
const adapter = `
import * as plot from 'plot'
const root=plot.build()
const parts=[]
root.traverse(o=>{
 if(o.isMesh||o.isLine||o.isPoints)parts.push(o)
 else if(!o.isGroup&&!o.isScene&&o.type!=='Object3D')throw Error('Unsupported object: '+o.type)
})
function shape(o){
 const g=o.geometry,m=o.material
 if(!m||m.isShaderMaterial||Array.isArray(m)||o.isInstancedMesh||o.isSkinnedMesh)throw Error('Use a single standard material per mesh')
 return {kind:o.isPoints?'points':o.isLineSegments?'segments':o.isLineLoop?'loop':o.isLine?'line':'mesh',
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
globalThis.initial=()=>JSON.stringify({live:typeof plot.update==='function',parts:parts.map(shape),frame:frame()})
globalThis.step=(t,d,click)=>{
 if(click&&typeof plot.onClick==='function')plot.onClick(...click)
 plot.update(t,d)
 return JSON.stringify(frame())
}
`;

export async function sandbox(three, source) {
  const wasm = await newQuickJSWASMModuleFromVariant(variant);
  const vm = wasm.newContext();
  const rt = vm.runtime;
  rt.setMemoryLimit(48 * 1024 * 1024);
  rt.setMaxStackSize(512 * 1024);
  let until = Date.now() + 3500;
  rt.setInterruptHandler(() => Date.now() > until);
  rt.setModuleLoader((name) => {
    if (name === "three") return three;
    if (name === "plot") return source;
    throw Error("Only imports from three are supported");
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
      tick(t, d, click = null) {
        until = Date.now() + 60;
        return evaluate(
          "step(" +
            JSON.stringify(t) +
            "," +
            JSON.stringify(d) +
            "," +
            JSON.stringify(click) +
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
