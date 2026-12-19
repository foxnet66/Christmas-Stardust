attribute vec3 dust;
attribute vec4 params;
varying vec3 vColor;
varying vec3 vShape;
uniform vec3 uAttract;
void main(){
  float a=params.x, b=params.y, kind=params.z, phase=a*437.58;
  float y=sat((position.y+2.8)/5.72);
  float life=fract(b*87.13+uTime*(.057+.081*a));
  float breath=sin(uTime*(1.2+2.42*b)+phase);
  float pulse=sin(uTime*(2.+6.*a)+b*108.23+breath*1.3);
  float glint=pow(max(0.,pulse),12.);
  float jitter=simplex(vec2(position.y+position.x*.71+uTime*.22,position.z+b*.04+uTime*.13));
  // Different delays across a whorl. A freely reversible path with curved
  // handles and zero tangential speed at both ends.
  float start=.56*y+.118*b;
  float t=sat((uJoin-start)/(.266+.051*a));
  float j=t*t*(3.-2.*t);
  float arc=j*(1.-j);
  vec3 p=position;
  p.x+=.022*jitter*(.4+y);
  p.y+=.01*breath+.024*jitter;
  float air=1.;
  if(kind>2.5){
    float h=life*life;
    p+=vec3((a-.5)*2.8+sin(uTime*.37+phase)*.38,1.05+sin(phase)*.88,(b-.5)*2.2)*h;
    p.xz=rot(h*(.3+jitter*.28))*p.xz;
    air=sin(PI*life)*.8;
  }
  if(j<1.){
    vec3 startPos=dust;
    startPos.xy=rot(uTime*.024+uFlow*.58)*startPos.xy;
    startPos+=.21*vec3(sin(uTime*.44+phase),jitter,cos(b*124.+uTime*.34));
    vec3 ring=vec3(dust.x*.83,dust.y*.105,dust.z*.83);
    if(b<.53) {
      float radius=.19+8.81*pow(a,.83);
      float branch=mod(float(gl_VertexID),4.);
      float theta=branch*1.570796+radius*.684+uTime*1.91;
      float scatter=(.09+radius*.044)*(.56+2.*b);
      ring.xz=vec2(cos(theta),sin(theta))*radius+scatter*vec2(sin(b*181.),cos(b*652.));
      ring.y=sin(phase*83.)*scatter+.28*sin(radius*1.45+branch);
    } else ring.xz=rot(uTime*1.83+a*.16+length(ring.xz)*.53)*ring.xz;
    ring.y+=ring.z*.44+sin(2.8*length(ring.xz)+b)*.18;
    ring.xy=rot(.18)*ring.xy;
    startPos=mix(startPos,ring,uSwirl);
    vec3 handle=vec3(1.6*cos(phase),1.22*(b-.5)+.27,1.6*sin(phase));
    vec3 mid=mix(handle,position*.91,j);
    startPos.xz=rot(-j*(3.68+a*2.42))*startPos.xz;
    startPos.xy=rot(j*(.35+b*.7))*startPos.xy;
    p=mix(startPos,p,j)+arc*(mid+vec3(0.,1.54*jitter,0.));
    p+=.095*sin(t*PI*4.)*smoothstep(.55,.94,t)*sin(PI*t)*position;
  }
  vec4 eye=modelViewMatrix*vec4(p,1.);
  vec4 clip=projectionMatrix*eye;
  vec2 xy=clip.xy/max(.1,clip.w);
  vec2 scale=vec2(uAspect,1.);
  vec2 d=(xy-uPointer.xy)*scale;
  float dist=length(d);
  float hover=uPointer.z*exp(-50.*dist*dist);
  float age=uTime-uClick.z;
  vec2 cursor=(xy-uClick.xy)*scale;
  float delta=length(cursor)-age*.84;
  float ripple=exp(-sq(delta*18.))*max(0.,1.-age*.84);
  clip.xy+=clip.w*(d*.19*hover+normalize(cursor+.00001)*ripple*.036)/scale;
  // Keep the core and twig anchors fixed. Loose specks respond to the
  // selected photograph, independently of the pointer trail.
  if(uAttract.z>.001 && kind>1.5){
    vec2 toward=(uAttract.xy-xy)*scale;
    float pull=uAttract.z*exp(-28.*dot(toward,toward));
    clip.xy+=clip.w*toward*mix(.32,.71,step(2.5,kind))*pull/scale;
  }
  gl_Position=clip;
  float nearK=clamp(12.8/-eye.z,.45,3.4);
  float dof=smoothstep(3.,8.,abs(eye.z+uRange));
  float face=(eye.z+uRange-position.y*.084)/(2.43-2.17*y);
  float side=smoothstep(-.22,.93,face);
  float wave=exp(-sq((1.-y-uWave)*9.))*step(.001,uWave);
  float energy=(.46+.29*breath+.18*pulse+glint*.55)*params.w;
  energy*=mix(.074,1.27,side)*(.53+smoothstep(-.7,.55,jitter)*.57);
  float size=2.78+2.53*a*a;
  vec3 col=gold(.045+.66*b+.08*breath);
  vShape=vec3(0.);
  if(kind<.5){
    col=vec3(1.,.38,.083);
    size=2.8+3.*a;
    energy*=.55;
  }
  else if(kind<1.5){energy*=1.10;}
  else if(kind<2.5){
    energy=(.20+(.65+glint*1.72)*(.6+breath*.52))*params.w*1.58;
    size=4.1+5.*a+glint*3.;
    if(a>.943){
      vShape=vec3(b>.68?2.:1.,.14*sin(phase+uTime*.31)+b*.52,0.);
      size=(13.+17.*b+32.*glint)*(.72+.54*breath);
      energy*=1.52;
    }
    energy*=mix(.126,1.,side)*.87;
    col=gold(.33+.60*b);
  } else {size=2.55+4.62*b;energy*=air*1.47;}
  float ignite=mix(.55,1.,smoothstep(1.-y-.06,1.-y+.06,uWave));
  energy*=ignite*(1.+1.15*wave+ripple*3.+hover*.83);
  float sky=(.13+pow(a,8.)*.39)*(kind<1.5?.83:1.34)*(.52+.23*pulse+.37*breath+glint*.34);
  energy=mix(sky*(1.+uSwirl*(b<.53?1.82:.26))+arc*.145,energy,j);
  size*=mix(.93+.36*b,1.,j)+dof*.65;
  float px=size*uSize*nearK;
  float bound=2.;
  gl_PointSize=clamp(px,bound,110.);
  energy*=min(1.,sq(px/bound))/(1.+dof*2.64);
  vColor=col*max(.0,energy)*uGain*(1.-smoothstep(1.15,1.25,float(gl_VertexID)/148000.-uDensity+1.25)) ;
}
