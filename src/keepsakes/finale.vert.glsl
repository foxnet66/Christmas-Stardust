
// Geometry stores a three-dimensional gilded heart. Each point has a place
// on one approach spiral and a timed flight on one of 860 firework rays.
uniform float t, aspect, px, travel, origin;
attribute vec4 params;
attribute vec4 ray;
attribute vec3 shell;
varying vec3 lightRGB;
varying vec2 star;
float sq(float a){return a*a;}
float sat(float f){return clamp(f,0.,1.);}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
void main(){
  float a=params.x,b=params.y,c=params.z;
  float ph=74.3*b+43.85*a;
  float n=sin(5.7*t+a*32.+sin(t*2.+ph));
  float bow=sin(t*(1.4+a*.68)+ph);
  float twinkle=.72+.21*bow+.19*n;
  float scintillation=pow(max(0.,sin(ph+t*(1.55+7.94*c)+.85*n)),12.);
  float thin=min(aspect,1.);
  float size=1.;
  float strength=params.w;
  vec3 amber=mix(vec3(1.,.428,.13),vec3(1.,.91,.618),pow(b,1.05));

  // A perspective gallery curves around the dollying camera. Its vanishing
  // point and camera distance are shared with the freestanding photographs.
  float lane=floor(c*6.);
  float fuzz=pow(fract(6.*c),3.);
  float depth=3.0+b*origin;
  float angle=lane*1.0472+depth*.37+.39*t+.12*sin(1.27*depth)+fuzz*(a-.5)*2.9;
  float aperture=(1.0+.085*cos(.81*depth))*(.92+fuzz*.88*sin(ph*.98)+.12*n);
  vec3 trail=vec3(cos(angle)*aperture*(1.21+.32*aspect)*thin,sin(angle)*aperture,-depth+travel);
  float lift=smoothstep(.12+.72*a,1.75+.5*b,t);
  float theta=angle+1.84*(1.-lift);
  vec3 base=vec3(cos(theta)*(.7+.55*c)*thin,sin(theta)*1.18+1.64*(b-.55),-4.8-1.38*c);
  trail.xy=rot(1.84*(1.-lift))*trail.xy;
  trail=mix(base,trail,lift);
  trail.y+=(.76+.68*sin(ph))*sin(3.14159*lift);
  float z=-trail.z;
  float vis=smoothstep(.3,1.8,z)*smoothstep(.11,1.54,t)*(1.-smoothstep(4.51,5.88,t));
  float perspective=2.18/max(z,.12);
  vec2 uv=trail.xy*perspective;
  uv=mix(uv,normalize(uv+vec2(.0001))*1.52,1.-smoothstep(.0,1.3,z));
  float trailGain=(.23+.75*scintillation)*twinkle*vis*sat(perspective*4.)*mix(.31,1.,smoothstep(1.44,2.39,t))*mix(.68,1.,thin);
  float trailWidth=(.87+1.45*a)*sqrt(min(3.0,perspective*4.2));

  // Gather in waves. A small double pulse and a few degrees of yaw give
  // the filigree volume without disturbing the central letterpress area.
  float rise=smoothstep(3.94+.46*c,6.16+.15*b,t);
  float beat=fract(t*.848);
  float pulse=exp(-sq((beat-.22)*13.))+.61*exp(-sq((beat-.418)*14.));
  vec3 heart=position;
  heart.xy+=vec2(sin(ph+2.*t),bow)*(.004+.013*c);
  heart.xz=rot(.22*sin((t-7.2)*1.45)+1.32*(1.-rise))*heart.xz;
  heart.yz=rot(.08*cos(t*1.56))*heart.yz;
  heart*=.955+.052*rise+.035*pulse+.014*cos(t*3.);
  float arc=sin(3.14159*rise);
  vec3 shellPos=heart;
  shellPos.xy=rot((1.-rise)*(2.25+2.63*b))*shellPos.xy;
  shellPos.xy+=vec2(sin(ph+2.*t),bow)*.17*arc;
  shellPos.xy*=1.+(1.-rise)*(.54+1.66*c);
  shellPos.y+=.047;
  float flash=exp(-sq((rise-.965)*11.));
  float heartGain=(.79+.53*scintillation+.21*flash+.16*pulse)*strength*twinkle;
  heartGain*=smoothstep(4.04+.36*b,5.12+.21*c,t);
  float gain=heartGain;
  float warm=0.;

  // Before each burst, the stars contract into a bright, moving seed.
  // The tail samples a delayed phase of the same drag/gravity trajectory.
  if(t>9.78){
    float start=9.96+shell.z;
    float collapse=smoothstep(start-.28-.22*b,start,t);
    float age=max(0.,t-start);
    float tail=ray.w;
    float time=max(0.,age-tail*.375);
    float drag=(1.-exp(-2.05*time));
    float peak=exp(-sq((t-start)*14.));
    float wide=clamp((aspect-1.)*1.35,0.,1.);
    vec3 aim=vec3(shell.x*(1.+.4*wide),shell.y,0.);
    aim.y+=.1;
    shellPos=mix(shellPos,aim,collapse);
    shellPos.y+=sin(collapse*3.14159)*.224;
    shellPos+=ray.xyz*drag;
    shellPos.xy+=vec2(sin(ph),cos(ph))*(tail*.014+.014*time)*drag;
    shellPos.y-=.30*time*time;
    float bloom=(.56+1.07*scintillation)*(1.-tail*.87);
    float fireGain=bloom*(1.-smoothstep(.54+c*.36,1.37+.44*b+.42*c,age));
    fireGain*=smoothstep(.0,.075,time);
    gain=mix(gain,fireGain,smoothstep(.015,.17,age));
    gain*=1.-(.988*collapse)*(1.-smoothstep(.0,.09,age));
    gain+=.08*peak*step(.994,b);
    size+=.54*smoothstep(.01,.25,age);
    amber=mix(amber,mix(vec3(1.,.18,.06),vec3(1.,.879,.713),sat(shell.z*.87+ray.z*.46)),.48*collapse);
    warm=collapse;
  }
  vec2 hp=shellPos.xy*(.826*thin*4.6/(4.6-shellPos.z));
  float mixPhase=smoothstep(4.,5.11,t);
  vec2 ndc=mix(uv,hp,mixPhase)/vec2(aspect,1.);
  gl_Position=vec4(ndc,0.,1.);
  gain=mix(trailGain,gain,mixPhase)*(1.+.63*arc*mixPhase);
  size=mix(trailWidth,(.69+1.17*a+.17*scintillation)*size,mixPhase);
  float gem=step(.994,c)*smoothstep(.0,.70,scintillation);
  float haze=1.-step(.013,fract(3.171*b+c*9.13));
  star=vec2(gem-haze,ph+t*.12);
  float scale=clamp(pow(px/850.,.86),.53,2.4);
  float pointSize=(size*2.58+gem*38.+haze*(42.+26.*c))*scale;
  gl_PointSize=clamp(pointSize,1.35,79.);
  float budget=min(1.,sq(pointSize/1.35))*mix(1.,clamp(thin,.41,1.),mixPhase*(1.-warm*.77));
  if(haze>.5){amber=vec3(1.,.51,.137);gain*=mix(.048,.15,mixPhase)*(1.-.23*warm);}
  lightRGB=amber*gain*budget*(1.+gem*.59);
  if(gain<.00001) gl_Position=vec4(3.,3.,0.,1.);
}

