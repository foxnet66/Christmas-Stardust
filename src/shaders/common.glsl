uniform float uTime,uJoin,uSwirl,uRibbon,uBow,uWave,uFlash,uSize,uAspect,uGain,uRange,uBlast,uOpen,uFlow,uDensity,uMix;
uniform vec3 uPointer,uEye;
uniform vec4 uClick;
uniform vec2 uScreen,uBase;
const float PI=3.14159265;
const float TAU=6.28318530;
float sat(float a){return clamp(a,0.,1.);}
float sq(float a){return a*a;}
mat2 rot(float a){float c=cos(a), s=sin(a);return mat2(c,s,-s,c);}
float hash(vec2 p){
  vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);
}
// Simplex lattice in two dimensions, with hashed eight-direction gradients.
vec2 grad(vec2 p){
  float v=floor(hash(p)*8.);
  return (v<4. ? vec2(1.,0.) : vec2(.7071))*
    vec2(mod(v,2.)<1.?1.:-1.,mod(v,4.)<2.?1.:-1.)+
    (v>=2.&&v<4.?vec2(1.-2.*mod(v,2.),-1.+2.*mod(v,2.))*-1.:vec2(0.));
}
float simplex(vec2 p) {
  vec2 cell=floor(p+dot(p,vec2(.3660254)));
  vec2 a=p-cell+dot(cell,vec2(.21132487));
  vec2 i=a.x>a.y?vec2(1.,0.):vec2(0.,1.);
  vec2 b=a-i+.21132487, c=a-.57735027;
  vec3 m=max(.5-vec3(dot(a,a),dot(b,b),dot(c,c)),vec3(0.));
  m*=m;
  return 89.*dot(m*m,vec3(dot(grad(cell),a),dot(grad(cell+i),b),dot(grad(cell+1.),c)));
}
vec3 gold(float f){return mix(vec3(1.,.284,.041),vec3(1.,.786,.412),f);}
