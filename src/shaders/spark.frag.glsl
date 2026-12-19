varying vec3 vColor;
varying vec3 vShape;
void main() {
  vec2 p=(gl_PointCoord*2.-1.);
  float r2=dot(p,p);
  if(r2>1.)discard;
  float halo=exp(-r2*5.4)*(1.-r2);
  float spark=vShape.x;
  float sun=exp(-r2*20.);
  float value=sun+halo*.17;
  if(spark>0.5) {
    p=rot(vShape.y)*p;
    float spokes=0.;
    float inv=1./(1.+26.*r2);
    vec2 q=abs(p);
    if(spark<1.5) spokes=exp(-min(q.x,q.y)*68.)*inv;
    else if(spark<2.5)spokes=exp(-min(q.x,abs(q.x*.5-q.y*.866))*79.)*inv;
    else {
      float s=sqrt(r2);
      value=(.6+.25*s+.45*smoothstep(.73,.88,s))*(1.-smoothstep(.82,1.,s));
    }
    if(spark<2.5)value=exp(-r2*580.)+spokes*.88+halo*.042;
  }
  gl_FragColor=vec4(vColor*value,1.);
}
