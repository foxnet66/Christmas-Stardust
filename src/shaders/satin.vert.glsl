attribute vec3 ribbonAxis;
varying vec3 vNormal,vView,vFiber;
varying vec2 vUV;
void main(){
  vec3 p=position;
  float wind=sin(uTime*1.48+p.x*4.2+p.y*3.)*.034+.012*sin(uTime*2.13+p.y*8.);
  p.z+=wind*(.42+abs(p.x)+1.84*max(0.,-p.y));
  p.y+=.014*sin(uTime*1.82+p.x*4.7)*abs(p.x);
  p.x*=.066+.934*uBow;
  p.y*=.44+.56*uBow;
  vec4 view=modelViewMatrix*vec4(p,1.);
  gl_Position=projectionMatrix*view;
  vView=-view.xyz;vUV=uv;
  vFiber=normalize(normalMatrix*ribbonAxis);
  vNormal=normalize(normalMatrix*normal);
}
