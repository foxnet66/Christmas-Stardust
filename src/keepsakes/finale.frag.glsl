
varying vec3 lightRGB;
varying vec2 star;
void main(){
  vec2 p=gl_PointCoord*2.-1.;
  float r=dot(p,p);
  if(r>1.) discard;
  float light=exp(-r*8.5)+.106*exp(-r*3.6)*(1.-r);
  if(star.x>.03) {
    float a=star.y,c=cos(a),s=sin(a);
    vec2 q=abs(mat2(c,s,-s,c)*p);
    float rays=exp(-min(q.x,q.y)*59.)/(1.+r*32.);
    light=exp(-r*(12.+141.*star.x))+star.x*(rays+.128*exp(-r*6.))*(1.-r);
  }
  if(star.x<-.5) light=exp(-r*5.)*(1.-r);
  gl_FragColor=vec4(lightRGB*light,1.);
}

