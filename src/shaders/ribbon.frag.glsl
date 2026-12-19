varying vec4 vRibbon;
void main(){
  float t=vRibbon.x;
  float s=vRibbon.y;
  float a=vRibbon.w;
  if(a<.018)discard;
  float lane=fract(s*3.+sin(21.*t+2.*s)*.18);
  float wire=mix(pow(1.-2.*abs(lane-.5),4.),.21,smoothstep(.08,.48,fwidth(s)));
  float edge=smoothstep(.76,.985,abs(s));
  float turn=.5+.5*sin(t*29.-uTime*2.+s*1.51);
  float pulse=pow(max(0.,sin(t*32.-uTime*2.81+sin(t*15.)*.85+s*.54)),6.);
  float light=(.114+.24*wire+.73*edge+vRibbon.z*.027)*(.76+.46*turn+1.22*pulse);
  gl_FragColor=vec4(mix(vec3(1.,.36,.055),vec3(1.,.77,.32),edge*.56+pulse*.32)*light*a,1.);
}
