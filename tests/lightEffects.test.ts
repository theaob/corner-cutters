import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { glows } from '../src/engine/render/glow';
import { QUALITY_LEVELS } from '../src/engine/render/quality';
import { addRim, setRim } from '../src/engine/render/rim';
import { FOG_STEPS } from '../src/engine/render/volumetricFog';

/** A material's shader as it's given to onBeforeCompile. */
const shaderOf = (kind: 'basic' | 'lambert' | 'standard') => ({ uniforms: {} as Record<string, THREE.IUniform>, vertexShader: THREE.ShaderLib[kind].vertexShader, fragmentShader: THREE.ShaderLib[kind].fragmentShader });
type Compile = Parameters<THREE.Material['onBeforeCompile']>;

describe('the light effects', () => {
  it('marks what gives off light in the alpha, keeping what the material already does to its shader', () => {
    const lamp = new THREE.MeshBasicMaterial();
    lamp.onBeforeCompile = (s) => void (s.uniforms.mine = { value: 1 });
    lamp.customProgramCacheKey = () => 'mine';
    glows(lamp, 0.5);
    const s = shaderOf('basic');
    lamp.onBeforeCompile(s as unknown as Compile[0], undefined as unknown as Compile[1]);
    expect(s.uniforms.mine.value).toBe(1);
    expect(s.fragmentShader).toContain('gl_FragColor.a += 0.500;');
    expect(lamp.customProgramCacheKey()).toContain('mine');
    expect(lamp.customProgramCacheKey()).not.toBe('mine');
  });

  it('takes only the emissive share of a lit material\'s light', () => {
    const wall = glows(new THREE.MeshLambertMaterial());
    const s = shaderOf('lambert');
    wall.onBeforeCompile(s as unknown as Compile[0], undefined as unknown as Compile[1]);
    expect(s.fragmentShader).toMatch(/gl_FragColor\.a \+= 1\.000 \* clamp\(dot\(totalEmissiveRadiance/);
  });

  it('gives the cars one rim colour, set with the sky', () => {
    const [a, b] = [shaderOf('standard'), shaderOf('standard')];
    addRim(a);
    addRim(b);
    expect(a.fragmentShader).toContain('uRim * rimEdge');
    expect(a.uniforms.uRim).toBe(b.uniforms.uRim);
    setRim(0xffffff, 2, false);
    const day = (a.uniforms.uRim.value as THREE.Color).clone();
    setRim(0xffffff, 1, true);
    expect((b.uniforms.uRim.value as THREE.Color).equals(day)).toBe(false);
  });

  it('thins the fog\'s work out as the quality drops, to none on the slowest phones', () => {
    const steps = QUALITY_LEVELS.map((q) => q.fog);
    expect(steps[0]).toBeLessThanOrEqual(FOG_STEPS);
    for (let k = 1; k < steps.length; k++) expect(steps[k]).toBeLessThanOrEqual(steps[k - 1]);
    expect(steps[steps.length - 1]).toBe(0);
  });
});
