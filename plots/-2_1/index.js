import * as THREE from 'three';
const palette={night:0x101e35,navy:0x172c49,blue:0x366c8c,ivory:0xe5eef2,gold:0xf5ca78,teal:0x61d4cd,grass:0x46645e};
let root, scope, planets, orbitGroups, sun, quizIndex=0, discovered=0;
const planetData=[
 ['Mercury',4.5,.42,0xb3aaa0,4.15,'Smallest planet, nearest the Sun.'],
 ['Venus',7,.68,0xdeb17c,3.05,'A thick atmosphere traps intense heat.'],
 ['Earth',9.6,.75,0x4a9fe3,2.18,'Our home, with water and life.'],
 ['Mars',12.4,.54,0xd76944,1.72,'Iron oxide gives Mars its red color.'],
 ['Jupiter',16.2,1.75,0xd8b189,0.8,'The largest planet.'],
 ['Saturn',20.4,1.46,0xf0d08b,.54,'Its bright rings contain ice and rock.'],
 ['Uranus',24.0,.98,0x79d1d2,.36,'An ice giant rotating on its side.'],
 ['Neptune',27.4,.91,0x356bd5,.27,'A distant blue world with powerful winds.']
];
function mat(color,emissive=0,metalness=.05) {return new THREE.MeshStandardMaterial({color,emissive,roughness:.65,metalness});}
function mesh(name,geom,material,x,y,z,parent=root,pass=false) {
 const m=new THREE.Mesh(geom,material);m.name=name;m.position.set(x,y,z);if(pass)m.userData.collision='passable';parent.add(m);return m;
}
function box(name,w,h,d,x,y,z,color,parent=root,pass=false){return mesh(name,new THREE.BoxGeometry(w,h,d),mat(color),x,y,z,parent,pass);}
function cylinder(name,r1,r2,h,x,y,z,color,parent=root,segments=48,pass=false){return mesh(name,new THREE.CylinderGeometry(r1,r2,h,segments),mat(color),x,y,z,parent,pass);}
function sphere(name,r,x,y,z,color,parent=root,glow=0,pass=true){return mesh(name,new THREE.SphereGeometry(r,24,16),mat(color,glow),x,y,z,parent,pass);}
function ring(name,r,width,x,y,z,color,parent=root,glow=0){let m=mesh(name,new THREE.RingGeometry(r-width/2,r+width/2,96),new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide}),x,y,z,parent,true);m.rotation.x=-Math.PI/2;return m;}
function rod(name,a,b,r,color,parent=root){let p=new THREE.Vector3(...a),q=new THREE.Vector3(...b),v=q.clone().sub(p);let m=mesh(name,new THREE.CylinderGeometry(r,r,v.length(),10),mat(color),...p.clone().add(q).multiplyScalar(.5).toArray(),parent);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize());return m;}
export function build(world){
 root=new THREE.Group();root.name='CG Observatory'; planets=[];orbitGroups=[];quizIndex=0;discovered=0;
 box('Foundation',98,.25,98,0,.125,0,palette.grass);
 // Wide axial promenade from south plot entrance.
 box('Main promenade',7,.22,37,0,.36,29,0xa7aeb2);
 for(const s of [-1,1]){
  box('Path accent',.22,.1,37,s*3.15,.52,29,palette.gold);
  for(let z=12;z<=44;z+=8){
   cylinder('Lantern post',.18,.25,2.1,s*4.3,1.3,z,palette.navy);
   sphere('Warm lantern',.38,s*4.3,2.68,z,palette.gold,root,0x98622b);
  }
 }
 // Main telescope pavilion: an open dome, with columns and a broad stair.
 cylinder('Basalt base',17,18,.5,0,.5,-18,palette.night);
 cylinder('Raised observatory deck',15,15,2.7,0,1.85,-18,palette.navy);
 cylinder('Deck stone',15.5,15.5,.30,0,3.35,-18,palette.ivory);
 ring('Brass deck inlay',13.5,.27,0,3.51,-18,palette.gold);
 // steps climb from front; <= .5 m each.
 for(let i=0;i<7;i++){
   let h=.5*(i+1);
   box('Wide step '+i,8,h,1.07,0,.25+h/2,4-i*1.04,palette.ivory);
 }
 box('Landing',8,3.5,2.8,0,2.00,-3,palette.ivory);
 // Curved support columns leaving the front wide open.
 for(let i=0;i<10;i++){
  let ang=2*Math.PI*i/12+Math.PI/6;
  if(Math.sin(ang)>.90)continue;
  let x=12.8*Math.cos(ang),z=-18+12.8*Math.sin(ang);
  cylinder('Pavilion column '+i,.45,.55,7.0,x,7.0,z,palette.ivory);
  cylinder('Column cap '+i,.75,.75,.3,x,10.55,z,palette.gold);
 }
 const baseRing=mesh('Continuous dome support hoop',new THREE.TorusGeometry(12.8,.22,12,96),mat(palette.teal),0,10.7,-18);baseRing.rotation.x=Math.PI/2;
 // skeletal dome ribs, an opening remains above the telescope.
 for(let i=0;i<9;i++){
  let a=i*2*Math.PI/9;
  for(let j=0;j<8;j++){
   let b=j*Math.PI/18,c=(j+1)*Math.PI/18;
   rod('Dome rib',[12.8*Math.cos(b)*Math.cos(a),10.7+12.8*Math.sin(b),-18+12.8*Math.cos(b)*Math.sin(a)],[12.8*Math.cos(c)*Math.cos(a),10.7+12.8*Math.sin(c),-18+12.8*Math.cos(c)*Math.sin(a)],.16,palette.teal);
  }
 }
 let crown=mesh('Dome crown',new THREE.TorusGeometry(2.25,.16,12,48),mat(palette.gold),0,23.35,-18);crown.rotation.x=Math.PI/2;
 // Telescope on a metal mount, tilts slowly. 
 cylinder('Telescope pedestal',1.6,2.1,1.2,0,4.05,-18,palette.night);
 cylinder('Azimuth mount',.95,1.1,1.8,0,5.55,-18,palette.gold);
 scope=new THREE.Group();scope.position.set(0,7.4,-18);scope.rotation.z=-.63;root.add(scope);
 cylinder('Telescope optical tube',1.2,1.2,8.4,0,0,0,palette.ivory,scope);
 cylinder('Telescope forward rim',1.42,1.42,.55,0,4.2,0,palette.navy,scope);
 cylinder('Telescope glass',1.16,1.16,.12,0,4.52,0,0x377c96,scope);
 cylinder('Eyepiece',.54,.45,1.1,0,-4.58,0,palette.gold,scope);
 // Orrery on an open eastern terrace.
 cylinder('Orrery terrace',24.8,24.8,.39,15,.45,22,palette.night); // reaches bounds at x 41.8,z47.8
 ring('Outer terrace trim',24.0,.30,15,.67,22,palette.teal);
 sun=sphere('The Sun',2.1,15,3.0,22,0xffb545,root,0xd4670c);
 for(let i=0;i<planetData.length;i++){
  let [name,r,size,color,speed]=planetData[i];
  ring(name+' orbital path',r*.84,.10,15,.68,22,i===2?palette.teal:0x768994);
  let g=new THREE.Group();g.name=name+' orbit';g.position.set(15,3.0,22);g.rotation.y=i*.8+.3;root.add(g);
  let p=sphere(name,size,r*.84,0,0,color,g,0,true);
  if(name==='Earth'){sphere('Earth moon',.2,r*.84+.95,.35,0,0xdcd8d3,g);}
  if(name==='Saturn'){let rr=mesh('Saturn rings',new THREE.RingGeometry(1.8,2.55,48),new THREE.MeshBasicMaterial({color:0xd9c8a3,side:THREE.DoubleSide}),r*.84,0,0,g,true);rr.rotation.x=Math.PI/2-.27;}
  planets.push(p);orbitGroups.push(g);
 }
 // West viewing garden with a constellation sculpture and seating.
 box('Viewing garden deck',22,.27,18,-34,.40,23,palette.navy);
 for(let i=0;i<3;i++){box('Bench seat',5,.3,1.25,-40+5*i,.92,30,palette.ivory);box('Bench plinth',4.4,.6,.8,-40+5*i,.48,30,palette.blue);}
 const stars=[[-43,3.5,16],[-39,6,16],[-34,8.7,16],[-29,7.1,16],[-25,4.4,16],[-34,3.1,16]];
 for(let i=0;i<stars.length;i++){let [x,y,z]=stars[i];sphere('Constellation star '+i,.4,x,y,z,palette.gold,root,0x9a681b);rod('Star stand',[x,.55,z],[x,y-.4,z],.055,palette.blue);if(i)rod('Constellation connection',stars[i-1],stars[i],.06,palette.teal);}
 rod('Constellation cross link',stars[5],stars[2],.055,palette.teal);
 // Lantern plaza has four stone benches and trees away from walkway.
 for(let i=0;i<4;i++){
  let x=-42+i*9,z=-39;
  cylinder('Tree trunk',.24,.35,3,x,1.75,z,0x6f5348,root,10);
  sphere('Tree foliage',2,x,4.0,z,0x305e57,root,0);
 }
 return root;
}
export function update(t,dt){
 if(!root)return;
 scope.rotation.z=-.63+.09*Math.sin(t*.24);
 scope.rotation.y=t*.12;
 for(let i=0;i<orbitGroups.length;i++)orbitGroups[i].rotation.y=i*.8+.3+t*.045*planetData[i][4];
 sun.scale.setScalar(1+.025*Math.sin(t*1.8));
}
export function onClick(x,y,z){
 if(Math.hypot(x,z+18)<15)scope.rotation.y+=Math.PI/5;
}
export function play(player,dt){
 if(!root)return {};
 if(player.pressed.includes('Next planet'))quizIndex=(quizIndex+1)%planetData.length;
 if(player.pressed.includes('Discover')){
  let p=planetData[quizIndex];discovered|=(1<<quizIndex);
  return {actions:['Next planet','Discover'],status:p[0]+': '+p[5]};
 }
 let p=planetData[quizIndex],count=0;
 for(let i=0;i<8;i++)if(discovered&(1<<i))count++;
 return {actions:['Next planet','Discover'],status:'Choose '+p[0]+' • '+count+'/8 discovered. Press Discover for a fact.'};
}
