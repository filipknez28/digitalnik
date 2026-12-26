import React from 'react';
import {registerRoot,Composition,AbsoluteFill,useCurrentFrame,interpolate,spring,Easing} from 'remotion';

// Pismo skoči v nabiralnik iz logotipa. Spodnji rob slike je tla: v e-sporočilu se tam začne meta zelena plošča.
const DARK='#0b1f17',MINT='#82dfb2',PINK='#f0476f',WHITE='#ffffff',FPS=25;
const W=1200,H=560,K=1.84,BX=690,BY=H-250*K,SLOT=BY+122*K,CX=BX+100*K; // nabiralnik v merah 200×250
const LW=184,LH=162,X0=270;
const c={extrapolateLeft:'clamp',extrapolateRight:'clamp'};

const Letter=({x,y,sx,sy,rot})=>(
  // izhodišče je sredina spodnjega roba, da se pismo pred skokom stisne ob tla
  <g transform={`translate(${x} ${y}) rotate(${rot} 0 ${-LH/2}) scale(${sx} ${sy})`}>
    <rect x={-LW/2} y={-LH} width={LW} height={LH} fill={WHITE}/>
    <path d={`M${-LW/2} ${-LH+4}L0 ${-LH+80}L${LW/2} ${-LH+4}`} fill="none" stroke={DARK} strokeWidth="8"/>
    <circle cx="0" cy={-LH+84} r="17" fill={PINK}/>
  </g>
);
export const Pismo=()=>{
  const f=useCurrentFrame();
  const hop=f>=12&&f<20?Math.sin((f-12)/8*Math.PI)*34:0;                       // kratek poskok
  const crouch=interpolate(f,[20,27,30],[0,1,0],c);                            // zalet
  const t=interpolate(f,[29,48],[0,1],{...c,easing:Easing.bezier(.3,.1,.5,1)}); // lok do reže
  const stretch=interpolate(f,[29,32,40],[0,1,0],c);
  const drop=interpolate(f,[50,60],[0,1],{...c,easing:Easing.in(Easing.quad)});
  const top=SLOT-26;
  const x=X0+(CX-X0)*t,y=H-hop+(top-H)*t-Math.sin(t*Math.PI)*110+drop*(LH+30);
  const hit=f<58?0:1-spring({frame:f-58,fps:FPS,config:{damping:7,stiffness:170,mass:.6}});
  const blink=Math.min(interpolate(f,[63,65,67],[1,.06,1],c),interpolate(f,[74,76,78],[1,.06,1],c));
  return <AbsoluteFill style={{background:DARK}}><svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
    <defs><clipPath id="reza"><rect x="0" y="0" width={W} height={f<48?H:SLOT}/></clipPath></defs>
    <g transform={`translate(${CX} ${H}) scale(${1+hit*.06} ${1-hit*.08}) translate(${-100*K} ${-250*K}) scale(${K})`}>
      <path d="M8 252V100a92 92 0 0 1 184 0v152z" fill={MINT}/>
      <rect x="38" y="118" width="124" height="9" fill={DARK}/>
      <ellipse cx="54" cy="202" rx="22" ry={22*blink} fill={f>=65?PINK:DARK}/>
    </g>
    {f<61&&<g clipPath="url(#reza)"><Letter x={x} y={y} rot={360*t} sx={1+crouch*.14-stretch*.1} sy={1-crouch*.24+stretch*.14}/></g>}
  </svg></AbsoluteFill>;
};
registerRoot(()=><Composition id="Pismo" component={Pismo} durationInFrames={115} fps={FPS} width={W} height={H}/>);
