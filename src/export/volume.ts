import { densityGrid, GRID } from '../core/cloud';
import type { VolumetricLayer } from '../core/layers';
import { rgbaToPngBlob } from './exporter';

// Authoring coordinates are right-handed. PNG row 0 samples the highest Y cell.
export async function slices(layer:VolumetricLayer,index:number,signal:AbortSignal,
  add:(file:string,bytes:Uint8Array)=>string){
  const grid=densityGrid(layer);
  const images:string[]=[];
  const pixels=new Uint8Array(GRID*GRID*4);
  const totals:number[]=[];
  const projection=new Uint32Array(GRID*GRID);
  let peak=0;
  for(let z=0;z<GRID;z++){
    signal.throwIfAborted();
    let sum=0;
    for(let i=0;i<GRID*GRID;i++){
      const value=grid[z*GRID*GRID+i];
      pixels.fill(value,4*i,4*i+3);
      sum+=value;
      peak=Math.max(peak,value);
      projection[i]+=value;
    }
    const blob=await rgbaToPngBlob(pixels,GRID,GRID);
    images.push(add('volume-'+index+'-'+String(z).padStart(3,'0')+'.png',new Uint8Array(await blob.arrayBuffer())));
    totals.push(sum);
  }
  return {layer:index,images,totals,peak,projection:Array.from(projection),dimensions:[GRID,GRID,GRID],
    bounds:[[-1,-1,-1],[1,1,1]],rollDegrees:layer.roll??0,spacing:2/GRID,densityScale:layer.density,
    sampling:'cell centers, linear R8, no sRGB, +X right, +Y up, increasing Z slices, zero outside bounds',
    purpose:'Base density only. Replace the aligned gas and dust together. Apply lighting and directional detail in the consumer.'};
}
