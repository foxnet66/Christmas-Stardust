attribute vec4 data;
uniform vec3 history[32];
varying vec3 vColor;
varying vec3 vShape;
vec3 comet(float t){
  float s=t-1.0;
  float arc=2.47+s*4.47;
  float r=4.2*exp(-.57*max(0.,s));
  vec3 p=vec3(r*sin(arc),r*.47*cos(arc)+.22+.58*s,r*cos(arc));
  if(t<1.) {
    float q=sat((t+.32)/1.32);
    vec3 A=vec3(-8.4,3.62,-4.);
    vec3 B=vec3(-1.78,3.18,7.4);
    vec3 C;
    vec3 D=vec3(4.2*sin(2.47),4.2*.47*cos(2.47)+.22,4.2*cos(2.47));
    C=D+vec3(7.12,1.81,4.32);
    vec3 e=mix(A,B,q),f=mix(B,C,q),g=mix(C,D,q);
    p=mix(mix(e,f,q),mix(f,g,q),q);
  }
  return p;
}
void main(){
  float age=position.x;
  float kind=data.x;
  float fade=1.;
  float power=1.;
  float phase=data.y;
  float fine=data.z;
  float r=data.w;
  float size=1.;
  vec3 p;
  vShape=vec3(0.);
  bool head=age<.0001;
  if(kind<.5){
    float t=uOpen-age*.72;
    p=comet(t);
    float drift=(.025+.56*age*age)*(fine>.66?.16:1.);
    p+=drift*vec3(sin(phase*132.4+age),cos(phase*33.+age),fine-.5);
    p.y+=age*.13*sin(3.54*floor(r*7.)+age*5.)-.22*age*age;
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    fade=(1.-smoothstep(2.04,2.88,uOpen))*(1.-smoothstep(.0,.98,uMix));
    power=.72;size=6.5;
  }else if(kind<3.5) {
    float t=uTime*.141+kind*.327-age*.043;
    float h=fract(t);
    float a=-10.82*h+kind*1.81+sin(h*4.);
    float rad=.36+2.52*(1.-h);
    p=vec3(sin(a)*rad,-2.87+5.88*h,cos(a)*rad);
    p+=age*.065*vec3(sin(phase*83.),cos(r*150.),fine-.5);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    fade=smoothstep(0.,.09,h)*(1.-smoothstep(.86,.99,h))*smoothstep(.8,1.,uJoin)*
      smoothstep(-.33,.54,cos(a)+.1)*(.68+.29*sin(t*14.));
    power=.34;size=4.1;
  }else{
    float off=age*30.;
    int idx=int(off);
    vec3 q=mix(history[idx],history[idx+1],fract(off));
    float dt=uTime-q.z;
    q.xy+=vec2(.032/uAspect,.044)*(age+dt)*vec2(sin(phase*233.),cos(fine*374.));
    q.y-=.14*dt*dt;
    gl_Position=vec4(q.xy,0.,1.);
    fade=(1.-smoothstep(.015,.78,dt))*exp(-2.2*max(0.,dt));
    power=.36;size=6.7;
  }
  if(fade<.001){gl_PointSize=1.;gl_Position=vec4(2.,2.,2.,1.);vColor=vec3(0.);return;}
  if(head){
    power=kind<.5?7.:3.5;
    size=kind<.5?138.:57.;
    vShape=vec3(1.,.12+kind*.4,0.);
  }else{
    size*=(.48+.62*fine)*(.5+.58*(1.-age));
    power*=(.23+r)*(1.-age)*(1.-age);
  }
  gl_PointSize=max(1.,size*uSize);
  vColor=gold(head?.93:.13+fine*.5)*power*fade;
}
