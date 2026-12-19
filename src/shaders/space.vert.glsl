attribute vec4 data;
varying vec3 vColor;
varying vec3 vShape;
void main(){
  float a=data.x,b=data.y,k=data.z,c=data.w;
  vec3 p=position;
  float t=uTime;
  float breath=sin(a*125.6+t*(.36+1.56*c)+.5*sin(t*b));
  float sparkle=pow(max(0.,sin(t*(.98+a*1.8)+c*123.)),10.);
  float size=1.;
  float intensity=1.;
  vec3 tint=gold(b);
  vShape=vec3(0.);
  if(k<.5){
    // Fixed celestial sphere, warm and cool stellar populations.
    p.xy=rot(t*.0018)*p.xy;
    size=(2.5+7.*pow(a,7.))*(.96+.12*breath);
    intensity=(.045+.24*b*b)*(.8+.36*breath);
    tint=mix(vec3(.42,.59,1.),vec3(1.,.857,.68),smoothstep(.21,.56,c));
    if(a>.987){size*=2.2+sparkle;intensity*=2.4;vShape=vec3(1.,b*.58,0.);}
  }else if(k<1.5){
    p.y+=t*(a-.4)*.041;p.y=mod(p.y+6.,12.)-6.;
    p.x+=.26*sin(b*132.+t*.23)+.42*simplex(p.yz*.36+t*.064);
    p.z+=.18*breath;
    size=(2.7+4.*c*c)*(1.+sparkle*.41);
    intensity=(.015+.29*b*b)*(.71+.42*breath)+sparkle*.28;
    if(a>.975){size*=3.;vShape=vec3(2.,a*65.+t*.05,0.);tint=vec3(.71,.84,1.);intensity*=1.28;}
  }else if(k<2.5){
    p.y=mod(p.y-t*(.127+.19*b)+6.,12.)-6.;
    p.x+=.37*sin(c*76.+t*.57);
    size=6.+7.*b;
    tint=vec3(.88,.93,1.);intensity=.18+.27*breath+.17*sparkle;
    vShape=vec3(2.,c*14.+t*.38,0.);
  }else if(k<3.5){
    p.x+=.37*sin(t*.21+a*63.);
    p.y+=.22*cos(a*53.+t*.32);
    vShape.x=3.;
    size=8.+21.*c*c;
    intensity=.021*(.58+.49*breath)*(.5+b);
  }else if(k<4.5){
    float r=length(p.xz);
    p.xz=rot(t*.13/(r+.4))*p.xz;
    p.y+=breath*.036;
    float wave=exp(-sq((r-(t-uFlash)*3.)*4.));
    size=2.5+3.5*c;
    intensity=(.23+.33*breath+sparkle*.71+wave)*(.32+.6*b)*smoothstep(0.,.36,uJoin);
  }else{
    float age=t-max(uFlash,uBlast);
    float f=max(0.,age-a*.17);
    float rad=(1.-exp(-1.85*f))*(2.+b*5.6);
    p.xz*=rad+.43;
    p.xz=rot(.36*f)*p.xz;
    p.y=-3.17+p.y*(1.-exp(-f*2.4))-.74*f*f;
    if(uBlast>uFlash)p.y+=1.94;
    float opacity=smoothstep(0.,.14,f)*(1.-smoothstep(.36,2.2,f))*smoothstep(-3.3,-3.,p.y);
    size=2.8+c*4.2;
    intensity=(.14+b*.6+sparkle*.61)*opacity;
    if(opacity<.0001){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;vColor=vec3(0.);return;}
  }
  vec4 view=modelViewMatrix*vec4(p,1.);
  gl_Position=projectionMatrix*view;
  float scale=clamp(12.8/-view.z,.39,4.);
  float px=size*uSize*(k<.5?1.:scale);
  gl_PointSize=clamp(px,2.,131.);
  vColor=tint*max(0.,intensity)*min(1.,sq(px*.5));
}
