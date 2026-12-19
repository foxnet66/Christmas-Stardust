varying vec3 vView,vNormal;
varying vec2 vUv;
varying float vType,vFade;
attribute float flavor;
void main(){
  vType=flavor;vUv=uv;
  mat4 mv=modelViewMatrix;
  vec3 p=position;
  #ifdef USE_INSTANCING
    mv=mv*instanceMatrix;
    float show=smoothstep(.01,.79,uRibbon*.88+.31-.39*(instanceMatrix[3].y+3.)/6.);
    show*=smoothstep(0.,.45,uRibbon);
    p*=show;
    vFade=show;
  #else
    vFade=uBow;
  #endif
  vec4 view=mv*vec4(p,1.);
  vNormal=normalize(mat3(mv)*normal);
  vView=-view.xyz;
  gl_Position=projectionMatrix*view;
}
