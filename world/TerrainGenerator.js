import { fbm2D, ridged2D } from "../core/noise.js";
import { WORLD_CONFIG } from "../config/worldConfig.js";

/**
 * Generador de Terreno 5 × 5 km (Cordillera árida / centro-norte de Chile)
 * Incluye excavación del Rajo Abierto asimétrico con bancos de 15 m y plataformas industriales planas.
 */
export class TerrainGenerator {
  constructor(seed = WORLD_CONFIG.seed) {
    this.seed = seed;
    this.pit = WORLD_CONFIG.openPit;
  }

  sampleHeight(x, z) {
    // Base: cordón montañoso al Norte (-Z) descendiendo suavemente al valle Sur (+Z)
    let h = -22 + ((-z + 2500) / 5000) * 185;

    // Relieve natural (FBM + cordones angulosos tipo precordillera chilena)
    const macro = fbm2D(x * 0.00055, z * 0.00055, 5, 2.02, 0.5, this.seed);
    const ridge = ridged2D(x * 0.00048 + 4.1, z * 0.00048 - 2.3, 4, this.seed + 71);
    const detail = fbm2D(x * 0.0032, z * 0.0032, 3, 2.0, 0.45, this.seed + 211);
    h += macro * 135 + (ridge - 0.35) * 195 + detail * 14;

    // Cerro Gris Norte (-650, -1950) -> cota ~+360 m sobre Nivel 0
    const dPeakN = Math.hypot((x + 650) / 1050, (z + 1950) / 820);
    if (dPeakN < 1.3) h += Math.pow(1 - dPeakN / 1.3, 2) * 210;

    // Macizo Este sobre la mina subterránea (+1200, -1350) -> cobertura sólida sobre Nivel 0
    const dPeakE = Math.hypot((x - 1200) / 980, (z + 1350) / 860);
    if (dPeakE < 1.35) h += Math.pow(1 - dPeakE / 1.35, 1.8) * 185;

    // Quebrada seca cruzando sur-oeste
    const gully = Math.exp(-Math.pow((x + 1280 + Math.sin(z * 0.0014) * 220) / 160, 2));
    h -= gully * 32;

    // Suavizar zona del Barrio Industrial/Cívico (Sur) y Planta (Centro-Este)
    h = this._blendFlatPad(h, x, z, -200, 1750, 760, 560, -35, 260);  // Barrio industrial y cívico
    h = this._blendFlatPad(h, x, z, 860, 580, 920, 420, -18, 220);    // Corredor planta / correas
    h = this._blendFlatPad(h, x, z, 480, -560, 140, 120, 0, 110);     // Plaza Portal Nivel 0

    // Botadero de Estéril Oeste (-1780, +1000)
    const dDump = Math.hypot((x + 1780) / 420, (z - 1000) / 340);
    if (dDump < 1.0) {
      const steps = Math.floor((1 - dDump) * 3.5);
      h = Math.max(h, -42 + steps * 16);
    }

    // Tranque de Relaves Sureste (+1850, +1760)
    const dTail = Math.hypot((x - 1850) / 520, (z - 1760) / 380);
    if (dTail < 1.0) {
      const rim = Math.min(1, dTail / 0.72);
      const target = dTail < 0.72 ? -105 : -105 + (rim - 0.72) * 85;
      h = h * Math.max(0, dTail - 0.78) * 3.5 + target * (1 - Math.max(0, dTail - 0.78) * 3.5);
    }

    // Rajo: bancos de 15 m, fondo plano y rampa de acarreo continua.
    const {angle, nd, radius} = this.pitCoordinates(x,z);
    if (nd < 1.06) {
      const depth = this.pit.maxDepthM, bench = this.pit.benchHeightM;
      const drop = Math.min(depth, Math.max(0,(1-nd)/0.82*depth));
      const frac = (drop % bench)/bench;
      let pitY = this.pit.rimOffsetY - Math.floor(drop/bench)*bench - Math.max(0,(frac-.58)/.42)*bench;
      const road = this.pitRoadAt(angle,nd,radius);
      if (road && road.distance < 22) {
        const blend = Math.min(1, Math.max(0,(22-road.distance)/8));
        pitY = pitY*(1-blend)+road.y*blend;
      }
      const feather = Math.max(0,Math.min(1,(1.06-nd)/.06));
      h = h*(1-feather)+pitY*feather;
    }

    // Rock cover above the access ramp, separate from its driving floor.
    const portal=WORLD_CONFIG.underground.portal;
    const px=x-portal.x,pz=z-portal.z,along=(px-pz)*Math.SQRT1_2;
    if(along>.04&&along<210){
      const lateral=Math.abs(px+pz)*Math.SQRT1_2;
      const fade=Math.min(1,Math.max(0,(30-lateral)/20));
      h=Math.max(h,(7.5-.04*along)*fade);
    }

    // Calzada de acarreo entre la explanada del taller y la descarga oeste.
    if(x< -590&&x> -1670&&z>860&&z<1555){
      const t=Math.min(1,Math.max(0,((x+640)*-980+(z-1505)*-595)/(980**2+595**2)));
      const dist=Math.hypot(x+640+980*t,z-1505+595*t);
      const k=Math.min(1,Math.max(0,(48-dist)/30));
      h+=(-35+38*Math.min(1,t/.95)-h)*k*k*(3-2*k);
    }
    if(x< -1560&&x> -1680&&z>800&&z<970){
      const d=Math.hypot(x+1620,z-Math.max(860,Math.min(910,z)));
      const k=Math.min(1,Math.max(0,(52-d)/30));
      h+=(3-h)*k*k*(3-2*k);
    }
    // Smooth playable bench cuts. The volume ledger remains in ExcavationSystem.
    for(const c of this.benchCuts||[]){
      const d2=((x-c.x)**2+(z-c.z)**2)/(c.radius*1.8)**2;
      if(d2<1)h-=Math.min(2,c.radius*.42)*(1-d2)**2;
    }
    return h;
  }

  pitCoordinates(x,z) {
    const dx=x-this.pit.centerX,dz=z-this.pit.centerZ;
    const angle=Math.atan2(dz,dx), warp=1+.14*Math.sin(angle*2+.6)+.08*Math.cos(angle*3-.4);
    const radius=warp/Math.hypot(Math.cos(angle)/(this.pit.lengthX*.5),Math.sin(angle)/(this.pit.widthZ*.5));
    return {angle,nd:Math.hypot(dx,dz)/radius,radius};
  }

  pitRoadAt(angle,nd,radius) {
    let best=null;
    // Una vuelta y media, pendiente suave y ancho útil de 28 m.
    for(let k=-1;k<=2;k++){
      const t=(angle+Math.PI*2*k)/(Math.PI*3);
      if(t<-.00001||t>1.00001) continue;
      const center=1-.82*t;
      const d=Math.abs(nd-center)*radius;
      if(!best||d<best.distance) best={distance:d,y:this.pit.rimOffsetY-this.pit.maxDepthM*(t-.41*t*t)/.59,t};
    }
    return best;
  }

  getPitRoadPoints(count=360) {
    return Array.from({length:count+1},(_,i)=>{
      const t=i/count,a=t*Math.PI*3;
      const {radius}=this.pitCoordinates(this.pit.centerX+Math.cos(a),this.pit.centerZ+Math.sin(a));
      const r=radius*(1-.82*t);
      return {x:this.pit.centerX+r*Math.cos(a),z:this.pit.centerZ+r*Math.sin(a),y:this.pit.rimOffsetY-this.pit.maxDepthM*(t-.41*t*t)/.59};
    });
  }

  _blendFlatPad(currentH, x, z, cx, cz, hw, hd, targetY, feather) {
    const dx = Math.max(0, Math.abs(x - cx) - hw);
    const dz = Math.max(0, Math.abs(z - cz) - hd);
    const dist = Math.hypot(dx, dz);
    if (dist >= feather) return currentH;
    const t = dist / feather;
    const smooth = t * t * (3 - 2 * t);
    return targetY * (1 - smooth) + currentH * smooth;
  }

  sampleSlopeAndColor(x, z, h, eps = 6) {
    const hx = this.sampleHeight(x + eps, z) - h;
    const hz = this.sampleHeight(x, z + eps) - h;
    const slope = Math.hypot(hx, hz) / eps; // ~tan(angle)

    // Rajo: tonos roca expuesta, ocre/mineralizado y óxido de cobre
    const ndPit = Math.hypot((x - this.pit.centerX) / 760, (z - this.pit.centerZ) / 610);
    if (ndPit < 0.96) {
      if (ndPit < 0.45 && Math.sin(x * 0.015 + z * 0.012) > 0.1) return [0.58, 0.41, 0.27]; // Mineral oxidado/cobre
      return slope > 0.6 ? [0.44, 0.37, 0.32] : [0.56, 0.47, 0.38];
    }

    // Relaves
    const dTail = Math.hypot((x - 1850) / 480, (z - 1760) / 350);
    if (dTail < 0.72) return [0.16, 0.34, 0.44]; // Laguna aguas claras
    if (dTail < 0.96) return [0.52, 0.50, 0.46]; // Muro arenas

    // Retain bare rock inside the working pit and hard stands at plant doors.
    const pad=WORLD_CONFIG.infrastructure.some(b=>Math.abs(x-b.x)<(b.w/2||b.r)+15&&Math.abs(z-b.z)<(b.d/2||b.r)+15);
    if(!pad&&slope<.68&&h<260&&this.pitCoordinates(x,z).nd>1.065&&Math.hypot(x-480,z+560)>40){
      const patch=fbm2D(x*.004,z*.004,4,2.1,.51,this.seed+173);
      const green=Math.max(0,Math.min(1,.78+patch*1.3-slope*.52-h*.002));
      return [.54-.33*green,.46-.088*green,.32-.222*green];
    }
    // Material según pendiente y elevación (cordillera semiárida norte de Chile)
    if (slope > 0.75) return [0.38, 0.34, 0.31];       // Afloramiento rocoso oscuro
    if (h > 220)      return [0.52, 0.46, 0.40];       // Cumbres secas
    if (h < -25)      return [0.60, 0.51, 0.39];       // Valle / sedimento árido
    return [0.54, 0.44, 0.34];                         // Ladera semiárida
  }
}
