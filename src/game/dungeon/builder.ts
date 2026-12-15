import type * as Phaser from 'phaser';
import {TILE} from '../config';
import {Rng} from '../rng';
import type {Dungeon} from './generator';

export interface BuiltDungeon {destroy:()=>void}

/** Bake the terrain, parapets, lighting and inlaid stone once per chamber.
 * Freestanding columns keep their own foot depth for moving actors. */
export function buildDungeon(scene:Phaser.Scene,d:Dungeon):BuiltDungeon{
 const {width:w,height:h,floor}=d;
 const rng=new Rng(d.seed);
 const texture=scene.textures.createCanvas('arena',w*TILE,h*TILE)!;
 const g=texture.getContext();
 g.imageSmoothingEnabled=false;
 const source=scene.textures.get('tiles_terrain').getSourceImage() as HTMLImageElement;
 const tile=(id:number,x:number,y:number)=>g.drawImage(source,(id%36)*32,Math.floor(id/36)*32,32,32,x,y,32,32);
 const palette=[
 {wash:'#24132399',rim:'#b58455',light:'#ffad49',inlay:'#eac48b'},
 {wash:'#122139bb',rim:'#607e9b',light:'#56efee',inlay:'#aae9e7'},
 {wash:'#1b0926d4',rim:'#815797',light:'#c273ff',inlay:'#deb4ff'}
 ][floor-1];
 const pillars=d.rooms.flatMap(r=>r.obstacles.filter(o=>o.kind==='pillar'));
 const base=d.walkable.slice();
 for(const o of pillars)base[o.y*w+o.x]=1;
 for(const door of d.secretDoors)for(const p of door.tiles)base[p.y*w+p.x]=1;
 // First pass creates a continuous silhouette behind the entire walkable surface.
 for(let i=0;i<base.length;i++){
 if(!base[i])continue;
 const x=i%w*32,y=Math.floor(i/w)*32;
 for(const offset of [-w,-1,1,w]){
 if(base[i+offset])continue;
 const a=x+(offset===1?32:offset===-1?-32:0),b=y+(offset===w?32:offset===-w?-32:0);
 g.fillStyle='#211a2b';g.fillRect(a,b,32,44);
 tile(329,a,b);g.fillStyle=palette.wash;g.fillRect(a,b,32,32);
 g.fillStyle='#140f20aa';g.fillRect(a,b+6,32,26);
 g.strokeStyle=palette.rim;g.strokeRect(a+.5,b+.5,31,6);
 if(offset===-w){g.fillStyle='#181123a0';g.fillRect(a,b+26,32,6)}
 }
 }
 const path=new Path2D();
 for(let i=0;i<base.length;i++){
 if(!base[i])continue;
 const x=i%w,y=Math.floor(i/w);
 const edge=!base[i-w]||!base[i+w]||!base[i-1]||!base[i+1];
 const grass=floor===1&&edge&&Math.abs(x-13)>5;
 tile(grass?rng.pick([198,199,200,234,235]):rng.pick([455,456,457,491,492,493,494]),x*32,y*32);
 if(edge&&rng.chance(.35))tile(rng.pick([451,452,453]),x*32,y*32);
 path.rect(x*32,y*32,32,32);
 }
 g.save();g.clip(path);
 g.fillStyle=palette.wash;g.fillRect(0,0,w*32,h*32);
 const cx=432,cy=336;
 const shade=g.createRadialGradient(cx,cy,85,cx,cy,385);
 shade.addColorStop(0,'#11081c00');shade.addColorStop(1,'#0c071abe');
 g.fillStyle=shade;g.fillRect(0,0,w*32,h*32);
 g.strokeStyle=palette.inlay;
 g.globalAlpha=.22;
 for(const r of [86,91,123,127]){
 g.beginPath();g.arc(cx,cy,r,0,Math.PI*2);g.stroke();
 }
 g.save();g.translate(cx,cy);
 for(let j=0;j<16;j++){
 g.rotate(Math.PI/8);
 g.beginPath();g.moveTo(0,93);g.lineTo(4,106);g.lineTo(0,121);g.lineTo(-4,106);g.closePath();g.stroke();
 if(j%4===0)g.strokeRect(-38,127,76,280);
 }
 g.rotate(Math.PI/4);g.strokeRect(-58,-58,116,116);g.rotate(Math.PI/4);g.strokeRect(-58,-58,116,116);
 g.restore();
 for(const o of pillars){
 g.fillStyle='#0c061b';g.beginPath();g.ellipse(o.x*32+17,o.y*32+26,25,13,0,0,Math.PI*2);g.fill();
 }
 g.globalAlpha=.6;
 for(const p of d.rooms[0].props){
 if(!['torch','brazier','altar','arch'].includes(p.kind))continue;
 const x=p.x*32+16,y=p.y*32+16;
 const glow=g.createRadialGradient(x,y,0,x,y,108);glow.addColorStop(0,palette.light);glow.addColorStop(1,palette.light+'00');
 g.fillStyle=glow;g.fillRect(x-108,y-108,216,216);
 }
 g.restore();
 texture.refresh();
 const layer=scene.add.image(0,0,'arena').setOrigin(0).setDepth(-100);
 const columns=pillars.map(o=>{
 const x=o.x*32,y=o.y*32;
 const column=scene.add.graphics().setPosition(x,y).setDepth(y+31);
 column.fillStyle(0x1b1425);column.fillRect(0,-24,32,56);
 const rim=parseInt(palette.rim.slice(1),16);
 for(const [top,height,opacity] of [[-21,48,.36],[21,9,.6],[-23,11,.8],[-30,10,1]]){
 column.fillStyle(rim,opacity);column.fillRect(1,top,30,height);
 column.lineStyle(1,0x201529);column.strokeRect(1,top,30,height);
 }
 column.fillStyle(0xffffff,.17);column.fillRect(5,-11,4,31);
 column.fillStyle(0x10081f,.34);column.fillRect(21,-11,9,31);
 column.lineStyle(1,rim);column.strokeRect(4,18,24,3);
 return column;
 });
 return {destroy(){layer.destroy();columns.forEach(o=>o.destroy());scene.textures.remove('arena')}};
}
