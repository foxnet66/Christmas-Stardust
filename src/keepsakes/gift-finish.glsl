// Local-coordinate contact shadows and the paper's softly reflected gold.
// Lighting is accumulated by MeshPhysicalMaterial before this finish is applied.
vec3 p = parcelPosition;
float shade = .98;
float unseal = smoothstep(.08, .38, opening);
if (parcelKind < .5) {
  // Wine velvet: pressure seam and the rolled foot.
  float d = length(p.xz);
  shade = .57 + .34*exp(-pow(abs(p.x+.19)*3.6,2.));
  shade *= .54+.46*smoothstep(-.38,-.23,p.y);
  shade *= 1.-.36*exp(-31.*abs(p.y-.114))*(1.-unseal);
  shade *= 1.-.48*exp(-64.*abs(p.z)) * step(.39,d);
} else if (parcelKind < 1.5) {
  // Foil on dyed midnight card.
  shade = .6 + .36*smoothstep(-.3,.08,p.y);
  shade *= 1.-.57*exp(-19.*abs(p.y-.166))*(1.-unseal);
} else if (parcelKind < 2.5) {
  // Steel bands cast a narrow shadow on the lining.
  shade = .73 + .27*smoothstep(-.26,.18,p.y);
  shade *= 1.-.66*exp(-24.*abs(abs(p.x)-.283));
  shade *= 1.-.5*exp(-19.*abs(p.y-.055))*(1.-unseal);
} else if (parcelKind < 3.5) {
  // Brushed champagne metal and the edges of the crossed ribbon.
  shade = .66 + .23*sin(11.*p.x+9.*p.y+7.*p.z);
  shade *= 1.-.61*exp(-39.*abs(p.x));
  shade *= 1.-.57*exp(-24.*abs(p.y-.17))*(1.-unseal);
} else {
  // Embossed stationery. On the front the V-fold is shadowed until it opens.
  float seam = p.y+.059-.72*abs(p.x);
  float glue = smoothstep(.017,.021,p.z);
  float wax = 1.-smoothstep(.06,.129,length(p.xy+vec2(0.,.355)));
  float stamp = 1.-smoothstep(.084,.118,length(p.xy+vec2(0.,.05)));
  shade = .81+.16*smoothstep(-.32,.28,p.y);
  shade *= 1.-.58*glue*exp(-46.*abs(seam))*(1.-unseal);
  shade *= 1.-.46*mix(wax,stamp,glue)*(1.-unseal);
  shade *= 1.-.23*glue*exp(-31.*abs(p.y-.041+.69*abs(p.x)));
}
outgoingLight *= shade;
