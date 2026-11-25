import * as THREE from "three";
import { heightAt, type Level } from "./levels";
import type { WobbleSim } from "./sim";
import { theme } from "./theme";

/** Terrain strip depth, matches the 4 m physics strip. */
const DEPTH = 4;
const FLOOR_Y = -12;

/** Fixed side-view renderer: draws the terrain and buggy, and follows the buggy with the camera. */
export class Renderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  private buggy = new THREE.Group();
  private wheels: THREE.Mesh[] = [];
  private terrain: THREE.Mesh | null = null;
  private camX = 0;
  private camY = 0;

  constructor(parent: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    parent.appendChild(this.renderer.domElement);

    this.scene.background = new THREE.Color(theme.colors.bg);
    this.scene.add(new THREE.HemisphereLight(0xffffff, theme.materials.sand!, 2.2));
    const sun = new THREE.DirectionalLight(0xffffff, 1.9);
    sun.position.set(-10, 20, 30);
    this.scene.add(sun);

    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
    this.camera.position.set(0, 4, 26);

    this.buildBuggy();
    this.scene.add(this.buggy);
    this.resize();
    window.addEventListener("resize", () => this.resize());
  }

  /** Build the terrain strip for a level. Called when a level starts. */
  setLevel(level: Level): void {
    if (this.terrain) {
      this.scene.remove(this.terrain);
      this.terrain.geometry.dispose();
    }
    const shape = new THREE.Shape();
    shape.moveTo(-5, FLOOR_Y);
    for (let x = 0; x <= level.length; x += 0.5) {
      shape.lineTo(x, heightAt(level, x));
    }
    shape.lineTo(level.length, FLOOR_Y);
    shape.lineTo(-5, FLOOR_Y);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: DEPTH, bevelEnabled: false });
    geo.translate(0, 0, -DEPTH / 2);
    const mat = new THREE.MeshStandardMaterial({ color: theme.materials.sand!, roughness: 0.9 });
    this.terrain = new THREE.Mesh(geo, mat);
    this.scene.add(this.terrain);

    // Finish flag at the end of the course.
    const flag = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 5, 0.15),
      new THREE.MeshStandardMaterial({ color: theme.colors.ink }),
    );
    flag.position.set(level.length, heightAt(level, level.length) + 2.5, 0);
    this.terrain.add(flag);
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.8, 0.1),
      new THREE.MeshStandardMaterial({ color: theme.colors.danger }),
    );
    banner.position.set(0.7, 1.9, 0);
    flag.add(banner);
  }

  /** Copy physics positions onto the meshes and move the camera to follow. */
  sync(sim: WobbleSim): void {
    const c = sim.chassis;
    this.buggy.position.set(c.position.x, c.position.y, c.position.z);
    this.buggy.quaternion.set(c.quaternion.x, c.quaternion.y, c.quaternion.z, c.quaternion.w);
    sim.vehicle.wheelInfos.forEach((info, i) => {
      const wheel = this.wheels[i];
      if (!wheel) return;
      const p = info.worldTransform.position;
      wheel.position.set(p.x, p.y, p.z);
    });

    // Fixed side view: the camera slides along with the buggy, never rotates.
    const targetX = c.position.x + 6;
    const targetY = Math.max(c.position.y + 3, 4);
    this.camX += (targetX - this.camX) * 0.1;
    this.camY += (targetY - this.camY) * 0.1;
    this.camera.position.set(this.camX, this.camY, 26);
    this.camera.lookAt(this.camX, this.camY - 1.5, 0);
  }

  /** Snap the camera to the start of a level so it does not sweep in from the last one. */
  snapCamera(sim: WobbleSim): void {
    this.camX = sim.chassis.position.x + 6;
    this.camY = Math.max(sim.chassis.position.y + 3, 4);
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  private resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    // Keep the course readable on tall phones by widening the field of view when narrow.
    this.camera.fov = w / h < 1 ? 70 : 50;
    this.camera.updateProjectionMatrix();
  }

  private buildBuggy(): void {
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(2.0, 0.6, 1.2),
      new THREE.MeshStandardMaterial({ color: theme.colors.primary, roughness: 0.5 }),
    );
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.0, 0.5, 1.0),
      new THREE.MeshStandardMaterial({ color: theme.colors.accent, roughness: 0.4 }),
    );
    cabin.position.set(-0.2, 0.5, 0);
    this.buggy.add(body, cabin);

    // Wheels sit at the four mount points used by the physics vehicle.
    const wheelGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.25, 16);
    wheelGeo.rotateX(Math.PI / 2); // axle along z, as in the physics
    const wheelMat = new THREE.MeshStandardMaterial({ color: theme.colors.ink, roughness: 0.8 });
    for (let i = 0; i < 4; i++) {
      const wheel = new THREE.Mesh(wheelGeo, wheelMat);
      // Wheels move in world space (sync sets their position), so they sit outside the buggy group.
      this.scene.add(wheel);
      this.wheels.push(wheel);
    }
  }
}
