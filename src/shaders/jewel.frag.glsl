uniform samplerCube probe;
varying vec3 vView,vNormal;
varying vec2 vUv;
varying float vType,vFade;
float lobe(vec3 r,vec3 axis,float f){return pow(max(0.,dot(normalize(axis),r)),f);}
void main(){
  vec3 n=normalize(vNormal), v=normalize(vView), r=reflect(-v,n);
  if(vType>1.5)n=normalize(cross(dFdx(vView),dFdy(vView)));
  r=reflect(-v,n);
  float fresnel=pow(1.-sat(dot(v,n)),3.);
  vec3 dir=r*mat3(viewMatrix);
  vec3 reflected=textureCube(probe,dir).rgb;
  vec3 refracted=textureCube(probe,refract(-v,n,.72)*mat3(viewMatrix)).rgb;
  float a=lobe(r,vec3(-.65,.81,.42),68.);
  float b=lobe(r,vec3(.8,.35,.47),27.);
  float c=lobe(r,vec3(-.41,-.78,.07),12.);
  float soft=lobe(r,vec3(-.6,.92,.82),4.);
  float strip=exp(-sq((r.y-.53+.34*r.x)*12.))*smoothstep(-.21,.21,r.z);
  bool red=vType<.5;
  vec3 pigment=red?vec3(.51,.003,.016):vec3(.82,.319,.039);
  vec3 body=pigment*(.135+.51*soft+.64*c+.096*r.y+.37*fresnel);
  body+=pigment*refracted*.119;
  body+=reflected*(.04+.11*fresnel)*(.28+pigment*.72);
  body+=vec3(1.,.86,.61)*(1.71*a+.46*b+.123*strip+.046*fresnel);
  body+=vec3(.17,.23,.36)*lobe(r,vec3(-.3,.43,-.67),7.);
  if(vType>1.5){
    body+=vec3(1.,.66,.19)*(.11+1.75*sq(dot(n,normalize(vec3(-.51,.63,.61))))+.68*max(0.,sin(uTime*2.+r.y*10.)));
  }
  #ifdef USE_INSTANCING
  float front=smoothstep(-.45,.46,uRange-vView.z+vView.y*.08);
  body*=mix(.038,1.,front);
  #endif
  gl_FragColor=vec4(body*vFade,1.);
}
