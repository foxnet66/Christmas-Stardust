attribute vec4 data;
varying vec3 vColor;
varying vec3 vShape;
void main(){
  float t=data.x, a=data.y,b=data.z,c=data.w;
  float reveal=smoothstep(t-.062,t+.07,uRibbon*1.16-.078);
  float drift=1.-reveal;
  vec3 p=position;
  p.y+=.017*sin(t*TAU*4.+uTime*.84);
  p+=drift*(.68+a)*vec3(cos(526.*b),sin(134.*c)+.3,sin(526.*b));
  p.xz=rot(-drift*.45)*p.xz;
  vec4 eye=modelViewMatrix*vec4(p,1.);
  gl_Position=projectionMatrix*eye;
  float z=(eye.z+uRange-.084*p.y)/(.37+2.3*(1.-t));
  float visible=mix(.018,1.,smoothstep(-.38,.46,z));
  float phase=sin(54.*t-uTime*2.2+2.*a);
  float star=pow(max(0.,cos(b*42.+uTime*(1.+1.8*c))),10.);
  float size=(2.2+2.35*c+star*2.);
  vShape=vec3(0.);
  if(a>.989){size=17.+19.*star;vShape=vec3(1.,.32,b);}
  gl_PointSize=clamp(size*uSize*12.8/-eye.z,1.,76.);
  vColor=gold(.2+.76*c)*(.33+.3*phase+star*1.7)*visible*pow(reveal,.66)*smoothstep(0.,.029,t)*(1.-smoothstep(.95,1.,t));
}
