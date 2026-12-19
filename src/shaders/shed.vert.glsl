attribute vec4 seed;
varying vec3 vColor;
varying vec3 vShape;
void main(){
  float b=seed.x;float a=seed.y;
  float d=1.-clamp(seed.w>.5?uBow:uRibbon,0.,1.);
  float opacity=smoothstep(0.,.25,d)*(1.-smoothstep(.46,1.,d));
  vec3 p=position;
  p.xz=rot(d*1.4)*p.xz;
  p+=d*(1.2+1.6*b)*vec3(cos(76.*a),sin(44.*b)*.66-.66*d,sin(76.*a));
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  gl_PointSize=clamp(uSize*(2.6+a*3.8),1.,12.);
  vShape=vec3(0.);
  vColor=mix(gold(.24+.57*b),vec3(.72,.035,.027),step(.54,seed.z))*opacity*(.2+.67*b);
}
