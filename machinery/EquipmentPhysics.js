import {simulateDrive,resetDrive} from "./Powertrain.js";
/**
 * Física Universal de Vehículos Mineros v4 (Articulados y sobre Orugas)
 * - Envolvente dinámica articulada real (Chasis Trasero + Chasis Delantero independientes)
 * - Evaluación de gálibo minero en tiempo real (distancia a cajas, corona, manga ventilación, radio de giro)
 * - Conducción progresiva: inercia, freno de servicio/estacionamiento, marchas F/N/R, alarma retroceso
 * - Variación física por pendiente y por masa de carga en balde (payloadKg)
 * - Suspensión visual simplificada (cabeceo aceleración/frenado y balanceo en curva)
 */
export class EquipmentPhysics {
  constructor(spec, collisionSystem) {
    this.spec = spec;
    this.collision = collisionSystem;

    this.state = {
      x: spec.spawn.x,
      y: spec.spawn.y,
      z: spec.spawn.z,
      yaw: spec.spawn.yaw,
      pitch: 0,
      roll: 0,
      suspPitch: 0,
      suspRoll: 0,
      speedMs: 0,
      rpm: 0,
      steerAngleRad: 0,
      steerRateRadS: 0,
      wheelSpinRad: 0,
      engineOn: false,
      parkingBrake: true,
      serviceBrake: false,
      range:1, autoShift:true,
      gear: "N", // "F" | "N" | "R"
      headlights: true,
      workLights: true,
      taillights: true,
      beacon: true,
      hornActive: false,
      reverseAlarmActive: false,
      hours: 0,
      operatingTimeS: 0,
      idleTimeS: 0,
      distanceTraveledM: 0,
      fuelLiters: spec.physics.fuelTankLiters || 420,
      fuelConsumedL: 0,
      fuelBurnLph: 0,
      payloadKg: 0,
      grounded: true,
      inUnderground: spec.audited.undergroundCompatible && (spec.spawn.y || 0) < -5,
      laborId: (spec.spawn.y || 0) < -5 ? "gal_entrenamiento_N50" : "Superficie",
      levelId: (spec.spawn.y || 0) < -5 ? "N-50" : "Superficie",
      collided: false,
      rearFrameCollided: false,
      frontFrameCollided: false,
    };

    // Diagnóstico dinámico de gálibo y envolvente articulada
    if(this.powershift)resetDrive(this.state);
    this.clearance = {
      minWallDistM: 2.5,
      crownClearanceM: 2.0,
      ventDuctClearanceM: 1.5,
      virtualTurnRadiusM: Infinity,
      sweptWidthM: spec.audited.widthM,
      rearCorners: [],
      frontCorners: [],
      interference: false,
      interferenceDetail: "Libre",
      passable: true,
    };
  }

  setPayloadKg(kg) {
    this.state.payloadKg = Math.max(0, Number(kg) || 0);
  }

  getTotalMassKg() {
    return (this.spec.physics.massKg || 42000) + this.state.payloadKg;
  }

  getPayloadRatio() {
    const maxP = this.spec.physics.maxPayloadKg || 14000;
    return maxP > 0 ? Math.min(1, this.state.payloadKg / maxP) : 0;
  }

  toggleIgnition() {
    this.state.engineOn = !this.state.engineOn;
    if (!this.state.engineOn) {
      this.state.gear = "N";
      this.state.parkingBrake = true;
      this.state.reverseAlarmActive = false;
    }
    return this.state.engineOn;
  }

  toggleParkingBrake() {
    this.state.parkingBrake = !this.state.parkingBrake;
    return this.state.parkingBrake;
  }

  get powershift(){return this.spec.id==="scooptram_lhd"}
  selectRange(n){
    if(!this.powershift)return;
    this.state.autoShift=n===0;
    if(n)this.state.range=Math.min(4,Math.max(1,Math.round(n)));
  }

  setGear(gear) {
    if (!this.state.engineOn) return "N";
    if (gear === "F" || gear === "N" || gear === "R") {
      this.state.gear = gear;
    }
    return this.state.gear;
  }

  /**
   * Calcula las 2 cajas orientadas (OBB) independientes en coordenadas de mundo:
   * - Chasis Trasero: orientado por `yaw`, desde z = 0 hasta z = +rearLen
   * - Chasis Delantero + Balde: orientado por `yaw + steerAngleRad` (si articulado), desde z = 0 hasta z = -frontLen
   */
  computeArticulatedEnvelope(x = this.state.x, z = this.state.z, yaw = this.state.yaw, steerRad = this.state.steerAngleRad) {
    const hw = this.spec.audited.widthM * 0.5;
    const rearL = this.spec.audited.rearChassisLengthM || this.spec.audited.lengthM * 0.48;
    const frontL = this.spec.audited.frontChassisLengthM || this.spec.audited.lengthM * 0.52;
    const isArtic = this.spec.physics.steeringType === "articulated";
    const frontYaw = isArtic ? yaw + steerRad : yaw;

    const toWorld = (lx, lz, a) => ({
      x: x + lx * Math.cos(a) + lz * Math.sin(a),
      z: z - lx * Math.sin(a) + lz * Math.cos(a),
    });

    // 4 esquinas chasis trasero (z: 0 .. +rearL)
    const rearCorners = [
      toWorld(-hw, 0.2, yaw),
      toWorld(hw, 0.2, yaw),
      toWorld(hw, rearL, yaw),
      toWorld(-hw, rearL, yaw),
    ];

    // 4 esquinas chasis delantero + balde (z: 0 .. -frontL)
    const frontCorners = [
      toWorld(-hw, -0.2, frontYaw),
      toWorld(hw, -0.2, frontYaw),
      toWorld(hw, -frontL, frontYaw),
      toWorld(-hw, -frontL, frontYaw),
    ];

    // Punto central de la punta del balde (para carguío/descarga real)
    const bucketTip = toWorld(0, -frontL - 0.35, frontYaw);

    // Ancho barrido dinámico en curva por articulación
    const absSteer = Math.abs(steerRad);
    const sweptWidthM = this.spec.audited.widthM + Math.sin(absSteer) * (frontL * 0.32);
    const virtualTurnRadiusM =
      absSteer > 0.02
        ? Number(((this.spec.audited.wheelbaseM || 3.68) / Math.sin(absSteer)).toFixed(2))
        : Infinity;

    return { rearCorners, frontCorners, bucketTip, sweptWidthM, virtualTurnRadiusM };
  }

  /**
   * Evalúa colisión e interferencias de las 8 esquinas articuladas contra la envolvente subterránea.
   */
  _evaluateUndergroundClearance(nx, ny, nz, yaw, steerRad) {
    const envCenter = this.collision.findNearestUndergroundEnvelope(nx, ny + 1.4, nz);
    const geom = this.computeArticulatedEnvelope(nx, nz, yaw, steerRad);

    if (!envCenter) {
      return { envCenter: null, geom, rearHit: false, frontHit: false, minWallDist: 5, crownClear: 5, ventClear: 5, passable: true };
    }

    const segHalfW = (envCenter.rawHalfWidth || (envCenter.halfWidth + 0.65));
    const segHeight = envCenter.rawHeight || 4.85;
    let rearHit = false;
    let frontHit = false;
    let minWallDist = Infinity,normal=null;

    const checkCorner = (pt, isFront) => {
      const cEnv = this.collision.findNearestUndergroundEnvelope(pt.x, ny + 1.4, pt.z);
      if (!cEnv) return;
      const hw = cEnv.rawHalfWidth || (cEnv.halfWidth + 0.65);
      const margin = cEnv.wallMarginM ?? (hw - cEnv.horizDist);
      if(margin<minWallDist){
        minWallDist=margin;
        const dx=cEnv.centerX-pt.x,dz=cEnv.centerZ-pt.z,len=Math.hypot(dx,dz);
        normal=len>.0001?{x:dx/len,z:dz/len}:null;
      }
      if (margin < 0.02) {
        if (isFront) frontHit = true;
        else rearHit = true;
      }
    };

    for (const c of geom.rearCorners) checkCorner(c, false);
    for (const c of geom.frontCorners) checkCorner(c, true);

    const crownClear = Number((segHeight - this.spec.audited.heightM).toFixed(2));
    // Manga de ventilación instalada en esquina superior derecha (diámetro ~0.85 m bajo corona)
    const ventClear = Number((segHeight - 0.85 - this.spec.audited.heightM).toFixed(2));
    const passable = this.spec.audited.undergroundCompatible && crownClear > 0.35 && minWallDist > -0.05;

    return {
      envCenter,
      geom,
      rearHit,
      frontHit,
      normal,margin:minWallDist,
      minWallDist: Number((isFinite(minWallDist) ? minWallDist : segHalfW).toFixed(2)),
      crownClear,
      ventClear,
      passable,
    };
  }

  step(dt, input = {}) {
    const p = this.spec.physics;
    const s = this.state;
    const throttleIn = Math.max(-1, Math.min(1, input.throttle || 0));
    const steerIn = Math.max(-1, Math.min(1, input.steer || 0));
    const brake = Math.min(1,Math.max(0,Number(input.brake)||0));
    s.serviceBrake = brake;

    // 1. Dirección progresiva y tasa de articulación
    const prevSteer = s.steerAngleRad;
    const prevYaw=s.yaw;
    const targetSteer = steerIn * p.maxSteerAngleRad;
    const steerResponsiveness = s.engineOn ? 4.2 : 0.0;
    s.steerAngleRad += (targetSteer - s.steerAngleRad) * Math.min(1, dt * steerResponsiveness);
    s.steerRateRadS = dt > 0 ? (s.steerAngleRad - prevSteer) / dt : 0;

    // 2. Relación de masa real (vacío vs cargado)
    const massRatio = this.getTotalMassKg() / (p.massKg || 42000);
    const grip = s.wetRoad && !s.inUnderground ? .77 : 1;
    // Simulated powershift. The direction lever is independent of the ratio.
    const ratios=[.25,.46,.71,1];
    const speed=Math.abs(s.speedMs);
    const reverse=input.useGearSelector?s.gear==="R":throttleIn<0||(!throttleIn&&s.gear==="R");
    const top=(reverse?p.maxSpeedRevKmh:p.maxSpeedFwdKmh)/3.6*(1-this.getPayloadRatio()*(reverse?.12:.14));
    if(this.powershift&&s.autoShift){
      if(s.range<4&&speed>top*ratios[s.range-1]*.93)s.range++;
      else if(s.range>1&&speed<top*ratios[s.range-2]*.73)s.range--;
    }
    const ratio=this.powershift?ratios[s.range-1]:1;
    const torque=this.powershift?[1,.91,.8,.7][s.range-1]:1;
    const coupling=this.powershift?simulateDrive(s,dt,throttleIn,this.getPayloadRatio(),speed,ratio*top):1;
    const accelEff = coupling * torque * p.accelMs2 * grip * (1-.004*(s.damagePct||0)) / massRatio;
    const brakeEff = grip * p.brakeDecelMs2 / (0.65 + 0.35 * massRatio);
    const maxFwd = (p.maxSpeedFwdKmh / 3.6) * (1 - this.getPayloadRatio() * 0.14);
    const maxRev = (p.maxSpeedRevKmh / 3.6) * (1 - this.getPayloadRatio() * 0.12);

    const prevSpeed = s.speedMs;

    // 3. Tracción, marchas, pendiente, inercia y frenos
    if (!s.engineOn || s.fuelLiters <= 0 || s.parkingBrake || brake) {
      if (s.fuelLiters <= 0) s.engineOn = false;
      const decel = brake || s.parkingBrake ? brakeEff*(s.parkingBrake?1:brake) : (p.rollingDragMs2 || 1.2);
      if (Math.abs(s.speedMs) <= decel * dt) s.speedMs = 0;
      else s.speedMs -= Math.sign(s.speedMs) * decel * dt;
    } else if (Math.abs(throttleIn) > 0.02) {
      // Si se usa selector explícito de marcha o pedal directo
      let signedThrottle = throttleIn;
      if (input.useGearSelector && s.gear === "N") {
        signedThrottle = 0;
      } else if (input.useGearSelector && s.gear === "R") {
        signedThrottle = -Math.abs(throttleIn);
      } else if (input.useGearSelector && s.gear === "F") {
        signedThrottle = Math.abs(throttleIn);
      } else {
        s.gear = throttleIn > 0 ? "F" : "R";
      }

      const gradeAccel = -Math.sin(s.pitch) * 9.81 * 0.42 * massRatio;
      s.speedMs += (signedThrottle * accelEff + gradeAccel) * dt;
      // A downshift retards progressively, never clamps road speed in one frame.
      const limit=(s.speedMs<0?maxRev:maxFwd)*ratio;
      if(Math.abs(s.speedMs)>limit)s.speedMs=Math.sign(s.speedMs)*Math.max(limit,speed-brakeEff*.42*dt);
    } else {
      // Arrastre natural + efecto gravedad en pendiente sin freno
      const gradeAccel = -Math.sin(s.pitch) * 9.81 * 0.25;
      const drag = (this.powershift&&s.gear==="N"?.12:(p.rollingDragMs2||1.15))*dt;
      s.speedMs += gradeAccel * dt;
      if (Math.abs(s.speedMs) <= drag) s.speedMs = 0;
      else s.speedMs -= Math.sign(s.speedMs) * drag;
    }

    s.reverseAlarmActive = s.engineOn && (s.gear === "R" || s.speedMs < -0.15);

    // 4. RPM virtuales, horómetro, tiempos y consumo de combustible
    if (s.engineOn) {
      s.hours += dt / 3600;
      const moving = Math.abs(s.speedMs) > 0.15 || Math.abs(throttleIn) > 0.05;
      if (moving) s.operatingTimeS += dt;
      else s.idleTimeS += dt;

      const loadFrac = Math.min(1, Math.abs(throttleIn) * 0.65 + this.getPayloadRatio() * 0.25 + Math.abs(Math.sin(s.pitch)) * 0.5);
      const targetRpm = 720 + 1380 * (s.defect==="fuel"?.55:1)*(.75+.25*(s.engagement??1))* (this.powershift&&s.gear!=="N"?.42*loadFrac+.58*Math.min(1,Math.abs(s.speedMs)/(ratio*top)):loadFrac);
      s.rpm += (targetRpm - s.rpm) * Math.min(1, dt * 5);

      const burnLph = (p.idleFuelLph || 6.5) + loadFrac * ((p.fullLoadFuelLph || 48) - (p.idleFuelLph || 6.5));
      const burned = (burnLph * dt) / 3600;
      s.fuelBurnLph = Number(burnLph.toFixed(1));
      s.fuelLiters = Math.max(0, s.fuelLiters - burned);
      s.fuelConsumedL += burned;
    } else {
      s.rpm += (0 - s.rpm) * Math.min(1, dt * 6);
      s.fuelBurnLph = 0;
    }

    // 5. Cinemática de giro
    if (p.steeringType === "tracked_differential") {
      if (s.engineOn && !s.parkingBrake) s.yaw += steerIn * 0.72 * dt;
    } else if (Math.abs(s.speedMs) > 0.04) {
      const omega = (s.speedMs / (this.spec.audited.wheelbaseM || 3.68)) * Math.tan(s.steerAngleRad);
      s.yaw += (omega+(s.defect==="tire"?.012*s.speedMs:0))*dt;
    }

    // 6. Desplazamiento (-Z frente GLB)
    const fwdX = -Math.sin(s.yaw);
    const fwdZ = -Math.cos(s.yaw);
    const dxStep = fwdX * s.speedMs * dt;
    const dzStep = fwdZ * s.speedMs * dt;
    const nx = s.x + dxStep;
    const nz = s.z + dzStep;

    // 7. Colisión física real con envolvente dinámica articulada
    let collided = false;
    let rearHit = false;
    let frontHit = false;

    if (this.collision) {
      const surfY = this.collision.terrain.sampleHeight(nx, nz);
      const nearPortal = Math.hypot(nx - 480, nz + 560) < 28;
      const envProbe = this.collision.findNearestUndergroundEnvelope(nx, s.y + 1.4, nz);
      const portal=nearPortal?this.collision.portalPosition(nx,nz):null;
      const inUG=portal&&envProbe?.id==="rampa_acceso"
        ?portal.along>=0&&this.spec.audited.undergroundCompatible&&(s.inUnderground||portal.side<envProbe.rawHalfWidth)
        :s.inUnderground||(envProbe&&s.y<surfY-2.5&&envProbe.horizDist<9&&this.spec.audited.undergroundCompatible);

      if (inUG && envProbe && envProbe.horizDist <= Math.max(9,envProbe.rawHalfWidth+1.0)) {
        let evalRes = this._evaluateUndergroundClearance(nx, s.y, nz, s.yaw, s.steerAngleRad);
        let env = evalRes.envCenter;

        if (!this.spec.audited.undergroundCompatible && env.kind === "tunnel" && env.id !== "rampa_acceso") {
          s.speedMs = 0;
          collided = true;
          frontHit = true;
          this.clearance = {
            ...this.clearance,
            minWallDistM: evalRes.minWallDist,
            crownClearanceM: evalRes.crownClear,
            ventDuctClearanceM: evalRes.ventClear,
            virtualTurnRadiusM: evalRes.geom.virtualTurnRadiusM,
            sweptWidthM: Number(evalRes.geom.sweptWidthM.toFixed(2)),
            rearCorners: evalRes.geom.rearCorners,
            frontCorners: evalRes.geom.frontCorners,
            interference: true,
            interferenceDetail: `Gálibo excedido (${this.spec.audited.widthM}×${this.spec.audited.heightM} m)`,
            passable: false,
          };
        } else {
          let rx = nx;
          let rz = nz;
          rearHit = evalRes.rearHit;
          frontHit = evalRes.frontHit;

          if(evalRes.margin<.035){
            const old=this._evaluateUndergroundClearance(s.x,s.y,s.z,prevYaw,prevSteer);
            const distance=Math.hypot(dxStep,dzStep);
            // Keep the tangential displacement. Limit articulation before
            // sacrificing travel, and permit recovery from old embedded poses.
            const goal=old.margin<0?old.margin:Math.min(.04,old.margin+dt*.42);
            const propose=(yaw,steer)=>{
              let x=nx,z=nz;
              for(let k=0;k<4;k++){
                const test=this._evaluateUndergroundClearance(x,s.y,z,yaw,steer);
                if(test.margin>=goal-.0001)return {x,z,yaw,steer,test};
                if(!test.normal)break;
                const delta=goal-test.margin;
                x+=test.normal.x*delta;z+=test.normal.z*delta;
                if(Math.hypot(x-nx,z-nz)>distance+dt*.55)break;
              }
            };
            const turn=s.steerAngleRad-prevSteer,dyaw=s.yaw-prevYaw;
            const pick=propose(s.yaw,s.steerAngleRad)||propose(prevYaw+dyaw*.3,prevSteer+turn*.3)
              ||propose(prevYaw,prevSteer);
            if(pick){
              rx=pick.x;rz=pick.z;s.yaw=pick.yaw;s.steerAngleRad=pick.steer;
              evalRes=pick.test;env=evalRes.envCenter;
              const progress=(rx-s.x)*dxStep+(rz-s.z)*dzStep;
              if(distance>.00001&&progress<.03*distance*distance)s.speedMs=0;
            }else{
              rx=s.x;rz=s.z;s.yaw=prevYaw;s.steerAngleRad=prevSteer;s.speedMs=0;
              evalRes=old;env=old.envCenter;
            }
            s.steerRateRadS=dt?(s.steerAngleRad-prevSteer)/dt:0;
            collided=rearHit||frontHit;
          }
          // At a junction two floor projections can alternate. Blend small
          // differences over wheel travel instead of snapping the entire chassis.
          const distMove=Math.hypot(rx-s.x,rz-s.z),rise=env.floorY-s.y;
          const joint=env.id==="rampa_acceso"||env.id==="rampa_helicoidal"||s.laborId==="rampa_helicoidal"||env.id?.startsWith("enlace_");
          const dy=joint&&Math.abs(rise)<.45?Math.sign(rise)*Math.min(Math.abs(rise),.18*distMove):rise;
          if(distMove>.00001){
            const grade=Math.atan2(dy*Math.sign(s.speedMs),distMove);
            s.pitch+=(Math.max(-.26,Math.min(.26,grade))-s.pitch)*Math.min(1,distMove/1.6);
          }
          s.distanceTraveledM += distMove;
          s.x = rx;
          s.y += dy;
          s.z = rz;
          s.inUnderground = env.id==="rampa_acceso" || env.floorY < surfY - 1.5;
          s.laborId = env.id;
          s.levelId = env.levelId || "Subterránea";

          this.clearance = {
            minWallDistM: evalRes.minWallDist,
            crownClearanceM: evalRes.crownClear,
            ventDuctClearanceM: evalRes.ventClear,
            virtualTurnRadiusM: evalRes.geom.virtualTurnRadiusM,
            sweptWidthM: Number(evalRes.geom.sweptWidthM.toFixed(2)),
            rearCorners: evalRes.geom.rearCorners,
            frontCorners: evalRes.geom.frontCorners,
            interference: rearHit || frontHit || evalRes.ventClear < 0.15,
            interferenceDetail: rearHit
              ? "Roce chasis trasero con caja"
              : frontHit
              ? "Roce chasis delantero/balde con caja"
              : evalRes.ventClear < 0.25
              ? "Proximidad manga ventilación"
              : "Libre",
            passable: evalRes.passable,
          };
        }
      } else if(s.inUnderground && !nearPortal && envProbe && Math.abs(s.y-envProbe.floorY)<7 && envProbe.horizDist>Math.max(9,envProbe.rawHalfWidth+1)) {
        s.speedMs=0;collided=true;frontHit=true;
      } else {
        // Superficie y Rajo Abierto
        const sx = Math.max(-2480, Math.min(2480, nx));
        const sz = Math.max(-2480, Math.min(2480, nz));
        const gy = this.collision.terrain.sampleHeight(sx, sz);
        const width=this.spec.audited.widthM/2,length=this.spec.audited.lengthM/2;
        const overlap=(x,z,yaw,b)=>{
          const dx=Math.abs(x-b.x),dz=Math.abs(z-b.z),sn=Math.abs(Math.sin(yaw)),cs=Math.abs(Math.cos(yaw));
          return Math.min(b.w/2+cs*width+sn*length-dx,b.d/2+sn*width+cs*length-dz);
        };
        const hit=(portal&&portal.along>=0&&portal.side<4.1&&!this.spec.audited.undergroundCompatible)||this.collision.infra?.some(b=>b.w&&b.d&&b.type!=="dump"&&overlap(sx,sz,s.yaw,b)>Math.max(0,overlap(s.x,s.z,prevYaw,b)));
        const travel=Math.hypot(sx-s.x,sz-s.z);
        const exiting=s.inUnderground&&portal&&portal.along<0;
        const steep=travel>.00001&&Math.abs(gy-(exiting?s.y:this.collision.terrain.sampleHeight(s.x,s.z)))>travel*.49;
        if(hit||steep){
          s.yaw=prevYaw;s.steerAngleRad=prevSteer;s.speedMs=0;s.collided=true;s.frontFrameCollided=true;
          Object.assign(this.clearance,{passable:false,interference:true,interferenceDetail:hit?"Edificio":"Pendiente excesiva"});return s;
        }
        const ax=sx+fwdX*2.5,az=sz+fwdZ*2.5;
        const mouth=portal&&this.collision.portalPosition(ax,az);
        const gyAhead=mouth&&mouth.along>=0&&mouth.side<4&&portal.along<0
          ?this.collision.findNearestUndergroundEnvelope(ax,gy+1.4,az).floorY:this.collision.terrain.sampleHeight(ax,az);
        s.pitch = Math.atan2(gyAhead - gy, 2.5);
        s.distanceTraveledM += Math.hypot(sx - s.x, sz - s.z);
        s.x = sx;
        s.y = gy;
        s.z = sz;
        s.inUnderground = false;
        s.laborId = "Superficie";
        s.levelId = "Superficie";

        const geom = this.computeArticulatedEnvelope(sx, sz, s.yaw, s.steerAngleRad);
        this.clearance = {
          minWallDistM: 99,
          crownClearanceM: 99,
          ventDuctClearanceM: 99,
          virtualTurnRadiusM: geom.virtualTurnRadiusM,
          sweptWidthM: Number(geom.sweptWidthM.toFixed(2)),
          rearCorners: geom.rearCorners,
          frontCorners: geom.frontCorners,
          interference: false,
          interferenceDetail: "Superficie abierta",
          passable: true,
        };
      }
    } else {
      s.distanceTraveledM += Math.hypot(nx - s.x, nz - s.z);
      s.x = nx;
      s.z = nz;
    }

    // 8. Suspensión visual simplificada (cabeceo longitudinal + balanceo lateral)
    const longAccel = dt > 0 ? (s.speedMs - prevSpeed) / dt : 0;
    const targetSuspPitch = Math.max(-0.045, Math.min(0.045, -longAccel * 0.008));
    const targetSuspRoll = Math.max(-0.055, Math.min(0.055, -s.steerAngleRad * (s.speedMs / 6.0) * 0.04));
    s.suspPitch += (targetSuspPitch - s.suspPitch) * Math.min(1, dt * 8);
    s.suspRoll += (targetSuspRoll - s.suspRoll) * Math.min(1, dt * 8);

    s.collided = collided;
    s.rearFrameCollided = rearHit;
    s.frontFrameCollided = frontHit;
    s.wheelSpinRad += (s.speedMs * dt * (1+(s.slip||0))) / (this.spec.audited.wheelRadiusM || 0.85);
    return s;
  }

  applyToObject3D(rootObj) {
    if (!rootObj) return;
    const s = this.state;
    rootObj.position.set(s.x, s.y, s.z);
    rootObj.rotation.set(s.pitch + s.suspPitch, s.yaw, s.roll + s.suspRoll, "YXZ");

    if (this.spec.nodes.frontFrame && rootObj.getObjectByName) {
      const front = rootObj.getObjectByName(this.spec.nodes.frontFrame);
      if (front) front.rotation.y = s.steerAngleRad;
    }
    if (Array.isArray(this.spec.nodes.wheels) && rootObj.getObjectByName) {
      for (const wn of this.spec.nodes.wheels) {
        const w = rootObj.getObjectByName(wn);
        if (w) w.rotation.x = -s.wheelSpinRad;
      }
    }
  }
}
