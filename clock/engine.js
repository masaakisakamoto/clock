/* CLOCK. Coordinates are those of the 1080 × 1350 film. The same drawing
   is vertically centered in the 9:16 cut. Every frame is time-addressable. */
(() => {
  'use strict';
  const M=TimeMotion, PI=Math.PI, TAU=PI*2;
  const digits=M.digits.map(p=>new Path2D(p)), logos=M.logos.map(p=>new Path2D(p)), one=new Path2D(M.date1);
  const clamp=x=>Math.min(1,Math.max(0,x)),mix=(a,b,t)=>a+(b-a)*t;
  function smooth(x){x=clamp(x);return x*x*(3-2*x)}
  function ease(x){x=clamp(x);return x*x*x*(10+x*(6*x-15))}
  const centers=[256,353,422,491.5,588.5,658,727,824];
  const flight=[[258,1185,31,34],[257,1183.5,31.75,34],[254.5,1178,31.75,34.25],[250,1168.5,32.25,34.5],[243.5,1154,32.75,35],[235,1135.5,33.25,36],[226,1114,34,36],[218,1092,34.75,37],[210.5,1067.5,35.5,37.5],[205,1040.5,36.25,38.5],[202.5,1012,37.25,39.5],[203.5,982,38.25,40.5],[210.5,950.5,39.5,41.5],[222.5,919,40.5,42],[239.5,887.5,41.5,43.5],[261.5,857,42.75,44.25],[287,827,43.75,45],[315,799,44.75,46],[343.5,773.5,45.5,46.5],[371,750,46,47.5],[397,729.5,47,48],[419.5,712,47.75,48.5],[438,697,48.25,49],[453.5,686,48.5,49.5],[464.5,678,48.75,49.5],[472,672,49,50],[476,669,49,50],[478,667,49.25,50]];
  const pFrames=[];
  function positions(index){
    if(pFrames[index])return pFrames[index];
    const data=atob(M.vortex[index]), points=[];
    for(let i=0;i<data.length;i+=3){
      const n=data.charCodeAt(i)*65536+data.charCodeAt(i+1)*256+data.charCodeAt(i+2);
      points.push([64+(n>>14),160+((n>>4)&1023),n&15]);
    }
    return pFrames[index]=points;
  }
  function dot(g,x,y,r,fill='#000',line=0){
    g.beginPath();g.arc(x,y,r,0,TAU);
    if(fill){g.fillStyle=fill;g.fill()}
    if(line){g.strokeStyle='#000';g.lineWidth=line;g.stroke()}
  }
  function square(g,x,y,w,rot){
    if(!rot){g.fillRect(x-w/2,y-w/2,w,w);return}
    const a=Math.cos(rot)*w/2,b=Math.sin(rot)*w/2;
    g.beginPath();g.moveTo(x-a+b,y-b-a);g.lineTo(x+a+b,y+b-a);
    g.lineTo(x+a-b,y+b+a);g.lineTo(x-a-b,y-b+a);g.closePath();g.fill();
  }
  function logo(g,i,x,y,r,pad){
    if(r<=0)return;
    g.save();g.translate(x,y);dot(g,0,0,r+pad,'#fff');g.fillStyle='#000';
    const s=r/[61,49,50][i];g.scale(s,s);g.fill(logos[i],'evenodd');g.restore()
  }
  function glyph(g,ch,x,y,scale=1){
    g.save();g.translate(x,y);g.scale(scale,scale);g.fillStyle='#000';g.fill(digits[+ch],'evenodd');g.restore()
  }
  function date(g,str,f){
    const scale=mix(124,45.15,f)/110, y=mix(533.18,162.6,f);
    let x=0;
    const chars=Array.from(str.replace(/-/g,'.'));
    const widths=chars.map(c=>c==='.'?30:c==='1'?51:84);
    x=540-widths.reduce((a,b)=>a+b,0)*scale*.5;
    chars.forEach((ch,i)=>{
      const w=widths[i]*scale,c=x+w/2;
      if(ch==='.')dot(g,c,y+47*scale,7.3*scale);
      else if(ch==='1'){g.save();g.translate(c,y);g.scale(scale*.88,scale*.88);g.fillStyle='#000';g.fill(one,'evenodd');g.restore()}
      else glyph(g,ch,c,y,scale);
      x+=w
    });
  }
  function clockText(g,now,zone,f,t,motion){
    const ms=now%1000,k=ms>=867?ms-1000:ms;
    const animate=motion&&k>=-133&&k<200&&t<30.35;
    const base=animate?now-k:now;
    const digitsAt=when=>TimeCore.localAt(when,zone).slice(11);
    const str=digitsAt(base),old=animate?digitsAt(base-1000):str;
    const progress=1-(1-clamp((k+8000/60)/(20000/60)))**4;
    const sy=mix(70/110,1,f),sx=mix(.635,1,f);
    g.save();g.translate(540,mix(742,615,f));g.scale(sx,sy);g.translate(-540,0);
    for(let i=0;i<8;i++){
      const x=centers[i],fade=1-smooth((t-30.84-(7-i)*.075)/.38);
      if(!fade)continue;
      g.save();g.globalAlpha=fade;
      if(str[i]===':'){
        const shade=motion?Math.round(48-32*Math.cos(ms/1000*TAU)):24;
        for(const y of [-30,30])dot(g,x,y,7.2,'rgb('+shade+','+shade+','+shade+')');
      }else if(str[i]===old[i])glyph(g,str[i],x,0);
      else{
        g.beginPath();g.rect(x-47,-61,94,122);g.clip();
        g.globalAlpha=fade*(1-.8*progress);glyph(g,old[i],x,-134*progress);g.globalAlpha=fade;glyph(g,str[i],x,134*(1-progress));
      }
      g.restore()
    }
    g.restore()
  }
  function marker(g,x,y,right,big,head,age){
    const r=head?11.8:big?6.9:4.65;
    if(head&&age<.63){
      const u=clamp(age/.63);
      g.save();g.globalAlpha=.48*(1-u)**2;dot(g,x,y,13+20*Math.sqrt(u),null,1.65);g.restore()
    }
    dot(g,x,y,r,'#fff',head?3.4:2.65);
    if(right)dot(g,x,y,r*(head?.71:.62));
  }
  function ring(g,t,f){
    const origin=643-394*f,k=Math.floor(Math.min(30,t)),a=t-k;
    const u=clamp((a-.405)/.595),q=k===0?smooth(u):k===29?u**2.12:.53*smooth(u)+.47*u**1.75;
    const fill=clamp((t-30.74)/2.94), v=ease(fill);
    const rot=1.14*v,rad=366*(1-.077*Math.sin(PI*v));
    const alpha=1-smooth((t-31.43)/.32);
    if(!alpha)return;
    g.save();g.globalAlpha=alpha;
    function draw(i,side,front=false){
      const theta=side*i*PI/30+rot;
      const x=540+rad*Math.sin(theta),y=origin+366-rad*Math.cos(theta);
      const phase=smooth((t-30.045-(30-i)*.016)/.268);
      if(phase<1){
        g.save();g.globalAlpha*=1-phase;
        marker(g,x,y,side>0,i%5===0,front,Math.max(0,t-k));g.restore()
      }
      if(phase>0){
        g.save();g.fillStyle='#000';g.globalAlpha*=phase;square(g,x,y,10.2,rot);g.restore()
      }
    }
    if(k>0||q>0)draw(0,1);
    for(let i=1;i<k;i++){draw(i,-1);draw(i,1)}
    if(k&&k<30&&q>0){draw(k,-1);draw(k,1)}
    if(k<30){draw(k+q,-1,true);draw(k+q,1,true)}else draw(30,1,true);
    g.restore();
  }
  function dissolve(str){
    const c=document.createElement('canvas');c.width=704;c.height=126;
    const h=c.getContext('2d',{willReadFrequently:true});
    h.translate(-188,63);
    for(let i=0;i<8;i++){
      if(str[i]===':'){dot(h,centers[i],-30,7);dot(h,centers[i],30,7)}
      else glyph(h,str[i],centers[i],0);
    }
    const b=h.getImageData(0,0,704,126).data, out=[];
    let seed=714;
    const rand=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
    const dest=positions(10);
    for(let y=2;y<126;y+=4)for(let x=2;x<704;x+=4)if(b[4*(704*y+x)+3]>105){
      const target=dest[Math.floor(dest.length*rand())];
      out.push([188+x,552+y,30.83+(704-x)/704*.59+rand()*.13,target[0],target[1],rand()*24]);
    }
    return out;
  }
  function surge(g,t,cloud){
    g.fillStyle='#000';
    if(t<31.94){
      g.save();g.globalAlpha=1-smooth((t-31.46)/.44);
      for(const [x,y,begin,tx,ty,b] of cloud){
        if(t<begin-.15)continue;
        const p=clamp((t-begin)/Math.max(.45,31.94-begin)),r=smooth(p);
        square(g,mix(x,tx,r)+b*Math.sin(PI*r),mix(y,ty,r)-Math.sin(r*PI)*64,4.25+2*p,r*PI);
      }
      g.restore();
    }
    if(t>=31.5){
      const i=Math.min(M.vortex.length-1,Math.floor((t-31.5)*60));
      g.save();g.globalAlpha=smooth((t-31.5)/.30)*(1-smooth((t-33.06)/.56));
      const angle=1.14*ease((t-30.74)/2.94);
      for(const [x,y,w] of positions(i))square(g,x,y,w,angle);
      g.restore();
    }
  }
  function assemble(matrix){
    const n=matrix.length,unit=656/n,result=[];
    const src=positions(99);
    for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(matrix[y][x]){
      const xx=212+(x+.5)*unit,yy=287+(y+.5)*unit;
      const finder=(x<7&&y<7)||(x>=n-7&&y<7)||(x<7&&y>=n-7);
      const seed=(x*113+y*701+x*y*11)%271/271;
      const order=finder?.025:(x+y)/(2*n-2);
      const t0=33.02+order*.85+seed*.27;
      const a=Math.atan2(yy-615,xx-540)-.63-seed*.43;
      const px=540+Math.cos(a)*(105+seed*211),py=615+Math.sin(a)*(113+seed*240);
      let from=src[0],dist=Infinity;
      for(const p of src){const d=(p[0]-px)**2+(p[1]-py)**2;if(d<dist){dist=d;from=p}}
      const eye=(x>=2&&x<=4&&y>=2&&y<=4)||(x>=n-5&&x<=n-3&&y>=2&&y<=4)||(y>=n-5&&y<=n-3&&x>=2&&x<=4);
      result.push([from[0],from[1],xx,yy,t0,unit,eye])
    }
    return result
  }
  function formCode(g,t,blocks){
    g.fillStyle='#000';
    for(const [x,y,tx,ty,b,w,eye] of blocks){
      if(t<b-.24||eye)continue;
      const u=smooth((t-b)/.74),r=1-u;
      const a=r*.52,xx=x-540,yy=y-615;
      g.globalAlpha=smooth((t-b+.24)/.34);
      square(g,mix(540+xx*Math.cos(a)-yy*Math.sin(a),tx,u),mix(615+yy*Math.cos(a)+xx*Math.sin(a),ty,u),mix(4,w+.35,u),r*1.08)
    }
    g.globalAlpha=1;
  }
  function symbols(g,t,art){
    const m=clamp((t-31.4)/2.7)*27,i=Math.floor(m),a=flight[i],b=flight[Math.min(i+1,27)];
    const [x,y,r1,r2]=a.map((v,j)=>mix(v,b[j],m-i));
    const k=smooth((t-33.70)/.78);
    if(t>=33.33&&art){
      const p=ease((t-33.33)/.85);logo(g,0,540,555+21*(1-p),47.2*p,7*p)
    }
    const shrink=art?1:1-k;
    if(shrink>0){
      logo(g,1,x,y,mix(r1,38.4,k)*shrink,6*shrink);
      logo(g,2,1080-x,y,mix(r2,38.4,k)*shrink,6*shrink);
    }
  }
  function settled(g,matrix,s){
    const n=matrix.length,unit=Math.round(656*s/n),startX=Math.round(540*s-n*unit/2),startY=Math.round(615*s-n*unit/2);
    g.save();g.setTransform(1,0,0,1,0,0);g.fillStyle='#000';
    for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(matrix[y][x])g.fillRect(startX+unit*x,startY+unit*y,unit,unit);
    if(n===41){
      g.setTransform(unit,0,0,unit,startX,startY);
      logo(g,0,20.5,16.75,2.95,.45);
      logo(g,1,16.625,23.75,2.4,.4);logo(g,2,24.375,23.75,2.4,.4);
    }
    g.restore()
  }
  function dawn(g,t){
    if(t>=.5||t<0)return;
    g.save();g.translate(540,643);g.scale(1.65,1);
    const r=360+720*smooth(t/.56);
    const d=g.createRadialGradient(0,0,0,0,0,r);
    d.addColorStop(0,'#fff');d.addColorStop(.39+t*.9,'#fcfcfc');d.addColorStop(1,'#111');
    g.globalAlpha=1-smooth((t-.25)/.25);g.fillStyle=d;g.fillRect(-360,-670,720,1390);
    const l=g.createLinearGradient(0,-18,0,18);
    l.addColorStop(0,'#fff0');l.addColorStop(.5,'#fff');l.addColorStop(1,'#fff0');g.fillStyle=l;g.fillRect(-350,-18,700,36);
    g.restore();
  }
  function create(canvas){
    const g=canvas.getContext('2d',{alpha:false});
    let cfg,mat,last='',cloud,blocks,oldPx=0;
    function configure(c){
      if(!cfg||c.url!==cfg.url){mat=c.url==='https://clock.masaaki.ai/'?TimeQR.film():TimeQR.art(c.url);blocks=null}
      cfg=c;cloud=null;last=''
    }
    function clear(){
      cfg=mat=cloud=blocks=null;last='';
      g.setTransform(1,0,0,1,0,0);g.fillStyle='#fff';g.fillRect(0,0,canvas.width,canvas.height)
    }
    function draw(ms,motion=true){
      if(!cfg)return;
      const width=canvas.getBoundingClientRect().width;if(!width)return;
      const phase=TimeCore.phase(cfg,ms),live=phase==='live',fx=motion&&cfg.effect==='particles';
      const px=Math.max(1080,Math.min(2160,Math.round(width*(window.devicePixelRatio||1)))),s=px/1080;
      if(px!==oldPx){canvas.width=px;canvas.height=Math.round(px*1.25);oldPx=px;last=''}
      const t=(ms-cfg.at)/1000+35;
      const sequence=fx&&t>=0&&t<35;
      const id=live?'live':phase+':'+(fx?Math.floor(ms*.06):Math.floor(ms/1000))+'-'+fx;
      if(id===last)return;last=id;
      g.setTransform(1,0,0,1,0,0);g.fillStyle='#fff';g.fillRect(0,0,px,canvas.height);
      g.setTransform(s,0,0,s,0,0);
      const stamp=TimeCore.localAt(live?cfg.at:ms,cfg.zone);
      const sec=(ms- Math.floor(ms/30000)*30000)/1000;
      const pos=sequence?t:fx?sec:15;
      const f=sequence?ease((t+8/60-.6)/2.88):1;
      if(sequence)dawn(g,t);
      date(g,stamp.slice(0,10),f);
      if(live){settled(g,mat,s);return}
      const hold=sequence&&t>30.25?cfg.at-4750:ms;
      if(pos<31.85)clockText(g,hold,cfg.zone,sequence?ease((t-.3724)/3.1565):1,pos,fx&&(!sequence||t>.25));
      if(pos<31.76)ring(g,pos,f);
      if(sequence&&t>=30.65&&t<33.62){
        if(!cloud)cloud=dissolve(TimeCore.localAt(cfg.at-5000,cfg.zone).slice(11));
        surge(g,t,cloud);
      }
      if(sequence&&t>=32.78){
        if(!blocks)blocks=assemble(mat);
        formCode(g,t,blocks);
      }
      symbols(g,pos,mat.length===41)
    }
    // Keep the selected reveal instant legible during direct manipulation.
    function edit(c,showQR=false){
      if(!c)return;
      const width=canvas.getBoundingClientRect().width;
      const px=Math.max(1080,Math.min(2160,Math.round(width*(window.devicePixelRatio||1)))),s=px/1080;
      canvas.width=px;canvas.height=Math.round(px*1.25);oldPx=px;last='';
      g.fillStyle='#fff';g.fillRect(0,0,px,canvas.height);g.setTransform(s,0,0,s,0,0);
      date(g,TimeCore.localAt(c.at,c.zone).slice(0,10),1);
      if(showQR){settled(g,mat,s);return}
      clockText(g,c.at,c.zone,1,10,false);
      ring(g,26.39,1);symbols(g,26.39,true);
    }
    return {configure,clear,draw,edit}
  }
  globalThis.TimeEngine=Object.freeze({create});
})();
