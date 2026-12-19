varying vec3 vNormal,vView,vFiber;
varying vec2 vUV;
float sheen(vec3 n, vec3 t, vec3 v, vec3 l){
  vec3 h=normalize(v+l);
  vec3 b=normalize(cross(n,t));
  float a=max(.2,dot(n,h));
  return exp(-(sq(dot(t,h)*6.6)+sq(dot(b,h)*1.83))/sq(a))*max(0.,dot(n,l));
}
void main(){
  vec3 v=normalize(vView);
  vec3 n=normalize(vNormal)*(gl_FrontFacing?1.:-1.);
  vec3 t=normalize(vFiber);
  vec3 L=normalize(vec3(-.64,.79,.66));
  vec3 R=normalize(vec3(.75,.27,.43));
  float rim=pow(1.-abs(dot(n,v)),3.);
  float diffuse=.13+.77*max(0.,dot(n,L))+.38*max(0.,dot(n,R))+.29*rim;
  float shine=sheen(n,t,v,L)+.47*sheen(n,t,v,R);
  float edge=min(1.-vUV.y,vUV.y);
  float trim=1.-smoothstep(.012,.012+min(.043,.83*fwidth(edge)),edge);
  float fold=1.-.46*pow(abs(cos(vUV.x*PI)),4.);
  vec3 velvet=vec3(.243,.003,.014)*diffuse*fold;
  velvet+=vec3(.39,.078,.091)*(shine+.22*rim);
  velvet*=.92+.09*hash(floor(vUV*vec2(843.,379.)));
  vec3 border=vec3(1.,.557,.174)*(.24+.88*diffuse+1.22*shine);
  gl_FragColor=vec4(mix(velvet,border,trim),1.);
}
