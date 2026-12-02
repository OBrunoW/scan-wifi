/*
MIT License

Copyright (c) 2024 rUv

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
Adapted from RuView ui/components (https://github.com/ruvnet/RuView).
*/

import * as THREE from 'three';

const MAX_MODELS = 6;
const LYING_HEIGHT = 0.12;
const MIN_VISIBLE_CONFIDENCE = 0.15;

const STANDING_JOINTS = {
  head: { x: 0, y: 1.70, z: 0 },
  neck: { x: 0, y: 1.55, z: 0 },
  chest: { x: 0, y: 1.35, z: 0 },
  spine: { x: 0, y: 1.10, z: 0 },
  pelvis: { x: 0, y: 0.90, z: 0 },
  left_shoulder: { x: -0.22, y: 1.48, z: 0 },
  right_shoulder: { x: 0.22, y: 1.48, z: 0 },
  left_elbow: { x: -0.30, y: 1.20, z: 0 },
  right_elbow: { x: 0.30, y: 1.20, z: 0 },
  left_wrist: { x: -0.32, y: 0.95, z: 0 },
  right_wrist: { x: 0.32, y: 0.95, z: 0 },
  left_hip: { x: -0.12, y: 0.88, z: 0 },
  right_hip: { x: 0.12, y: 0.88, z: 0 },
  left_knee: { x: -0.13, y: 0.50, z: 0 },
  right_knee: { x: 0.13, y: 0.50, z: 0 },
  left_ankle: { x: -0.13, y: 0.08, z: 0 },
  right_ankle: { x: 0.13, y: 0.08, z: 0 },
};

const SITTING_JOINTS = {
  ...STANDING_JOINTS,
  head: { x: 0, y: 1.30, z: 0 },
  neck: { x: 0, y: 1.15, z: 0 },
  chest: { x: 0, y: 0.95, z: 0 },
  spine: { x: 0, y: 0.72, z: 0 },
  pelvis: { x: 0, y: 0.50, z: 0 },
  left_shoulder: { x: -0.22, y: 1.08, z: 0 },
  right_shoulder: { x: 0.22, y: 1.08, z: 0 },
  left_elbow: { x: -0.28, y: 0.82, z: 0.08 },
  right_elbow: { x: 0.28, y: 0.82, z: 0.08 },
  left_wrist: { x: -0.25, y: 0.65, z: 0.28 },
  right_wrist: { x: 0.25, y: 0.65, z: 0.28 },
  left_hip: { x: -0.12, y: 0.50, z: 0 },
  right_hip: { x: 0.12, y: 0.50, z: 0 },
  left_knee: { x: -0.13, y: 0.50, z: 0.40 },
  right_knee: { x: 0.13, y: 0.50, z: 0.40 },
  left_ankle: { x: -0.13, y: 0.08, z: 0.42 },
  right_ankle: { x: 0.13, y: 0.08, z: 0.42 },
};

const LIMBS = [
  { name: 'torso_upper', from: 'chest', to: 'neck', radius: 0.06 },
  { name: 'torso_lower', from: 'spine', to: 'chest', radius: 0.07 },
  { name: 'hip_section', from: 'pelvis', to: 'spine', radius: 0.065 },
  { name: 'left_upper_arm', from: 'left_shoulder', to: 'left_elbow', radius: 0.03 },
  { name: 'right_upper_arm', from: 'right_shoulder', to: 'right_elbow', radius: 0.03 },
  { name: 'left_forearm', from: 'left_elbow', to: 'left_wrist', radius: 0.025 },
  { name: 'right_forearm', from: 'right_elbow', to: 'right_wrist', radius: 0.025 },
  { name: 'left_thigh', from: 'left_hip', to: 'left_knee', radius: 0.04 },
  { name: 'right_thigh', from: 'right_hip', to: 'right_knee', radius: 0.04 },
  { name: 'left_shin', from: 'left_knee', to: 'left_ankle', radius: 0.03 },
  { name: 'right_shin', from: 'right_knee', to: 'right_ankle', radius: 0.03 },
  { name: 'left_clavicle', from: 'chest', to: 'left_shoulder', radius: 0.025 },
  { name: 'right_clavicle', from: 'chest', to: 'right_shoulder', radius: 0.025 },
  { name: 'left_pelvis', from: 'pelvis', to: 'left_hip', radius: 0.03 },
  { name: 'right_pelvis', from: 'pelvis', to: 'right_hip', radius: 0.03 },
  { name: 'neck_head', from: 'neck', to: 'head', radius: 0.025 },
];

function createMaterials() {
  return {
    joint: new THREE.MeshPhongMaterial({
      color: 0x00aaff,
      emissive: 0x003366,
      emissiveIntensity: 0.3,
      shininess: 60,
      transparent: true,
      opacity: 0.9,
    }),
    limb: new THREE.MeshPhongMaterial({
      color: 0x0088dd,
      emissive: 0x002244,
      emissiveIntensity: 0.2,
      shininess: 40,
      transparent: true,
      opacity: 0.85,
    }),
    head: new THREE.MeshPhongMaterial({
      color: 0x00ccff,
      emissive: 0x004466,
      emissiveIntensity: 0.4,
      shininess: 80,
      transparent: true,
      opacity: 0.9,
    }),
  };
}

function jointsForPosture(posture) {
  return posture === 'sitting' ? SITTING_JOINTS : STANDING_JOINTS;
}

export class BodyModel {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'body-model';
    this.group.visible = false;
    this.materials = createMaterials();
    this.joints = {};
    this.limbs = [];
    this.currentJoints = {};
    this.targetJoints = {};
    this.targetPosition = new THREE.Vector3();
    this.targetTilt = 0;
    this.confidence = 0;
    this.placed = false;
    this.buildJoints();
    this.buildLimbs();
  }

  buildJoints() {
    const jointGeometry = new THREE.SphereGeometry(0.035, 12, 12);
    const headGeometry = new THREE.SphereGeometry(0.10, 16, 16);

    for (const [name, position] of Object.entries(STANDING_JOINTS)) {
      const isHead = name === 'head';
      const material = (isHead ? this.materials.head : this.materials.joint).clone();
      const mesh = new THREE.Mesh(isHead ? headGeometry : jointGeometry, material);
      mesh.position.set(position.x, position.y, position.z);
      mesh.castShadow = true;
      mesh.name = `joint-${name}`;
      this.group.add(mesh);
      this.joints[name] = mesh;
      this.currentJoints[name] = { ...position };
      this.targetJoints[name] = { ...position };
    }
  }

  buildLimbs() {
    for (const definition of LIMBS) {
      const geometry = new THREE.CylinderGeometry(definition.radius, definition.radius, 1, 8, 1);
      const mesh = new THREE.Mesh(geometry, this.materials.limb.clone());
      mesh.castShadow = true;
      mesh.name = `limb-${definition.name}`;
      this.group.add(mesh);
      this.limbs.push({ mesh, from: definition.from, to: definition.to });
      this.positionLimb(mesh, this.currentJoints[definition.from], this.currentJoints[definition.to]);
    }
  }

  positionLimb(mesh, from, to) {
    const direction = new THREE.Vector3(to.x - from.x, to.y - from.y, to.z - from.z);
    const length = direction.length();
    if (length < 0.001) return;
    mesh.position.set((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    mesh.scale.y = length;
  }

  setPerson({ x, z, posture, confidence }) {
    this.confidence = confidence;
    this.group.visible = confidence > MIN_VISIBLE_CONFIDENCE;
    const lying = posture === 'lying';
    const source = jointsForPosture(posture);
    for (const [name, position] of Object.entries(source)) {
      this.targetJoints[name] = position;
    }
    this.targetTilt = lying ? -Math.PI / 2 : 0;
    this.targetPosition.set(x, lying ? LYING_HEIGHT : 0, z);
    if (this.placed) return;
    this.placed = true;
    this.group.position.copy(this.targetPosition);
    this.group.rotation.x = this.targetTilt;
    for (const [name, position] of Object.entries(source)) {
      Object.assign(this.currentJoints[name], position);
    }
  }

  update(delta) {
    if (!this.group.visible) return;
    const factor = 1 - Math.pow(0.001, delta);

    for (const [name, mesh] of Object.entries(this.joints)) {
      const current = this.currentJoints[name];
      const target = this.targetJoints[name];
      current.x += (target.x - current.x) * factor;
      current.y += (target.y - current.y) * factor;
      current.z += (target.z - current.z) * factor;
      mesh.position.set(current.x, current.y, current.z);
    }
    for (const limb of this.limbs) {
      this.positionLimb(limb.mesh, this.currentJoints[limb.from], this.currentJoints[limb.to]);
    }

    this.group.position.lerp(this.targetPosition, factor);
    this.group.rotation.x += (this.targetTilt - this.group.rotation.x) * factor;
    this.updateColors();
  }

  updateColors() {
    const hue = 0.55 - this.confidence * 0.25;
    const lightness = 0.35 + this.confidence * 0.2;
    const opacity = 0.5 + this.confidence * 0.5;

    for (const [name, mesh] of Object.entries(this.joints)) {
      const headShift = name === 'head' ? 0.05 : 0;
      mesh.material.color.setHSL(hue - headShift, 0.8, lightness + headShift * 2);
      mesh.material.emissive.setHSL(hue - headShift, 0.8, lightness * 0.3);
      mesh.material.opacity = opacity;
    }
    for (const limb of this.limbs) {
      limb.mesh.material.color.setHSL(hue, 0.72, lightness * 0.9);
      limb.mesh.material.emissive.setHSL(hue, 0.72, lightness * 0.2);
      limb.mesh.material.opacity = 0.4 + this.confidence * 0.5;
    }
  }

  dispose() {
    this.group.traverse((child) => {
      child.geometry?.dispose();
      child.material?.dispose();
    });
  }
}

export class BodyModelManager {
  constructor(scene) {
    this.scene = scene;
    this.models = [];
  }

  setPeople(people) {
    const visible = people.slice(0, MAX_MODELS);
    while (this.models.length < visible.length) {
      const model = new BodyModel();
      this.models.push(model);
      this.scene.add(model.group);
    }
    while (this.models.length > visible.length) {
      this.removeModel(this.models.pop());
    }
    visible.forEach((person, index) => this.models[index].setPerson(person));
  }

  update(delta) {
    for (const model of this.models) {
      model.update(delta);
    }
  }

  removeModel(model) {
    this.scene.remove(model.group);
    model.dispose();
  }

  dispose() {
    for (const model of this.models) {
      this.removeModel(model);
    }
    this.models = [];
  }
}
