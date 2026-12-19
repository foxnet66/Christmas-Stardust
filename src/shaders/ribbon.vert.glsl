attribute vec3 rail;
varying vec4 vRibbon;
void main(){
  float h=rail.x;
  float draw=smoothstep(h-.048,h+.043,uRibbon*1.14-.065);
  vec3 p=position;
  p.y+=.017*sin(h*TAU*4.+uTime*.84);
  vec4 eye=modelViewMatrix*vec4(p,1.);
  // Integrate optical depth through the crown for the back of each arc.
  float z=(eye.z+uRange-.084*p.y)/(.37+2.3*(1.-h));
  float extinction=mix(.012,1.,smoothstep(-.45,.4,z));
  vRibbon=vec4(rail,draw*extinction*smoothstep(0.,.049,h)*(1.-smoothstep(.933,.995,h)));
  gl_Position=projectionMatrix*eye;
}
