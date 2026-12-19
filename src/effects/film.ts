import * as T from 'three'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import shared from '../shaders/common.glsl?raw'
import frag from '../shaders/film.frag.glsl?raw'
import type { Shared } from '../core/uniforms'

export class Film {
  bloom = new UnrealBloomPass(new T.Vector2(4, 4), 0.61, 0.64, 0.78)
  target: T.WebGLRenderTarget
  quad: FullScreenQuad
  height = { value: 8.3 }
  hdr: boolean
  constructor(
    private gl: T.WebGLRenderer,
    u: Shared,
  ) {
    this.hdr =
      gl.extensions.has('EXT_color_buffer_float') || gl.extensions.has('EXT_color_buffer_half_float')
    // Resolve pin lights with a kernel that falls below 5% at the cut.
    // The stock first mip has a very visible square footprint on tiny stars.
    for (const material of this.bloom.separableBlurMaterials) {
      const weights = material.uniforms.gaussianCoefficients.value as number[]
      const sigma = (weights.length - 1) / 2.45
      weights.forEach((_, i) => (weights[i] = Math.exp(-0.5 * (i / sigma) ** 2)))
    }
    this.bloom.materialHighPassFilter.uniforms.smoothWidth.value = 0.32
    this.target = new T.WebGLRenderTarget(1, 1, { type: this.hdr ? T.HalfFloatType : T.UnsignedByteType })
    gl.toneMapping = T.ACESFilmicToneMapping
    gl.toneMappingExposure = 0.89
    this.quad = new FullScreenQuad(
      new T.ShaderMaterial({
        uniforms: { ...u, picture: { value: this.target.texture }, renderHeight: this.height },
        vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader: shared + frag,
        depthTest: false,
        depthWrite: false,
      }),
    )
  }
  size(w: number, h: number, quality: number) {
    this.target.setSize(w, h)
    const scale = [0.36, 0.58, 0.8][quality]
    this.bloom.setSize(Math.max(32, Math.round(w * scale)), Math.max(32, Math.round(h * scale)))
  }
  paint(scene: T.Scene, camera: T.Camera) {
    const gl = this.gl
    gl.info.reset()
    gl.setRenderTarget(this.target)
    gl.render(scene, camera)
    if (this.hdr) this.bloom.render(gl, this.target, this.target, 0, false)
    gl.setRenderTarget(null)
    this.quad.render(gl)
  }
  dispose() {
    this.target.dispose()
    this.bloom.dispose()
    this.bloom.materialHighPassFilter.dispose()
    this.quad.material.dispose()
    this.quad.dispose()
  }
}
