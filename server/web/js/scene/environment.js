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

const ROOM_HEIGHT = 3;
const GRID_STEP = 0.5;
const DEFAULT_WIDTH = 8;
const DEFAULT_DEPTH = 6;

function lineFrom(points, material) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(points), 3));
  return new THREE.Line(geometry, material);
}

export class Environment {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'environment';
    this.roomWidth = 0;
    this.roomDepth = 0;
    this.scene.add(this.group);
    this.setRoom(DEFAULT_WIDTH, DEFAULT_DEPTH);
  }

  setRoom(width, depth) {
    if (width === this.roomWidth && depth === this.roomDepth) return;
    this.roomWidth = width;
    this.roomDepth = depth;
    this.clear();
    this.buildFloor();
    this.buildGrid();
    this.buildWalls();
  }

  buildFloor() {
    const material = new THREE.MeshPhongMaterial({
      color: 0x0a0a15,
      emissive: 0x050510,
      shininess: 60,
      specular: 0x111122,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(this.roomWidth, this.roomDepth), material);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.group.add(floor);
  }

  buildGrid() {
    const halfWidth = this.roomWidth / 2;
    const halfDepth = this.roomDepth / 2;
    const gridMaterial = new THREE.LineBasicMaterial({ color: 0x1a1a3a, transparent: true, opacity: 0.4 });
    const centerMaterial = new THREE.LineBasicMaterial({ color: 0x2233aa, transparent: true, opacity: 0.25 });

    for (let z = -halfDepth; z <= halfDepth; z += GRID_STEP) {
      this.group.add(lineFrom([-halfWidth, 0.005, z, halfWidth, 0.005, z], gridMaterial));
    }
    for (let x = -halfWidth; x <= halfWidth; x += GRID_STEP) {
      this.group.add(lineFrom([x, 0.005, -halfDepth, x, 0.005, halfDepth], gridMaterial));
    }
    this.group.add(lineFrom([-halfWidth, 0.006, 0, halfWidth, 0.006, 0], centerMaterial));
    this.group.add(lineFrom([0, 0.006, -halfDepth, 0, 0.006, halfDepth], centerMaterial));
  }

  buildWalls() {
    const halfWidth = this.roomWidth / 2;
    const halfDepth = this.roomDepth / 2;
    const height = ROOM_HEIGHT;
    const wallMaterial = new THREE.MeshBasicMaterial({
      color: 0x112244,
      transparent: true,
      opacity: 0.06,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const frontMaterial = wallMaterial.clone();
    frontMaterial.opacity = 0.03;

    const walls = [
      { size: [this.roomWidth, height], material: wallMaterial, position: [0, height / 2, -halfDepth], rotationY: 0 },
      { size: [this.roomWidth, height], material: frontMaterial, position: [0, height / 2, halfDepth], rotationY: 0 },
      { size: [this.roomDepth, height], material: wallMaterial, position: [-halfWidth, height / 2, 0], rotationY: Math.PI / 2 },
      { size: [this.roomDepth, height], material: wallMaterial, position: [halfWidth, height / 2, 0], rotationY: -Math.PI / 2 },
    ];
    for (const wall of walls) {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(...wall.size), wall.material);
      mesh.rotation.y = wall.rotationY;
      mesh.position.set(...wall.position);
      this.group.add(mesh);
    }

    const edgeMaterial = new THREE.LineBasicMaterial({ color: 0x334466, transparent: true, opacity: 0.3 });
    const edges = [
      [-halfWidth, 0, -halfDepth, halfWidth, 0, -halfDepth],
      [halfWidth, 0, -halfDepth, halfWidth, 0, halfDepth],
      [halfWidth, 0, halfDepth, -halfWidth, 0, halfDepth],
      [-halfWidth, 0, halfDepth, -halfWidth, 0, -halfDepth],
      [-halfWidth, height, -halfDepth, halfWidth, height, -halfDepth],
      [halfWidth, height, -halfDepth, halfWidth, height, halfDepth],
      [-halfWidth, height, halfDepth, -halfWidth, height, -halfDepth],
      [-halfWidth, 0, -halfDepth, -halfWidth, height, -halfDepth],
      [halfWidth, 0, -halfDepth, halfWidth, height, -halfDepth],
      [-halfWidth, 0, halfDepth, -halfWidth, height, halfDepth],
      [halfWidth, 0, halfDepth, halfWidth, height, halfDepth],
    ];
    for (const edge of edges) {
      this.group.add(lineFrom(edge, edgeMaterial));
    }
  }

  clear() {
    for (const child of [...this.group.children]) {
      this.group.remove(child);
      child.geometry?.dispose();
      child.material?.dispose();
    }
  }

  dispose() {
    this.clear();
    this.scene.remove(this.group);
  }
}
